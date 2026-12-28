import { createClient } from "@libsql/client/web";
import { encryptField, decryptField } from "../utils/e2ee";

let activeMasterKey = null;
export function setTursoMasterKey(key) {
  activeMasterKey = key || null;
}

// 1. BLACKLIST: Kolom yang TIDAK BOLEH di-enkripsi (cuma ID, relasi, tanggal, & flag sistem)
// Selain yang ada di daftar ini, SEMUA kolom otomatis di-enkripsi!
const SKIP_ENCRYPT_COLUMNS = new Set([
  "id",
  "user_id",
  "date",
  "month",
  "start_date",
  "target_date",
  "created_at",
  "updated_at",
  "warranty_expiry",
  "is_frozen",
  "has_warranty",
  "is_asset",
  // Kolom tabel keamanan E2EE jangan sampai ikut ter-enkripsi!
  "kdf_salt",
  "wrapped_key_pin",
  "wrapped_key_recovery",
]);

// Tabel publik / sistem yang tidak ikut di-enkripsi
const SKIP_ENCRYPT_TABLES = new Set([
  "user_security",
  "lender_qr_links",
  "loan_applications",
  "collateral_drop_proofs",
  "deleted_loan_tickets",
]);

// Kolom yang harus dikembalikan jadi Number (angka) setelah di-dekripsi
const NUMERIC_COLUMNS = new Set([
  "amount",
  "target_amount",
  "current_amount",
  "initial_capital",
  "performance_percent",
  "warranty_months",
]);

// 2. OTOMATIS DEKRIPSI SEMUA BARIS SAAT SELECT
async function decryptResultRows(result) {
  if (!activeMasterKey || !result?.rows?.length) return result;

  const decryptedRows = await Promise.all(
    result.rows.map(async (row) => {
      const nextRow = { ...row };
      for (const [key, val] of Object.entries(nextRow)) {
        if (typeof val === "string" && val.startsWith("enc:v1:")) {
          try {
            const plain = await decryptField(val, activeMasterKey);
            nextRow[key] = NUMERIC_COLUMNS.has(key.toLowerCase())
              ? Number(plain)
              : plain;
          } catch {
            // Biarkan apa adanya jika gagal dekripsi
          }
        }
      }
      return nextRow;
    })
  );

  return { ...result, rows: decryptedRows };
}

// 3. OTOMATIS ENKRIPSI SEMUA KOLOM (KECUALI BLACKLIST) SAAT INSERT
async function encryptStatementArgs(stmt) {
  if (!activeMasterKey || !stmt?.sql || !Array.isArray(stmt.args)) return stmt;

  const sql = stmt.sql;
  const isInsert = /^\s*INSERT\b/i.test(sql);
  if (!isInsert) return stmt;

  // Ambil nama tabel dan daftar kolom: INSERT INTO nama_tabel (col1, col2, ...)
  const match = sql.match(/INSERT\s+(?:OR\s+\w+\s+)?INTO\s+["`]?(\w+)["`]?\s*\(([^)]+)\)/i);
  if (!match) return stmt;

  const tableName = match[1].toLowerCase();
  if (SKIP_ENCRYPT_TABLES.has(tableName)) return stmt;

  const columns = match[2]
    .split(",")
    .map((c) => c.trim().replace(/["`]/g, "").toLowerCase());
  const nextArgs = [...stmt.args];

  for (let i = 0; i < columns.length && i < nextArgs.length; i++) {
    const col = columns[i];
    const val = nextArgs[i];

    // Skip jika masuk blacklist, kosong, atau sudah terenkripsi
    if (
      SKIP_ENCRYPT_COLUMNS.has(col) ||
      val === null ||
      val === undefined ||
      val === "" ||
      (typeof val === "string" && val.startsWith("enc:v1:"))
    ) {
      continue;
    }

    nextArgs[i] = await encryptField(String(val), activeMasterKey);
  }

  return { ...stmt, args: nextArgs };
}

