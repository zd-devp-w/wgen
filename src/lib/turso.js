import { createClient } from "@libsql/client/web";

// 1. Ambil Timezone Device
const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";

// 2. Ambil Locale Sistem
const userLocale = (navigator.language || navigator.userLanguage || "").toLowerCase();

// 3. Cek Jam System (Jepang: UTC+9 / offset -540 menit)
const isUTC9 = new Date().getTimezoneOffset() === -540;

// 4. Deteksi Region Jepang (Tokyo Server vs Singapore Server)
const isJapanRegion = 
  userTimezone === "Asia/Tokyo" || 
  userLocale.includes("jp") || 
  userLocale.includes("ja") || 
  isUTC9;

// 5. Siapkan Client Akun 1 (Primary) & Akun 2 (Secondary) sesuai Region
const primaryUrl = isJapanRegion
  ? import.meta.env.VITE_TURSO_DATABASE_URL_TOKYO
  : import.meta.env.VITE_TURSO_DATABASE_URL;

const primaryToken = isJapanRegion
  ? import.meta.env.VITE_TURSO_AUTH_TOKEN_TOKYO
  : import.meta.env.VITE_TURSO_AUTH_TOKEN;

const secondaryUrl = isJapanRegion
  ? import.meta.env.VITE_TURSO_DATABASE_URL_TOKYO_2
  : import.meta.env.VITE_TURSO_DATABASE_URL_2;

const secondaryToken = isJapanRegion
  ? import.meta.env.VITE_TURSO_AUTH_TOKEN_TOKYO_2
  : import.meta.env.VITE_TURSO_AUTH_TOKEN_2;

const primaryClient = createClient({
  url: primaryUrl,
  authToken: primaryToken,
});

const secondaryClient = secondaryUrl && secondaryToken
  ? createClient({
      url: secondaryUrl,
      authToken: secondaryToken,
    })
  : null;

console.log(`[Turso DB] Timezone: "${userTimezone}" | Locale: "${userLocale}" | IsUTC+9: ${isUTC9}`);
console.log(`[Turso DB] Detected Region: ${isJapanRegion ? "Japan 🇯🇵" : "Outside Japan (Default Singapore) 🇸🇬"}`);
console.log(`[Turso DB] Dual-Slot Mode: ${secondaryClient ? "ACTIVE (Akun 1 & 2) ✅" : "SINGLE (Akun 1 Only)"}`);

// --- LOGIKA PEMBAGI AKUN (SHARDING) ---
function isSecondSlot(userId) {
  if (!userId || userId === "guest") return false;
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash += userId.charCodeAt(i);
  }
  return hash % 2 === 1; // Ganjil -> Akun 2, Genap -> Akun 1
}

// Pencatat agar log di F12 tidak muncul berulang-ulang (cukup sekali per user)
const loggedUsers = new Set();
function logRoutingOnce(userId, message) {
  const key = userId || "guest";
  if (!loggedUsers.has(key)) {
    loggedUsers.add(key);
    console.log(message);
  }
}

// Menentukan client mana yang dipakai untuk userId tertentu
async function resolveClientForUser(userId) {
  if (!secondaryClient || !userId || !isSecondSlot(userId)) {
    logRoutingOnce(
      userId,
      `[Turso Router] UID: ${userId || "guest"} (Genap/Default) -> Masuk AKUN 1 ✅`
    );
    return primaryClient;
  }

  // Cek cache lokal agar tidak query cek ke Akun 1 berulang kali
  const cacheKey = `wgen_db_slot_${userId}`;
  const savedSlot = localStorage.getItem(cacheKey);
  if (savedSlot === "1") {
    logRoutingOnce(userId, `[Turso Router] UID: ${userId} (Ganjil, User Lama) -> Masuk AKUN 1 ✅`);
    return primaryClient;
  }
  if (savedSlot === "2") {
    logRoutingOnce(userId, `[Turso Router] UID: ${userId} (Ganjil, User Baru) -> Masuk AKUN 2 🚀`);
    return secondaryClient;
  }

  // Cek apakah user lama ini sudah punya data di Akun 1
  try {
    const checkOld = await primaryClient.execute({
      sql: `SELECT 1 FROM transactions WHERE user_id = ? 
            UNION SELECT 1 FROM debts WHERE user_id = ? 
            UNION SELECT 1 FROM savings_goals WHERE user_id = ? 
            UNION SELECT 1 FROM budgets WHERE user_id = ? LIMIT 1`,
      args: [userId, userId, userId, userId],
    });

    if (checkOld.rows.length > 0) {
      localStorage.setItem(cacheKey, "1");
      logRoutingOnce(userId, `[Turso Router] UID: ${userId} (Ganjil, User Lama) -> Masuk AKUN 1 ✅`);
      return primaryClient;
    }
  } catch (err) {
    console.warn("[Turso DB] Gagal cek user lama, fallback ke Akun 1:", err);
    return primaryClient;
  }

  localStorage.setItem(cacheKey, "2");
  logRoutingOnce(userId, `[Turso Router] UID: ${userId} (Ganjil, User Baru) -> Masuk AKUN 2 🚀`);
  return secondaryClient;
}

