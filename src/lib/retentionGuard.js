// src/lib/retentionGuard.js
import { deleteUser, signOut } from 'firebase/auth';
import { auth } from './firebase';

export const RETENTION_RULES = {
  MIN_TRANSACTIONS_YEARLY: 10, // Minimal 100 transaksi dalam 1 tahun penuh
  INACTIVE_DAYS_LIMIT: 365,     // 1 tahun penuh
  ROLLING_RETENTION_YEARS: 5,   // Simpan 5 tahun ke belakang; tahun ke-6 hapus data 5 tahun lalu
};

/**
 * Daftar 4 slot server Turso (2 negara: Singapura & Tokyo).
 * Sesuaikan ID slot dengan penamaan di file turso.js kamu.
 */
export const DEFAULT_SERVER_SLOTS = ['SG1', 'SG2', 'JP1', 'JP2'];

/**
 * Menghitung usia akun & rentang tanggal untuk aturan 1 tahun dan 5 tahun
 */
export function evaluateRetentionStatus({ creationTimeIso, totalTxLast12Months, oldestTxDateIso }) {
  const now = new Date();
  const createdAt = creationTimeIso ? new Date(creationTimeIso) : now;
  const accountAgeDays = Math.floor((now - createdAt) / (1000 * 60 * 60 * 24));
  const accountAgeYears = accountAgeDays / 365;

  // Batas 5 tahun ke belakang (untuk pembersihan di tahun ke-6)
  const fiveYearsAgo = new Date(now);
  fiveYearsAgo.setFullYear(now.getFullYear() - RETENTION_RULES.ROLLING_RETENTION_YEARS);
  const cutoff5YearsIso = fiveYearsAgo.toISOString();

  // Aturan 1: Akun sudah berumur >= 1 tahun penuh, tapi transaksi 1 tahun terakhir < 100
  const shouldPurgeAccount =
    accountAgeDays >= RETENTION_RULES.INACTIVE_DAYS_LIMIT &&
    totalTxLast12Months < RETENTION_RULES.MIN_TRANSACTIONS_YEARLY;

  // Peringatan dini (30 hari sebelum genap 1 tahun)
  const isNearAccountPurge =
    !shouldPurgeAccount &&
    accountAgeDays >= RETENTION_RULES.INACTIVE_DAYS_LIMIT - 30 &&
    accountAgeDays < RETENTION_RULES.INACTIVE_DAYS_LIMIT &&
    totalTxLast12Months < RETENTION_RULES.MIN_TRANSACTIONS_YEARLY;

  // Aturan 2: Sudah masuk tahun ke-6 (umur akun >= 5 tahun) dan masih ada data lebih tua dari 5 tahun
  const hasExpired5YearData =
    accountAgeYears >= RETENTION_RULES.ROLLING_RETENTION_YEARS &&
    oldestTxDateIso &&
    new Date(oldestTxDateIso) < fiveYearsAgo;

  return {
    accountAgeDays,
    accountAgeYears,
    daysLeftToPurge: Math.max(0, RETENTION_RULES.INACTIVE_DAYS_LIMIT - accountAgeDays),
    txNeeded: Math.max(0, RETENTION_RULES.MIN_TRANSACTIONS_YEARLY - totalTxLast12Months),
    cutoff5YearsIso,
    shouldPurgeAccount,
    isNearAccountPurge,
    hasExpired5YearData,
  };
}

/**
 * Bersihkan semua cache lokal (localStorage & IndexedDB) khusus WGen Note
 */
export async function wipeLocalUserData() {
  const keysToKeep = ['wgen_lang', 'wgen_theme', 'wgen_dark_mode', 'wgen_theme_mode', 'wgen_dev_brand'];
  const allKeys = Object.keys(localStorage);
  allKeys.forEach((key) => {
    if (key.startsWith('wgen_') && !keysToKeep.includes(key)) {
      localStorage.removeItem(key);
    }
  });

  if (typeof indexedDB !== 'undefined' && indexedDB.databases) {
    try {
      const dbs = await indexedDB.databases();
      for (const db of dbs) {
        if (db.name && db.name.toLowerCase().includes('wgen')) {
          indexedDB.deleteDatabase(db.name);
        }
      }
    } catch (err) {
      console.warn('Gagal membersihkan IndexedDB:', err);
    }
  }
}

/**
 * Cek & jalankan pengaman retensi lintas 4 server Turso (2 negara).
 * Semua fungsi query menerima parameter (uid, slot) supaya bisa menyapu setiap slot.
 */
export async function runRetentionGuard({
  user,
  serverSlots = DEFAULT_SERVER_SLOTS,
  countTxLastYear,   // async (uid, slot) => number
  getOldestTxDate,   // async (uid, slot) => string | null (ISO date)
  deleteOldTxBefore, // async (uid, cutoffIso, slot) => number
  deleteAllUserData, // async (uid, slot) => void
}) {
  if (!user?.uid) return { action: 'skip' };

  const creationTimeIso = user.metadata?.creationTime || null;

  // 1. Hitung total transaksi 1 tahun terakhir & cari tanggal paling lama di SEMUA 4 server
  const [countResults, oldestResults] = await Promise.all([
    Promise.allSettled(serverSlots.map((slot) => countTxLastYear(user.uid, slot))),
    Promise.allSettled(serverSlots.map((slot) => getOldestTxDate(user.uid, slot))),
  ]);

  let totalTxLast12Months = 0;
  countResults.forEach((res) => {
    if (res.status === 'fulfilled' && Number.isFinite(res.value)) {
      totalTxLast12Months += res.value;
    }
  });

  let oldestTxDateIso = null;
  oldestResults.forEach((res) => {
    if (res.status === 'fulfilled' && res.value) {
      if (!oldestTxDateIso || new Date(res.value) < new Date(oldestTxDateIso)) {
        oldestTxDateIso = res.value;
      }
    }
  });

  // Kalau semua 4 server gagal dihubungi (misal user offline), tunda pengecekan
  const allCountsFailed = countResults.every((r) => r.status === 'rejected');
  if (allCountsFailed) {
    return { action: 'skip_offline' };
  }

  const status = evaluateRetentionStatus({
    creationTimeIso,
    totalTxLast12Months,
    oldestTxDateIso,
  });

  // 2. Prioritas 1: Hapus akun & semua data di KE-4 SERVER sekaligus
  if (status.shouldPurgeAccount) {
    await Promise.allSettled(serverSlots.map((slot) => deleteAllUserData(user.uid, slot)));
    await wipeLocalUserData();
    try {
      await deleteUser(user);
    } catch {
      await signOut(auth);
    }
    return { action: 'account_purged', status };
  }

  // 3. Prioritas 2: Tahun ke-6 -> hapus data > 5 tahun di KE-4 SERVER sekaligus
  if (status.hasExpired5YearData) {
    const pruneResults = await Promise.allSettled(
      serverSlots.map((slot) => deleteOldTxBefore(user.uid, status.cutoff5YearsIso, slot))
    );
    const deletedCount = pruneResults.reduce(
      (sum, res) => (res.status === 'fulfilled' ? sum + (Number(res.value) || 0) : sum),
      0
    );
    return { action: 'old_data_pruned', deletedCount, status };
  }

  // 4. Prioritas 3: Peringatan dini 30 hari sebelum genap 1 tahun
  if (status.isNearAccountPurge) {
    return { action: 'warning_near_purge', status };
  }

  return { action: 'ok', status };
}