// --- 1. FUNGSI CEK REGION SECARA REAL-TIME (PRIORITAS: TIMEZONE > LOCALSTORAGE > URL ?srv=) ---
function getLiveRegion() {
  const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const userLocale = (navigator.language || navigator.userLanguage || "").toLowerCase();
  const isUTC9 = new Date().getTimezoneOffset() === -540;

  let forcedSrv = "";
  let savedSrv = "";

  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    forcedSrv = (params.get("srv") || "").toUpperCase();
    savedSrv = (
      localStorage.getItem("turso_active_server") ||
      localStorage.getItem("wgen_turso_server") ||
      ""
    ).toUpperCase();
  }

  // Deteksi region asli dari perangkat (Timezone / Locale / UTC+9)
  const isJapanByDevice =
    userTimezone === "Asia/Tokyo" ||
    userLocale.includes("jp") ||
    userLocale.includes("ja") ||
    isUTC9;

  // Prioritas: hasil switch manual (localStorage) -> deteksi perangkat (timezone) -> URL ?srv= hanya sebagai fallback
  let isJapan;
  let effectiveSrv = "";

  if (savedSrv === "JP1" || savedSrv === "JP2") {
    isJapan = true;
    effectiveSrv = savedSrv;
  } else if (savedSrv === "SG1" || savedSrv === "SG2") {
    isJapan = false;
    effectiveSrv = savedSrv;
  } else if (isJapanByDevice) {
    isJapan = true;
  } else if (forcedSrv === "JP1" || forcedSrv === "JP2") {
    isJapan = true;
    effectiveSrv = forcedSrv;
  } else if (forcedSrv === "SG1" || forcedSrv === "SG2") {
    isJapan = false;
    effectiveSrv = forcedSrv;
  } else {
    isJapan = false;
  }

  return { userTimezone, userLocale, isUTC9, isJapan, forcedSrv: effectiveSrv };
}

// Helper baru: panggil ini saat user/banner ganti server
export function setTursoServerOverride(srvCode) {
  const clean = String(srvCode || "").toUpperCase();
  if (clean !== "SG1" && clean !== "JP1") return;

  localStorage.setItem("turso_active_server", clean);
  localStorage.setItem("turso_preferred_server", clean);
  localStorage.setItem("wgen_turso_server", clean);

  // Perbarui ?srv= di URL tanpa reload halaman penuh
  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    url.searchParams.set("srv", clean);
    window.history.replaceState({}, "", url.toString());
    window.dispatchEvent(
      new CustomEvent("turso-server-changed", { detail: { server: clean } })
    );
  }
}// Ambil bahasa aktif aplikasi untuk kata "Server"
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

function getLabels(isJapan) {
  const word = getServerWord();
  return {
    slot1Label: `${word} ${isJapan ? "JP1" : "SG1"}`,
    slot2Label: `${word} ${isJapan ? "JP2" : "SG2"}`,
  };
}

// Sensor UID
function maskUid(uid) {
  if (!uid || uid === "guest") return uid || "guest";
  const maskLen = Math.min(38, Math.max(28, Math.floor(uid.length * 0.5)));
  if (uid.length <= maskLen) return "*".repeat(uid.length);
  return uid.slice(0, -maskLen) + "*".repeat(maskLen);
}

// --- 2. SIAPKAN CLIENT SG & JP SEKALIGUS (TANPA PERLU REFRESH) ---
const sgPrimary = createClient({
  url: import.meta.env.VITE_TURSO_DATABASE_URL,
  authToken: import.meta.env.VITE_TURSO_AUTH_TOKEN,
});

const sgSecondary =
  import.meta.env.VITE_TURSO_DATABASE_URL_2 && import.meta.env.VITE_TURSO_AUTH_TOKEN_2
    ? createClient({
        url: import.meta.env.VITE_TURSO_DATABASE_URL_2,
        authToken: import.meta.env.VITE_TURSO_AUTH_TOKEN_2,
      })
    : null;

