import { turso } from './turso';
import { getLocalData, setLocalCacheBulk } from './db';

// Pemetaan nama tabel Turso ke nama Object Store di IndexedDB (db.js)
const STORE_ALIAS_MAP = {
  savings_goals: 'savings'
};

function resolveStoreName(storeName) {
  return STORE_ALIAS_MAP[storeName] || storeName;
}

/**
 * Fetch data dari Turso DB. Jika offline / error koneksi, otomatis fallback ke IndexedDB.
 * @param {string} storeName Nama tabel / store IndexedDB ('transactions', 'budgets', 'savings', 'debts')
 * @param {object} queryObj Object query Turso { sql: string, args: array }
 * @param {string} userId UID Pengguna
 */
export async function fetchWithOfflineFallback(storeName, queryObj, userId) {
  const idbStoreName = resolveStoreName(storeName);

  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('Koneksi offline terdeteksi');
    }

    const res = await turso.execute(queryObj);
    const rawRows = res.rows || [];

    // Pastikan setiap object punya 'id' valid untuk keyPath IndexedDB
    const validRows = rawRows.map((row) => ({
      ...row,
      id: row.id || crypto.randomUUID()
    }));

    // Update Cache Snapshot di IndexedDB lokal (dibungkus try/catch terpisah agar error IDB tidak memicu false Offline Mode)
    try {
      await setLocalCacheBulk(idbStoreName, validRows);
    } catch (cacheErr) {
      console.warn(`[Cache Skip] Gagal menyimpan snapshot lokal untuk ${idbStoreName}:`, cacheErr.message);
    }

    return validRows;
  } catch (err) {
    console.warn(`[Offline Mode] Fetch ${storeName} dari Turso Cloud gagal. Mengambil dari IndexedDB lokal (${idbStoreName})...`, err.message);

    try {
      const localRows = await getLocalData(idbStoreName, userId);
      return Array.isArray(localRows) ? localRows : [];
    } catch (idbErr) {
      console.warn(`[IndexedDB Fallback] Store ${idbStoreName} tidak tersedia:`, idbErr.message);
      return [];
    }
  }
}

// Helper Get Transactions
export async function getTransactions(userId) {
  return await fetchWithOfflineFallback(
    'transactions',
    {
      sql: `SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC, created_at DESC`,
      args: [userId]
    },
    userId
  );
}

// Helper Get Budgets
export async function getBudgets(userId, monthKey) {
  return await fetchWithOfflineFallback(
    'budgets',
    {
      sql: `SELECT * FROM budgets WHERE user_id = ? AND month = ? LIMIT 20`,
      args: [userId, monthKey]
    },
    userId
  );
}

// Helper Get Savings Goals
export async function getSavingsGoals(userId) {
  return await fetchWithOfflineFallback(
    'savings_goals',
    {
      sql: `SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at DESC`,
      args: [userId]
    },
    userId
  );
}