// --- SMART ROUTER: Menganalisis Query Otomatis ---
const QR_LOAN_TABLES = [
  "lender_qr_links",
  "loan_applications",
  "collateral_drop_proofs",
  "deleted_loan_tickets",
];

// Mengekstrak user_id (Firebase UID biasanya 28 karakter alfanumerik) dari query/args
function extractUserIdFromQuery(sql, args) {
  const lowerSql = (sql || "").toLowerCase();

  // 1. Jika menyentuh tabel QR Loan antar-user -> WAJIB selalu ke Akun 1
  if (QR_LOAN_TABLES.some((tbl) => lowerSql.includes(tbl))) {
    return null; // null = otomatis pakai primaryClient (Akun 1)
  }

  // 2. Cari nilai Firebase UID di dalam args (umumnya string 20-36 karakter tanpa spasi)
  if (Array.isArray(args)) {
    const uidCandidate = args.find(
      (arg) =>
        typeof arg === "string" &&
        /^[a-zA-Z0-9_-]{20,36}$/.test(arg) &&
        !arg.includes("-") // Hindari UUID biasa jika formatnya pakai tanda hubung standar
    );
    if (uidCandidate) return uidCandidate;
  }

  return null;
}

// Ekspor 'turso' tetap sama persis cara pakainya di seluruh aplikasi!
export const turso = {
  async execute(stmt) {
    if (typeof stmt === "string") {
      return primaryClient.execute(stmt);
    }
    const targetUserId = extractUserIdFromQuery(stmt.sql, stmt.args);
    const client = await resolveClientForUser(targetUserId);
    return client.execute(stmt);
  },

  async batch(stmts, mode) {
    // Ambil sampel query pertama dalam batch untuk menentukan database tujuan
    const firstStmt = Array.isArray(stmts) && stmts.length > 0 ? stmts[0] : null;
    const targetUserId =
      firstStmt && typeof firstStmt === "object"
        ? extractUserIdFromQuery(firstStmt.sql, firstStmt.args)
        : null;
    const client = await resolveClientForUser(targetUserId);
    return client.batch(stmts, mode);
  },

  async transaction(mode) {
    return primaryClient.transaction(mode);
  },

  close() {
    primaryClient.close();
    if (secondaryClient) secondaryClient.close();
  },
};

// Ekspos juga secara eksplisit jika sewaktu-waktu butuh akses langsung
export { primaryClient, secondaryClient, resolveClientForUser };

/**
 * 🟢 Helper Function untuk menyimpan transaksi ke Turso SQLite (Wajib sertakan user_id)
 */
export async function addTransaction(transaction) {
  const { title, amount, type, category, payment_method, date, user_id } = transaction;

  const result = await turso.execute({
    sql: `INSERT INTO transactions (title, amount, type, category, payment_method, date, user_id) 
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      title,
      Number(amount) || 0,
      type || "expense",
      category || "Lainnya",
      payment_method || "Tunai",
      date || new Date().toISOString(),
      user_id || "guest",
    ],
  });

  return result;
}