const jpPrimary = createClient({
  url: import.meta.env.VITE_TURSO_DATABASE_URL_TOKYO,
  authToken: import.meta.env.VITE_TURSO_AUTH_TOKEN_TOKYO,
});

const jpSecondary =
  import.meta.env.VITE_TURSO_DATABASE_URL_TOKYO_2 && import.meta.env.VITE_TURSO_AUTH_TOKEN_TOKYO_2
    ? createClient({
        url: import.meta.env.VITE_TURSO_DATABASE_URL_TOKYO_2,
        authToken: import.meta.env.VITE_TURSO_AUTH_TOKEN_TOKYO_2,
      })
    : null;

// Ambil pasangan client aktif saat ini
function getActiveClients() {
  const region = getLiveRegion();
  const primaryClient = region.isJapan ? jpPrimary : sgPrimary;
  const secondaryClient = region.isJapan ? jpSecondary : sgSecondary;
  const { slot1Label, slot2Label } = getLabels(region.isJapan);
  return { ...region, primaryClient, secondaryClient, slot1Label, slot2Label };
}

// Log awal saat startup
const initInfo = getActiveClients();
console.log(`[Turso DB] Timezone: "${initInfo.userTimezone}" | Locale: "${initInfo.userLocale}" | IsUTC+9: ${initInfo.isUTC9}`);
console.log(
  `[Turso DB] Detected Region: ${
    initInfo.isJapan ? "Japan 🇯🇵" : "Outside Japan (Default Singapore) 🇸🇬"
  }${initInfo.forcedSrv ? ` (Forced by URL ?srv=${initInfo.forcedSrv})` : ""}`
);
console.log(`[Turso DB] Dual-Slot Mode: ${initInfo.secondaryClient ? `ACTIVE (${initInfo.slot1Label} & ${initInfo.slot2Label}) ✅` : `SINGLE (${initInfo.slot1Label} Only)`}`);

// --- 3. LOGIKA PEMBAGI SLOT (SHARDING) ---
function isSecondSlot(userId) {
  if (!userId || userId === "guest") return false;
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash += userId.charCodeAt(i);
  }
  return hash % 2 === 1;
}

const loggedKeys = new Set();
function logRoutingOnce(key, message) {
  if (!loggedKeys.has(key)) {
    loggedKeys.add(key);
    console.log(message);
  }
}

// Menentukan client mana yang dipakai secara dinamis
async function resolveClientForUser(userId) {
  const { isJapan, primaryClient, secondaryClient, slot1Label, slot2Label } = getActiveClients();
  const safeUid = maskUid(userId);
  const regionKey = isJapan ? "JP" : "SG";

  if (!secondaryClient || !userId || !isSecondSlot(userId)) {
    logRoutingOnce(
      `${regionKey}_${userId || "guest"}`,
      `[Turso Router] UID: ${safeUid} (Genap/Default) -> Masuk ${slot1Label} ✅`
    );
    return primaryClient;
  }

  const cacheKey = `wgen_db_slot_${userId}`;
  const savedSlot = localStorage.getItem(cacheKey);
  if (savedSlot === "1") {
    logRoutingOnce(`${regionKey}_${userId}`, `[Turso Router] UID: ${safeUid} (Ganjil, User Lama) -> Masuk ${slot1Label} ✅`);
    return primaryClient;
  }
  if (savedSlot === "2") {
    logRoutingOnce(`${regionKey}_${userId}`, `[Turso Router] UID: ${safeUid} (Ganjil, User Baru) -> Masuk ${slot2Label} 🚀`);
    return secondaryClient;
  }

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
      logRoutingOnce(`${regionKey}_${userId}`, `[Turso Router] UID: ${safeUid} (Ganjil, User Lama) -> Masuk ${slot1Label} ✅`);
      return primaryClient;
    }
  } catch (err) {
    console.warn(`[Turso DB] Gagal cek user lama, fallback ke ${slot1Label}:`, err);
    return primaryClient;
  }

  localStorage.setItem(cacheKey, "2");
  window.dispatchEvent(new CustomEvent("turso-server-changed", { detail: { userId } }));
  logRoutingOnce(`${regionKey}_${userId}`, `[Turso Router] UID: ${safeUid} (Ganjil, User Baru) -> Masuk ${slot2Label} 🚀`);
  return secondaryClient;
}

