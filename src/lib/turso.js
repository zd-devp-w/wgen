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

// Ambil bahasa aktif aplikasi untuk kata "Server"
const getServerWord = () => {
  const lang = localStorage.getItem("wgen_lang") || "id";
  const words = {
    id: "Server",
    jp: "サーバー",
    en: "Server",
    ar: "خادم",
    cn: "服务器",
  };
  return words[lang] || "Server";
};

const serverWord = getServerWord();

// Label dinamis: Server JP1 / Server JP2 atau Server SG1 / Server SG2
const slot1Label = `${serverWord} ${isJapanRegion ? "JP1" : "SG1"}`;
const slot2Label = `${serverWord} ${isJapanRegion ? "JP2" : "SG2"}`;

// Sensor UID: menyensor minimal 20 hingga maksimal 24 karakter terakhir
function maskUid(uid) {
  if (!uid || uid === "guest") return uid || "guest";
  const maskLen = Math.min(24, Math.max(20, Math.floor(uid.length * 0.5)));
  if (uid.length <= maskLen) return "*".repeat(uid.length);
  return uid.slice(0, -maskLen) + "*".repeat(maskLen);
}

// 5. Siapkan Client Slot 1 (Primary) & Slot 2 (Secondary) sesuai Region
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

const secondaryClient =
  secondaryUrl && secondaryToken
    ? createClient({
        url: secondaryUrl,
        authToken: secondaryToken,
      })
    : null;

console.log(`[Turso DB] Timezone: "${userTimezone}" | Locale: "${userLocale}" | IsUTC+9: ${isUTC9}`);
console.log(`[Turso DB] Detected Region: ${isJapanRegion ? "Japan 🇯🇵" : "Outside Japan (Default Singapore) 🇸🇬"}`);
console.log(`[Turso DB] Dual-Slot Mode: ${secondaryClient ? `ACTIVE (${slot1Label} & ${slot2Label}) ✅` : `SINGLE (${slot1Label} Only)`}`);

// --- LOGIKA PEMBAGI SLOT (SHARDING) ---
function isSecondSlot(userId) {
  if (!userId || userId === "guest") return false;
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash += userId.charCodeAt(i);
  }
  return hash % 2 === 1; // Ganjil -> Slot 2 (SG2/JP2), Genap -> Slot 1 (SG1/JP1)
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
  const safeUid = maskUid(userId);

  if (!secondaryClient || !userId || !isSecondSlot(userId)) {
    logRoutingOnce(
      userId,
      `[Turso Router] UID: ${safeUid} (Genap/Default) -> Masuk ${slot1Label} ✅`
    );
    return primaryClient;
  }

  // Cek cache lokal agar tidak query cek ke Slot 1 berulang kali
  const cacheKey = `wgen_db_slot_${userId}`;
  const savedSlot = localStorage.getItem(cacheKey);
  if (savedSlot === "1") {
    logRoutingOnce(userId, `[Turso Router] UID: ${safeUid} (Ganjil, User Lama) -> Masuk ${slot1Label} ✅`);
    return primaryClient;
  }
  if (savedSlot === "2") {
    logRoutingOnce(userId, `[Turso Router] UID: ${safeUid} (Ganjil, User Baru) -> Masuk ${slot2Label} 🚀`);
    return secondaryClient;
  }

  // Cek apakah user lama ini sudah punya data di Slot 1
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
      logRoutingOnce(userId, `[Turso Router] UID: ${safeUid} (Ganjil, User Lama) -> Masuk ${slot1Label} ✅`);
      return primaryClient;
    }
  } catch (err) {
    console.warn(`[Turso DB] Gagal cek user lama, fallback ke ${slot1Label}:`, err);
    return primaryClient;
  }

  localStorage.setItem(cacheKey, "2");
  window.dispatchEvent(new CustomEvent("turso-server-changed", { detail: { userId } }));
  logRoutingOnce(userId, `[Turso Router] UID: ${safeUid} (Ganjil, User Baru) -> Masuk ${slot2Label} 🚀`);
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

  // 1. Jika menyentuh tabel QR Loan antar-user -> WAJIB selalu ke Slot 1 (SG1 / JP1)
  if (QR_LOAN_TABLES.some((tbl) => lowerSql.includes(tbl))) {
    return null; // null = otomatis pakai primaryClient (SG1 / JP1)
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
// Format tampilan UI: 7 karakter depan + "***"
export function getShortUid(uid) {
  if (!uid || uid === "guest") return "guest";
  return `${uid.slice(0, 7)}***`;
}

// Ambil info server aktif secara langsung (real-time)
export function getActiveServerInfo(userId) {
  const word = getServerWord();
  const s1 = `${word} ${isJapanRegion ? "JP1" : "SG1"}`;
  const s2 = `${word} ${isJapanRegion ? "JP2" : "SG2"}`;
  const safeUid = getShortUid(userId);

  if (!secondaryClient || !userId || !isSecondSlot(userId)) {
    return {
      uid: safeUid,
      serverCode: isJapanRegion ? "JP1" : "SG1",
      serverLabel: s1,
      region: isJapanRegion ? "Japan 🇯🇵" : "Singapore 🇸🇬",
      slot: 1,
    };
  }

  const savedSlot = localStorage.getItem(`wgen_db_slot_${userId}`);
  const isSlot2 = savedSlot === "2";

  return {
    uid: safeUid,
    serverCode: isJapanRegion ? (isSlot2 ? "JP2" : "JP1") : (isSlot2 ? "SG2" : "SG1"),
    serverLabel: isSlot2 ? s2 : s1,
    region: isJapanRegion ? "Japan 🇯🇵" : "Singapore 🇸🇬",
    slot: isSlot2 ? 2 : 1,
  };
}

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