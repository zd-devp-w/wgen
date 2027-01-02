// src/lib/adminFeeGuard.js
// Pengaman jadwal pemotongan biaya admin bulanan (universal waktu lokal)
// Aturan: hanya boleh dipotong pada tanggal jatuh tempo pukul 09:00:00 s.d. 23:59:59

/**
 * Mengambil tanggal & jam saat ini berdasarkan waktu lokal perangkat (WIB / TZ user).
 * @param {Date} now
 * @param {string|null} timeZone - opsional, misal 'Asia/Jakarta', default TZ perangkat
 */
export function getLocalNowParts(now = new Date(), timeZone = null) {
  const options = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  };
  if (timeZone) options.timeZone = timeZone;

  const parts = new Intl.DateTimeFormat('en-GB', options).formatToParts(now);
  const map = {};
  parts.forEach((p) => {
    map[p.type] = p.value;
  });

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour === '24' ? '0' : map.hour);
  const minute = Number(map.minute);
  const second = Number(map.second);

  const dateKey = `${map.year}-${map.month}-${map.day}`; // YYYY-MM-DD
  const monthKey = `${map.year}-${map.month}`; // YYYY-MM

  return { year, month, day, hour, minute, second, dateKey, monthKey };
}

/**
 * Cek apakah biaya admin BOLEH dipotong sekarang.
 * - Jika feeDay = 2, maka hanya boleh dipotong pada tanggal 2 antara jam 09:00:00 - 23:59:59.
 * - Jika masih jam 00:00 - 08:59 -> FALSE (ditahan dulu).
 * - Jika sudah lewat ke tanggal 3 -> FALSE (kecuali jika pakai mode catch-up).
 * - Jika bulan ini sudah dipotong -> FALSE (cegah dobel).
 *
 * @param {Object} params
 * @param {number} params.feeDay - Tanggal potong (1-31)
 * @param {string} [params.lastDeductedMonth] - Format 'YYYY-MM' atau 'YYYY-MM-DD'
 * @param {number} [params.startHour=9] - Jam mulai potong (default 09:00)
 * @param {number} [params.endHour=23] - Jam akhir potong (default 23:59:59)
 * @param {string|null} [params.timeZone=null] - Contoh 'Asia/Jakarta'
 * @param {Date} [params.now=new Date()]
 */
export function canDeductAdminFeeNow({
  feeDay,
  lastDeductedMonth = '',
  startHour = 9,
  endHour = 23,
  timeZone = null,
  now = new Date(),
}) {
  const targetDay = Number(feeDay);
  if (!targetDay || targetDay < 1 || targetDay > 31) {
    return { allowed: false, reason: 'INVALID_FEE_DAY' };
  }

  const local = getLocalNowParts(now, timeZone);

  // 1. Cek apakah bulan ini sudah pernah dipotong
  const lastMonthStr = String(lastDeductedMonth || '').slice(0, 7);
  if (lastMonthStr === local.monthKey) {
    return { allowed: false, reason: 'ALREADY_DEDUCTED_THIS_MONTH', local };
  }

  // 2. Pastikan tanggal cocok (misal tgl 2, tidak potong di tgl 1 atau tgl 3)
  // Antisipasi bulan pendek (misal feeDay 31 di Februari -> jatuh di akhir bulan)
  const lastDayOfMonth = new Date(local.year, local.month, 0).getDate();
  const effectiveDay = Math.min(targetDay, lastDayOfMonth);

  if (local.day !== effectiveDay) {
    return { allowed: false, reason: 'NOT_DUE_DATE', effectiveDay, local };
  }

  // 3. Cek jam kerja potong: 09:00:00 s.d. 23:59:59
  if (local.hour < startHour) {
    return {
      allowed: false,
      reason: 'BEFORE_CUTOFF_TIME', // masih jam 00:00 - 08:59
      effectiveDay,
      local,
    };
  }

  if (local.hour > endHour) {
    return { allowed: false, reason: 'AFTER_CUTOFF_TIME', effectiveDay, local };
  }

  return {
    allowed: true,
    reason: 'OK',
    effectiveDay,
    dateKey: local.dateKey,
    monthKey: local.monthKey,
    local,
  };
}