// --- 4. SMART ROUTER ---
const QR_LOAN_TABLES = [
  "lender_qr_links",
  "loan_applications",
  "collateral_drop_proofs",
  "deleted_loan_tickets",
];

function extractUserIdFromQuery(sql, args) {
  const lowerSql = (sql || "").toLowerCase();
  if (QR_LOAN_TABLES.some((tbl) => lowerSql.includes(tbl))) {
    return null;
  }
  if (Array.isArray(args)) {
    const uidCandidate = args.find(
      (arg) =>
        typeof arg === "string" &&
        /^[a-zA-Z0-9_-]{20,36}$/.test(arg) &&
        !arg.includes("-")
    );
    if (uidCandidate) return uidCandidate;
  }
  return null;
}

// Ekspor 'turso' tetap sama cara pakainya di seluruh aplikasi!
export const turso = {
  async execute(stmt) {
    const { primaryClient } = getActiveClients();
    if (typeof stmt === "string") {
      const res = await primaryClient.execute(stmt);
      return decryptResultRows(res);
    }
    const safeStmt = await encryptStatementArgs(stmt);
    const targetUserId = extractUserIdFromQuery(safeStmt.sql, safeStmt.args);
    const client = await resolveClientForUser(targetUserId);
    const res = await client.execute(safeStmt);
    return decryptResultRows(res);
  },

  async batch(stmts, mode) {
    const firstStmt = Array.isArray(stmts) && stmts.length > 0 ? stmts[0] : null;
    const targetUserId =
      firstStmt && typeof firstStmt === "object"
        ? extractUserIdFromQuery(firstStmt.sql, firstStmt.args)
        : null;
    const client = await resolveClientForUser(targetUserId);
    return client.batch(stmts, mode);
  },

  async transaction(mode) {
    const { primaryClient } = getActiveClients();
    return primaryClient.transaction(mode);
  },

  close() {
    sgPrimary.close();
    if (sgSecondary) sgSecondary.close();
    jpPrimary.close();
    if (jpSecondary) jpSecondary.close();
  },
};

export { resolveClientForUser };
export const primaryClient = initInfo.primaryClient;
export const secondaryClient = initInfo.secondaryClient;

export function getShortUid(uid) {
  if (!uid || uid === "guest") return "guest";
  return `${uid.slice(6, 13)}  `;
}

export function getActiveServerInfo(userId) {
  const { isJapan, secondaryClient: sec, slot1Label, slot2Label } = getActiveClients();
  const safeUid = getShortUid(userId);

  if (!sec || !userId || !isSecondSlot(userId)) {
    return {
      uid: safeUid,
      serverCode: isJapan ? "JP1" : "SG1",
      serverLabel: slot1Label,
      region: isJapan ? "Japan 🇯🇵" : "Singapore 🇸🇬",
      slot: 1,
    };
  }

  const savedSlot = localStorage.getItem(`wgen_db_slot_${userId}`);
  const isSlot2 = savedSlot === "2";

  return {
    uid: safeUid,
    serverCode: isJapan ? (isSlot2 ? "JP2" : "JP1") : (isSlot2 ? "SG2" : "SG1"),
    serverLabel: isSlot2 ? slot2Label : slot1Label,
    region: isJapan ? "Japan 🇯🇵" : "Singapore 🇸🇬",
    slot: isSlot2 ? 2 : 1,
  };
}

