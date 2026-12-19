// src/utils/customContractLimits.js
import { convertCurrencyDynamic } from '../lib/currencyService';

/**
 * Mengubah teks nominal Indonesia/umum menjadi angka (mis: "80.000.000" atau "80 juta" -> 80000000)
 */
function parseAmountToken(numStr, unitStr = '') {
  const cleanUnit = String(unitStr || '').toLowerCase();
  let s = String(numStr || '').trim();

  // Jika ada koma & titik sekaligus, atau 3 digit setelah koma/titik = pemisah ribuan
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    // Format Inggris: 100,000,000 atau 100,000.50
    s = s.replace(/,/g, '');
  } else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
    // Format Indonesia: 100.000.000 atau 100.000,50
    s = s.replace(/\./g, '').replace(/,/g, '.');
  } else {
    // Desimal tunggal (mis: 10,99 atau 10.99)
    s = s.replace(/,/g, '.');
  }

  let val = Number(s);
  if (!Number.isFinite(val) || val <= 0) return null;

  if (/miliar|milyar|billion|b\b/i.test(cleanUnit)) {
    val *= 1_000_000_000;
  } else if (/juta|jt|million|m\b/i.test(cleanUnit)) {
    val *= 1_000_000;
  } else if (/ribu|rb|thousand|k\b/i.test(cleanUnit)) {
    val *= 1_000;
  }

  return Math.round(val);
}
/**
 * Mencari angka batas maksimal & minimal langsung dari isi pasal kustom.
 */
export function extractLimitsFromClauses(clauses = []) {
  if (!Array.isArray(clauses) || clauses.length === 0) {
    return { detectedMin: null, detectedMax: null };
  }

  const fullText = clauses
    .map((c) => `${c.title || ''} ${c.body || ''}`)
    .join('\n');

  let detectedMax = null;
  let detectedMin = null;

  // 1) Pola kata kunci MAKSIMAL (maks 80jt, hingga Rp 80.000.000, up to 50,000,000)
  const maxRegex =
    /(?:maks(?:imal)?|max(?:imum)?|hingga|sampai\s+dengan|s\/d|up\s+to|上限|最多|حد\s*أقصى)\s*(?:rp\.?|idr)?\s*([\d.,]+)\s*(miliar|milyar|juta|jt|ribu|rb)?/gi;

  let match;
  while ((match = maxRegex.exec(fullText)) !== null) {
    const parsed = parseAmountToken(match[1], match[2]);
    if (parsed && parsed >= 100_000) {
      detectedMax = detectedMax ? Math.max(detectedMax, parsed) : parsed;
    }
  }

  // 2) Pola RENTANG (contoh: "Rp11.000.000 – Rp80.000.000" atau "300rb - 10,99jt")
  const rangeRegex =
    /(?:rp\.?|idr)?\s*([\d.,]+)\s*(miliar|milyar|juta|jt|ribu|rb)?\s*[-–—]\s*(?:rp\.?|idr)?\s*([\d.,]+)\s*(miliar|milyar|juta|jt|ribu|rb)?/gi;

  while ((match = rangeRegex.exec(fullText)) !== null) {
    const startVal = parseAmountToken(match[1], match[2]);
    const endVal = parseAmountToken(match[3], match[4]);
    if (endVal && endVal >= 100_000) {
      detectedMax = detectedMax ? Math.max(detectedMax, endVal) : endVal;
    }
    if (startVal && startVal >= 100_000) {
      detectedMin = detectedMin ? Math.min(detectedMin, startVal) : startVal;
    }
  }

  // 3) Pola kata kunci MINIMAL
  const minRegex =
    /(?:min(?:imal)?|minimum|下限|最少|حد\s*أدنى)\s*(?:rp\.?|idr)?\s*([\d.,]+)\s*(miliar|milyar|juta|jt|ribu|rb)?/gi;

  while ((match = minRegex.exec(fullText)) !== null) {
    const parsed = parseAmountToken(match[1], match[2]);
    if (parsed && parsed >= 10_000) {
      detectedMin = detectedMin ? Math.min(detectedMin, parsed) : parsed;
    }
  }

  return { detectedMin, detectedMax };
}

/**
 * Aturan batas nominal KHUSUS untuk Mode Kontrak Kustom.
 * Otomatis membaca angka batas dari teks pasal (tanpa hardcode 100jt).
 * Tidak mengubah kontrak paten bawaan (Kontrak 1, 2, 3).
 */
export function getCustomContractLimits({
  isActive = false,
  clauses = [],
  currencyCode = 'IDR',
  liveRates = null,
  customMaxIdr = null // null = bebas / tidak dipatok 100jt kalau teks pasal tidak punya angka
}) {
  if (!isActive) return null;

  const { detectedMin, detectedMax } = extractLimitsFromClauses(clauses);

  const cleanCurr = (currencyCode || 'IDR').toUpperCase();
  const minIdr = detectedMin || 100000;
  // Kalau terdeteksi dari pasal pakai angka pasal. Kalau tidak ada, pakai customMaxIdr atau bebas (999 miliar).
  const maxIdr = Math.max(minIdr, detectedMax || customMaxIdr || 999_999_999_999);

  const minVal =
    cleanCurr === 'IDR'
      ? minIdr
      : Math.max(1, Math.round(convertCurrencyDynamic(minIdr, 'IDR', cleanCurr, liveRates)));

  const maxVal =
    cleanCurr === 'IDR'
      ? maxIdr
      : Math.max(minVal, Math.round(convertCurrencyDynamic(maxIdr, 'IDR', cleanCurr, liveRates)));

  return {
    minVal,
    maxVal,
    cleanCurr,
    isAutoDetected: Boolean(detectedMax || detectedMin),
    contractLabel: detectedMax
      ? 'Kontrak Kustom (Auto-Sync dari Pasal)'
      : 'Kontrak Kustom (Bebas)'
  };
}