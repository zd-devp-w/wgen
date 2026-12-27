import { createClient } from "@libsql/client/web";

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
      return primaryClient.execute(stmt);
    }
    const targetUserId = extractUserIdFromQuery(stmt.sql, stmt.args);
    const client = await resolveClientForUser(targetUserId);
    return client.execute(stmt);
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