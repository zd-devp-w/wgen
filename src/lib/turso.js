import { createClient } from "@libsql/client/web";
import { encryptField, decryptField } from "../utils/e2ee";

let activeMasterKey = null;
let resolveKeyReady = null;
const keyReadyPromise = new Promise((resolve) => {
  resolveKeyReady = resolve;
});

export function setTursoMasterKey(key) {
  activeMasterKey = key || null;
  if (activeMasterKey) {
    if (resolveKeyReady) {
      resolveKeyReady(activeMasterKey);
      resolveKeyReady = null;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("wgen-e2ee-ready"));
    }
  }
}

// Otomatis tunggu max 3 detik sampai kunci E2EE siap
async function waitForMasterKey(timeoutMs = 3000) {
  if (activeMasterKey) return activeMasterKey;
  return Promise.race([
    keyReadyPromise,
    new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

// Helper Deterministic Hash SHA-256 untuk menyamarkan Firebase UID di Turso
const UID_SALT = import.meta.env.VITE_UID_SALT || "wgen_default_salt_v1";

async function hashUidForDb(val) {
  if (typeof val !== "string" || val === "guest" || val === "wgen_user") return val;
  if (val.startsWith("u_")) return val; // Cegah double-hash
  if (!/^[A-Za-z0-9]{20,36}$/.test(val)) return val; // Hanya hash pola Firebase UID

  const data = new TextEncoder().encode(`${UID_SALT}:${val}`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return `u_${hashHex.slice(0, 32)}`;
}

// Auto-migrasi sekali jalan: ubah user_id lama (j2x...) jadi hashed (u_...) otomatis!
const migratedUidSet = new Set();
async function ensureUidMigrated(rawUid, client) {
  if (!rawUid || rawUid === "guest" || rawUid.startsWith("u_")) return;
  if (migratedUidSet.has(rawUid)) return;

  const doneKey = `wgen_uid_hashed_${rawUid}`;
  if (typeof localStorage !== "undefined" && localStorage.getItem(doneKey) === "1") {
    migratedUidSet.add(rawUid);
    return;
  }

  migratedUidSet.add(rawUid);
  const hashedUid = await hashUidForDb(rawUid);
  const tables = [
    "app_config",
    "budgets",
    "collateral_drop_proofs",
    "debts",
    "deleted_loan_tickets",
    "lender_qr_links",
    "loan_applications",
    "savings_goals",
    "transactions",
    "user_security",
    "wgen_accounts",
    "wgen_admin_fee_logs",
  ];
  for (const table of tables) {
    try {
      await client.execute({
        sql: `UPDATE ${table} SET user_id = ? WHERE user_id = ?`,
        args: [hashedUid, rawUid],
      });
    } catch {
      // Abaikan jika tabel belum ada
    }
  }

  if (typeof localStorage !== "undefined") {
    localStorage.setItem(doneKey, "1");
  }
  console.log(`[UID Migration] Selesai! Data lama otomatis berubah jadi ${hashedUid} ✅`);
}

// 1. BLACKLIST: Kolom yang TIDAK BOLEH di-enkripsi (cuma ID, relasi, tanggal, & flag sistem)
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
  if (!result?.rows?.length) return result;
  const key = await waitForMasterKey();
  if (!key) {
    console.warn("[E2EE] activeMasterKey timeout / belum siap saat SELECT!");
    return result;
  }

  let failRows = 0;

  const decryptedRows = await Promise.all(
    result.rows.map(async (row) => {
      const nextRow = { ...row };
      let rowFailed = false;

      for (const [k, val] of Object.entries(nextRow)) {
        if (typeof val === "string" && val.startsWith("enc:v1:")) {
          try {
            const plain = await decryptField(val, key);
            nextRow[k] = NUMERIC_COLUMNS.has(k.toLowerCase())
              ? Number(plain)
              : plain;
          } catch {
            rowFailed = true;
            nextRow[k] = NUMERIC_COLUMNS.has(k.toLowerCase()) ? 0 : "";
          }
        }
      }

      if (rowFailed) failRows++;
      return nextRow;
    })
  );

  if (failRows > 0) {
    console.warn(`[E2EE] ${failRows} baris transaksi lama pakai kunci berbeda (dilewati).`);
  }

  return { ...result, rows: decryptedRows };
}
// 3. OTOMATIS ENKRIPSI SEMUA KOLOM (KECUALI BLACKLIST) SAAT INSERT & UPDATE
async function encryptStatementArgs(stmt) {
  if (!stmt?.sql || !Array.isArray(stmt.args)) return stmt;

  const sql = stmt.sql;
  const isInsert = /^\s*INSERT\b/i.test(sql);
  const isUpdate = /^\s*UPDATE\b/i.test(sql);
  if (!isInsert && !isUpdate) return stmt;

  let tableName = "";
  let columns = [];

  if (isInsert) {
    const match = sql.match(
      /INSERT\s+(?:OR\s+\w+\s+)?INTO\s+["`]?(\w+)["`]?\s*\(([^)]+)\)/i
    );
    if (!match) return stmt;
    tableName = match[1].toLowerCase();
    columns = match[2]
      .split(",")
      .map((c) => c.trim().replace(/["`]/g, "").toLowerCase());
  } else if (isUpdate) {
    const match = sql.match(
      /UPDATE\s+(?:OR\s+\w+\s+)?["`]?(\w+)["`]?\s+SET\s+([\s\S]+?)(?:\s+WHERE\b|$)/i
    );
    if (!match) return stmt;
    tableName = match[1].toLowerCase();

    const setClauses = match[2].split(",");
    for (const clause of setClauses) {
      if (clause.includes("?")) {
        const col = clause.split("=")[0].trim().replace(/["`]/g, "").toLowerCase();
        columns.push(col);
      }
    }
  }

  if (SKIP_ENCRYPT_TABLES.has(tableName)) return stmt;

  const key = await waitForMasterKey();
  if (!key) {
    console.warn(
      `[E2EE] activeMasterKey belum siap saat ${isInsert ? "INSERT" : "UPDATE"} ke "${tableName}"!`
    );
    return stmt;
  }

  const nextArgs = [...stmt.args];

  for (let i = 0; i < columns.length && i < nextArgs.length; i++) {
    const col = columns[i];
    const val = nextArgs[i];

    if (
      SKIP_ENCRYPT_COLUMNS.has(col) ||
      val === null ||
      val === undefined ||
      val === "" ||
      (typeof val === "string" && val.startsWith("enc:v1:"))
    ) {
      continue;
    }

    nextArgs[i] = await encryptField(String(val), key);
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

  const isJapanByDevice =
    userTimezone === "Asia/Tokyo" ||
    userLocale.includes("jp") ||
    userLocale.includes("ja") ||
    isUTC9;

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

export function setTursoServerOverride(srvCode) {
  const clean = String(srvCode || "").toUpperCase();
  if (!["SG1", "SG2", "JP1", "JP2"].includes(clean)) return;

  localStorage.setItem("turso_active_server", clean);
  localStorage.setItem("turso_preferred_server", clean);
  localStorage.setItem("wgen_turso_server", clean);

  if (typeof window !== "undefined") {
    const url = new URL(window.location.href);
    url.searchParams.set("srv", clean);
    window.history.replaceState({}, "", url.toString());
    window.dispatchEvent(
      new CustomEvent("turso-server-changed", { detail: { server: clean } })
    );
  }
}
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

function getActiveClients() {
  const region = getLiveRegion();
  const primaryClient = region.isJapan ? jpPrimary : sgPrimary;
  const secondaryClient = region.isJapan ? jpSecondary : sgSecondary;
  const { slot1Label, slot2Label } = getLabels(region.isJapan);
  return { ...region, primaryClient, secondaryClient, slot1Label, slot2Label };
}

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
    const hashedId = await hashUidForDb(userId);
    const checkOld = await primaryClient.execute({
      sql: `SELECT 1 FROM transactions WHERE user_id IN (?, ?)
            UNION SELECT 1 FROM debts WHERE user_id IN (?, ?)
            UNION SELECT 1 FROM savings_goals WHERE user_id IN (?, ?)
            UNION SELECT 1 FROM budgets WHERE user_id IN (?, ?) LIMIT 1`,
      args: [userId, hashedId, userId, hashedId, userId, hashedId, userId, hashedId],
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

const ROW_ID_PREFIXES = /^(acc_|fee_|init_|pen_|trf_|tx_|pending_|enc:v1:)/i;

function extractUserIdFromQuery(sql, args) {
  const lowerSql = (sql || "").toLowerCase();
  if (QR_LOAN_TABLES.some((tbl) => lowerSql.includes(tbl))) {
    return null;
  }
  if (!Array.isArray(args)) return null;

  // 1. Prioritas: cari yang sudah format hash u_...
  const hashedUid = args.find(
    (arg) => typeof arg === "string" && /^u_[a-f0-9]{32}$/i.test(arg)
  );
  if (hashedUid) return hashedUid;

  // 2. Fallback: cari Firebase UID asli (20-36 char, TIDAK mengandung _ atau -, bukan row ID)
  const rawUid = args.find(
    (arg) =>
      typeof arg === "string" &&
      /^[a-zA-Z0-9]{20,36}$/.test(arg) &&
      !ROW_ID_PREFIXES.test(arg)
  );
  if (rawUid) return rawUid;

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

    const lowerSql = (stmt.sql || "").toLowerCase();
    const isQrTable = QR_LOAN_TABLES.some((tbl) => lowerSql.includes(tbl));

    // 1. Routing tetap pakai UID asli agar slot SG1/SG2/JP1/JP2 tidak berubah
    const targetUserId = extractUserIdFromQuery(stmt.sql, stmt.args);
    const client = await resolveClientForUser(targetUserId);

    // 2. Auto-migrasi sekali jalan (ubah j2x... lama jadi u_... otomatis!)
    if (!isQrTable) {
      await ensureUidMigrated(targetUserId, client);
    }

    // 3. Enkripsi E2EE untuk kolom data (SKIP jika tabel QR)
    const encryptedStmt = isQrTable ? stmt : await encryptStatementArgs(stmt);

    // 4. Hash UID otomatis sebelum dikirim ke Turso (JANGAN hash argumen tabel QR supaya link_key tidak ikut jadi u_...!)
    const safeArgs =
      !isQrTable && Array.isArray(encryptedStmt.args)
        ? await Promise.all(encryptedStmt.args.map(hashUidForDb))
        : encryptedStmt.args;

    const res = await client.execute({ ...encryptedStmt, args: safeArgs });

    // 5. Jangan tunggu activeMasterKey E2EE untuk tabel publik/QR
    return isQrTable ? res : decryptResultRows(res);
  },

  async batch(stmts, mode) {
    const firstStmt = Array.isArray(stmts) && stmts.length > 0 ? stmts[0] : null;
    const targetUserId =
      firstStmt && typeof firstStmt === "object"
        ? extractUserIdFromQuery(firstStmt.sql, firstStmt.args)
        : null;
    const client = await resolveClientForUser(targetUserId);

    await ensureUidMigrated(targetUserId, client);

    const safeStmts = await Promise.all(
      (stmts || []).map(async (s) => {
        if (typeof s === "string") return s;
        const lowerSql = (s.sql || "").toLowerCase();
        const isQrTable = QR_LOAN_TABLES.some((tbl) => lowerSql.includes(tbl));
        const encrypted = isQrTable ? s : await encryptStatementArgs(s);
        const safeArgs =
          !isQrTable && Array.isArray(encrypted.args)
            ? await Promise.all(encrypted.args.map(hashUidForDb))
            : encrypted.args;
        return { ...encrypted, args: safeArgs };
      })
    );

    return client.batch(safeStmts, mode);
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
  const key = await waitForMasterKey();
  if (!key || !uid || uid === "guest") return;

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

            const encrypted = await encryptField(String(val), key);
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
// --- 7. RETENTION GUARD HELPERS (MULTI-SERVER 4 SLOT: SG1, SG2, JP1, JP2) ---
export function getTursoClientBySlot(slot) {
  switch (String(slot || "").toUpperCase()) {
    case "SG1":
      return sgPrimary;
    case "SG2":
      return sgSecondary;
    case "JP1":
      return jpPrimary;
    case "JP2":
      return jpSecondary;
    default:
      return null;
  }
}

export function getAllAvailableServerSlots() {
  const slots = ["SG1", "JP1"];
  if (sgSecondary) slots.push("SG2");
  if (jpSecondary) slots.push("JP2");
  return slots;
}

// 1. Hitung jumlah transaksi dalam 1 tahun (365 hari) terakhir pada 1 slot server
export async function countTransactionsLastYearBySlot(uid, slot) {
  const client = getTursoClientBySlot(slot);
  if (!client || !uid || uid === "guest") return 0;

  const hashedUid = await hashUidForDb(uid);
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

  const res = await client.execute({
    sql: `SELECT COUNT(*) as total FROM transactions WHERE user_id IN (?, ?) AND date >= ?`,
    args: [uid, hashedUid, oneYearAgo.toISOString()],
  });
  return Number(res.rows[0]?.total || 0);
}

// 2. Ambil tanggal transaksi paling lama pada 1 slot server
export async function getOldestTransactionDateBySlot(uid, slot) {
  const client = getTursoClientBySlot(slot);
  if (!client || !uid || uid === "guest") return null;

  const hashedUid = await hashUidForDb(uid);
  const res = await client.execute({
    sql: `SELECT MIN(date) as oldest FROM transactions WHERE user_id IN (?, ?)`,
    args: [uid, hashedUid],
  });
  return res.rows[0]?.oldest || null;
}

// 3. Hapus transaksi lebih tua dari 5 tahun (tahun ke-6) pada 1 slot server
export async function deleteTransactionsBeforeBySlot(uid, cutoffIso, slot) {
  const client = getTursoClientBySlot(slot);
  if (!client || !uid || uid === "guest") return 0;

  const hashedUid = await hashUidForDb(uid);
  const res = await client.execute({
    sql: `DELETE FROM transactions WHERE user_id IN (?, ?) AND date < ?`,
    args: [uid, hashedUid, cutoffIso],
  });
  return Number(res.rowsAffected || 0);
}

// 4. Hapus seluruh data user di 1 slot server (aturan 1 tahun penuh < 10 transaksi)
export async function deleteAllUserDataBySlot(uid, slot) {
  const client = getTursoClientBySlot(slot);
  if (!client || !uid || uid === "guest") return;

  const hashedUid = await hashUidForDb(uid);
  const tables = [
    "transactions",
    "wgen_accounts",
    "savings_goals",
    "budgets",
    "debts",
    "user_security",
    "wgen_admin_fee_logs",
  ];

  for (const table of tables) {
    try {
      await client.execute({
        sql: `DELETE FROM ${table} WHERE user_id IN (?, ?)`,
        args: [uid, hashedUid],
      });
    } catch {
      // Abaikan jika tabel tersebut belum ada di slot ini
    }
  }
}
// --- 8. AUTO-SYNC USER SECURITY (1 UID = 1 KUNCI DI SEMUA SERVER SG1/SG2/JP1/JP2) ---
export async function getUserSecurityRow(uid) {
  if (!uid || uid === "guest") return null;

  // 1. Cek server aktif dulu
  const activeClient = await resolveClientForUser(uid);
  await ensureUserSecurityTable(activeClient);
  const res = await activeClient.execute({
    sql: "SELECT * FROM user_security WHERE user_id = ? LIMIT 1",
    args: [uid],
  });
  if (res.rows[0]) return res.rows[0];

  // 2. Jika belum ada di server aktif, cari di server lain (SG1, JP1, SG2, JP2)
  const slots = getAllAvailableServerSlots();
  for (const slot of slots) {
    const client = getTursoClientBySlot(slot);
    if (!client || client === activeClient) continue;
    try {
      await ensureUserSecurityTable(client);
      const otherRes = await client.execute({
        sql: "SELECT * FROM user_security WHERE user_id = ? LIMIT 1",
        args: [uid],
      });
      if (otherRes.rows[0]) {
        const found = otherRes.rows[0];
        // Otomatis salin ke server aktif supaya berikutnya langsung ketemu!
        await activeClient.execute({
          sql: `
            INSERT INTO user_security (user_id, kdf_salt, wrapped_key_pin, wrapped_key_recovery, updated_at)
            VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(user_id) DO UPDATE SET
              kdf_salt = excluded.kdf_salt,
              wrapped_key_pin = excluded.wrapped_key_pin,
              wrapped_key_recovery = excluded.wrapped_key_recovery,
              updated_at = CURRENT_TIMESTAMP
          `,
          args: [
            found.user_id,
            found.kdf_salt,
            found.wrapped_key_pin,
            found.wrapped_key_recovery,
          ],
        });
        console.log(`[E2EE Sync] Kunci UID disalin otomatis dari ${slot} ke server aktif ✅`);
        return found;
      }
    } catch {
      // Abaikan jika slot lain gagal diakses sementara
    }
  }

  return null;
}

export async function saveUserSecurityRow({
  uid,
  kdfSalt,
  wrappedKeyPin,
  wrappedKeyRecovery,
}) {
  if (!uid || uid === "guest") return;

  // Simpan ke SEMUA server sekaligus (SG1, SG2, JP1, JP2) agar 1 UID selalu 1 kunci
  const slots = getAllAvailableServerSlots();
  await Promise.allSettled(
    slots.map(async (slot) => {
      const client = getTursoClientBySlot(slot);
      if (!client) return;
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
    })
  );
}

export async function updateUserWrappedPin({ uid, wrappedKeyPin }) {
  if (!uid || uid === "guest") return;

  // Update PIN ke SEMUA server sekaligus
  const slots = getAllAvailableServerSlots();
  await Promise.allSettled(
    slots.map(async (slot) => {
      const client = getTursoClientBySlot(slot);
      if (!client) return;
      await ensureUserSecurityTable(client);
      await client.execute({
        sql: `
          UPDATE user_security
          SET wrapped_key_pin = ?, updated_at = CURRENT_TIMESTAMP
          WHERE user_id = ?
        `,
        args: [wrappedKeyPin, uid],
      });
    })
  );
}