export async function addTransaction(transaction) {
  const { title, amount, type, category, payment_method, date, user_id } = transaction;
  return turso.execute({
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
}
// --- 5. E2EE USER SECURITY (AUTO-CREATE & DUAL-SLOT SAFE) ---
export async function ensureUserSecurityTable(client) {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS user_security (
      user_id TEXT PRIMARY KEY,
      kdf_salt TEXT NOT NULL,
      wrapped_key_pin TEXT NOT NULL,
      wrapped_key_recovery TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
}
// --- 6. MIGRASI ENKRIPSI DATA LAMA (SEKALI JALAN) ---
export async function migrateLegacyDataToE2EE(uid) {
  if (!activeMasterKey || !uid || uid === "guest") return;

  const tables = ["transactions", "savings_goals", "budgets", "debts"];
  const client = await resolveClientForUser(uid);

  for (const table of tables) {
    try {
      const res = await client.execute({
        sql: `SELECT * FROM ${table} WHERE user_id = ?`,
        args: [uid],
      });

      for (const row of res.rows) {
        try {
          const updates = [];
          const args = [];

          for (const [col, val] of Object.entries(row)) {
            const lowerCol = col.toLowerCase();
            if (
              SKIP_ENCRYPT_COLUMNS.has(lowerCol) ||
              val === null ||
              val === undefined ||
              val === "" ||
              (typeof val === "string" && val.startsWith("enc:v1:"))
            ) {
              continue;
            }

            const encrypted = await encryptField(String(val), activeMasterKey);
            updates.push(`${col} = ?`);
            args.push(encrypted);
          }

          if (updates.length > 0 && row.id) {
            args.push(row.id, uid);
            await client.execute({
              sql: `UPDATE ${table} SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`,
              args,
            });
          }
        } catch (rowErr) {
          console.warn(`[E2EE Migration] Gagal migrasi 1 baris di "${table}" (${row.id}):`, rowErr.message);
        }
      }
      console.log(`[E2EE Migration] Tabel "${table}" selesai dimigrasi ✅`);
    } catch (err) {
      console.warn(`[E2EE Migration] Skip tabel "${table}":`, err.message);
    }
  }
}
// Ambil baris keamanan milik user sesuai slot (SG1/SG2/JP1/JP2)
export async function getUserSecurityRow(uid) {
  const client = await resolveClientForUser(uid);
  await ensureUserSecurityTable(client);
  const res = await client.execute({
    sql: "SELECT * FROM user_security WHERE user_id = ? LIMIT 1",
    args: [uid],
  });
  return res.rows[0] || null;
}

// Simpan setup E2EE baru untuk user sesuai slot
export async function saveUserSecurityRow({
  uid,
  kdfSalt,
  wrappedKeyPin,
  wrappedKeyRecovery,
}) {
  const client = await resolveClientForUser(uid);
  await ensureUserSecurityTable(client);
  await client.execute({
    sql: `
      INSERT INTO user_security (user_id, kdf_salt, wrapped_key_pin, wrapped_key_recovery, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET
        kdf_salt = excluded.kdf_salt,
        wrapped_key_pin = excluded.wrapped_key_pin,
        wrapped_key_recovery = excluded.wrapped_key_recovery,
        updated_at = CURRENT_TIMESTAMP
    `,
    args: [uid, kdfSalt, wrappedKeyPin, wrappedKeyRecovery],
  });
}

// Update PIN baru setelah Recovery (wrapped_key_recovery tetap utuh & bisa dipakai terus)
export async function updateUserWrappedPin({ uid, wrappedKeyPin }) {
  const client = await resolveClientForUser(uid);
  await ensureUserSecurityTable(client);
  await client.execute({
    sql: `
      UPDATE user_security
      SET wrapped_key_pin = ?, updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ?
    `,
    args: [wrappedKeyPin, uid],
  });
}