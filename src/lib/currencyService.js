// src/lib/currencyService.js
import { Preferences } from '@capacitor/preferences';

const GRAM_PER_TROY_OUNCE = 31.1034768;

/**
 * Helper sinkronisasi semua kurs valas & harga emas ke Native Android Widget (Tanpa Crypto)
 */
async function syncRateToAndroidWidget(rates) {
  try {
    if (!rates || !rates.IDR) return;

    const idrRate = Number(rates.IDR);
    const cryptoCodes = ['BTC', 'ETH', 'USDT'];
    const widgetRates = {
      USD: idrRate,
      IDR: 1
    };

    // Hitung semua kurs valas terhadap IDR (lewati crypto)
    Object.keys(rates).forEach((code) => {
      if (
        code !== 'USD' &&
        code !== 'IDR' &&
        code !== 'XAU' &&
        code !== 'GOLD_IDR' &&
        !cryptoCodes.includes(code)
      ) {
        const val = Number(rates[code]);
        if (val > 0) {
          widgetRates[code] = Number((idrRate / val).toFixed(6));
        }
      }
    });

    // Jalur 1: Harga Emas Antam IDR (dengan premi 12%) -> khusus target IDR
    if (rates.GOLD_IDR && Number(rates.GOLD_IDR) > 0) {
      widgetRates.XAU = Math.round(Number(rates.GOLD_IDR));
    } else if (rates.XAU && Number(rates.XAU) > 0) {
      const spotUSDPerGram = (1 / Number(rates.XAU)) / GRAM_PER_TROY_OUNCE;
      widgetRates.XAU = Math.round(spotUSDPerGram * idrRate * 1.12);
    }

    // Jalur 2: Harga Spot Emas Murni dalam IDR (tanpa premi 12%) -> untuk target non-IDR (USD, JPY + 3.5%, dll)
    if (rates.XAU && Number(rates.XAU) > 0) {
      const spotUSDPerGram = (1 / Number(rates.XAU)) / GRAM_PER_TROY_OUNCE;
      widgetRates.XAU_SPOT_IDR = Number((spotUSDPerGram * idrRate).toFixed(4));
    }

    await Preferences.set({
      key: 'wgen_live_rates_json',
      value: JSON.stringify(widgetRates)
    });

    // Pertahankan key JPY lama untuk kompatibilitas mundur
    if (widgetRates.JPY) {
      await Preferences.set({
        key: 'wgen_jpy_to_idr',
        value: widgetRates.JPY.toFixed(2)
      });
    }
  } catch (e) {
    // Abaikan jika berjalan di web browser biasa
  }
}

/**
 * Helper internal: Ambil cache kurs dari localStorage secara instan (sinkron)
 */
function getLocalCachedRates() {
  try {
    const cached = localStorage.getItem('wgen_cached_rates');
    return cached ? JSON.parse(cached) : null;
  } catch (e) {
    return null;
  }
}

/**
 * Helper internal: Fetch Spot Emas XAU/USD Real-Time (Gold-API -> Backup GoldPrice.dev)
 */
async function fetchSpotGoldUsdPerOunce() {
  // Primary: Gold-API.com (Real-time 30s, keyless, unlimited)
  try {
    const res = await fetch('https://api.gold-api.com/price/XAU', { cache: 'no-cache' });
    const data = await res.json();
    if (data && Number(data.price) > 0) {
      return Number(data.price);
    }
  } catch (e) {
    console.warn('⚠️ Gold-API primary gagal, beralih ke backup:', e);
  }

  // Backup: GoldPrice.dev (Delay 15 menit, keyless)
  try {
    const backupRes = await fetch('https://api.goldprice.dev/v1/prices?symbol=XAU-USD-SPOT', { cache: 'no-cache' });
    const backupData = await backupRes.json();
    const rawPrice = backupData?.symbols?.[0]?.price;
    if (rawPrice && Number(rawPrice) > 0) {
      return Number(rawPrice);
    }
  } catch (e2) {
    console.warn('⚠️ GoldPrice.dev backup juga gagal:', e2);
  }

  return 0;
}

/**
 * Fetch Kurs Live Valas & Harga Emas Terbaru
 */
export async function fetchLiveExchangeRates() {
  const cachedRates = getLocalCachedRates() || {};
  const cachedTime = localStorage.getItem('wgen_rates_updated');

  // Refresh cache jika sudah lebih dari 15 menit (agar emas & valas tetap segar)
  const CACHE_TTL = 15 * 60 * 1000;
  if (cachedRates && cachedTime && (Date.now() - Number(cachedTime) < CACHE_TTL) && cachedRates.GOLD_IDR && cachedRates.XAU) {
    syncRateToAndroidWidget(cachedRates);
    return cachedRates;
  }

  let liveRates = { ...cachedRates };

  // 1. Fetch Kurs Valas (USD Base) & Spot Emas XAU/USD secara paralel
  const [fxResult, xauUsdPerOz] = await Promise.all([
    fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-cache' })
      .then((res) => res.json())
      .catch((err) => {
        console.warn('⚠️ Gagal fetch kurs valas live:', err);
        return null;
      }),
    fetchSpotGoldUsdPerOunce()
  ]);

  if (fxResult && fxResult.result === 'success' && fxResult.rates) {
    liveRates = { ...liveRates, ...fxResult.rates };
  }

  // Simpan XAU dalam format basis USD (1 USD = sekian Troy Ounce XAU) agar konsisten dengan open.er-api
  if (xauUsdPerOz > 0) {
    liveRates.XAU = 1 / xauUsdPerOz;
  }

  // 2. Fetch Live Harga Emas Antam khusus IDR (Logam Mulia)
  let antamFetched = false;
  try {
    const goldRes = await fetch('https://logam-mulia-api.vercel.app/prices/hargaemas-org');
    const goldData = await goldRes.json();

    if (goldData && goldData.data && goldData.data[0] && goldData.data[0].harga) {
      const rawPrice = goldData.data[0].harga.replace(/[^0-9]/g, '');
      const antamGramPrice = parseFloat(rawPrice);
      if (antamGramPrice > 0) {
        liveRates.GOLD_IDR = antamGramPrice;
        antamFetched = true;
      }
    }
  } catch (gErr) {
    try {
      const backupRes = await fetch('https://indonesia-currency-api.vercel.app/api/gold');
      const backupData = await backupRes.json();
      if (backupData && backupData.price) {
        liveRates.GOLD_IDR = parseFloat(backupData.price);
        antamFetched = true;
      }
    } catch (err2) {
      console.warn('⚠️ API Emas Antam offline, hitung otomatis dari Spot XAU Real-Time.');
    }
  }

  // Kalkulasi otomatis GOLD_IDR dari Spot XAU Real-Time (Gold-API) + Premi Antam 12%
  if (!antamFetched && liveRates.XAU && liveRates.IDR) {
    const spotUSDPerGram = (1 / liveRates.XAU) / GRAM_PER_TROY_OUNCE;
    liveRates.GOLD_IDR = Math.round(spotUSDPerGram * liveRates.IDR * 1.12);
  }

  // Simpan ke storage web & sinkronkan ke Widget Android
  localStorage.setItem('wgen_cached_rates', JSON.stringify(liveRates));
  localStorage.setItem('wgen_rates_updated', String(Date.now()));
  await syncRateToAndroidWidget(liveRates);

  return liveRates;
}

/**
 * Menghitung Harga Emas Real per Gram dalam Mata Uang Tujuan
 */
export function getGoldPricePerGram(targetCurrency = 'IDR', liveRates = null) {
  const activeRates = (liveRates && Object.keys(liveRates).length > 0)
    ? liveRates
    : getLocalCachedRates();

  if (!activeRates) return 0;

  // 1. KHUSUS IDR -> Emas Fisik Antam / Spot IDR
  if (targetCurrency === 'IDR') {
    if (activeRates.GOLD_IDR && activeRates.GOLD_IDR > 0) {
      return Math.round(activeRates.GOLD_IDR);
    }
    if (activeRates.XAU && activeRates.IDR) {
      const spotUSDPerGram = (1 / activeRates.XAU) / GRAM_PER_TROY_OUNCE;
      return Math.round(spotUSDPerGram * activeRates.IDR * 1.12);
    }
    return 0;
  }

  // 2. JPY / USD / MATA UANG LAIN -> Spot Emas Murni Dunia (dari Gold-API)
  if (activeRates.XAU && activeRates.XAU > 0) {
    const goldUSDPerOunce = 1 / activeRates.XAU;
    const goldUSDPerGram = goldUSDPerOunce / GRAM_PER_TROY_OUNCE;

    const targetRate = targetCurrency === 'USD' ? 1 : (activeRates[targetCurrency] || 1);
    const localTaxMultiplier = (targetCurrency === 'JPY') ? 1.035 : 1.0;

    const finalPrice = goldUSDPerGram * targetRate * localTaxMultiplier;
    return targetCurrency === 'USD' ? Number(finalPrice.toFixed(2)) : Math.round(finalPrice);
  }

  return 0;
}

/**
 * Konversi Nilai Mata Uang Dinamis (Valas, Emas, dan Crypto)
 */
export function convertCurrencyDynamic(amount, fromCurr = 'USD', toCurr = 'IDR', liveRates = null) {
  const amt = parseFloat(amount) || 0;
  if (amt === 0) return 0;

  const cleanFrom = (fromCurr || 'USD').toUpperCase();
  const cleanTo = (toCurr || 'USD').toUpperCase();
  if (cleanFrom === cleanTo) return amt;

  const activeRates = (liveRates && Object.keys(liveRates).length > 0)
    ? liveRates
    : getLocalCachedRates();

  if (!activeRates) return amt;

  const cryptoCodes = ['BTC', 'ETH', 'USDT'];

  // Konversi dari Emas (XAU)
  if (cleanFrom === 'XAU') {
    if (cleanTo === 'IDR') {
      return amt * getGoldPricePerGram('IDR', activeRates);
    }
    const goldPriceUSD = getGoldPricePerGram('USD', activeRates);
    const totalUSD = amt * goldPriceUSD;
    if (cryptoCodes.includes(cleanTo)) {
      return activeRates[cleanTo] ? totalUSD * activeRates[cleanTo] : 0;
    }
    const toRate = cleanTo === 'USD' ? 1 : (activeRates[cleanTo] || 1);
    return totalUSD * toRate;
  }

  // Konversi ke Emas (XAU)
  if (cleanTo === 'XAU') {
    if (cleanFrom === 'IDR') {
      const goldIdr = getGoldPricePerGram('IDR', activeRates);
      return goldIdr > 0 ? amt / goldIdr : 0;
    }
    let amtInUSD = 0;
    if (cryptoCodes.includes(cleanFrom)) {
      amtInUSD = activeRates[cleanFrom] ? amt / activeRates[cleanFrom] : 0;
    } else {
      const fromRate = cleanFrom === 'USD' ? 1 : (activeRates[cleanFrom] || 1);
      amtInUSD = amt / fromRate;
    }
    const goldPriceUSD = getGoldPricePerGram('USD', activeRates);
    return goldPriceUSD > 0 ? amtInUSD / goldPriceUSD : 0;
  }

  // Konversi Valas / Crypto biasa (Pastikan USD SELALU = 1)
  const rateFrom = cleanFrom === 'USD' ? 1 : (activeRates[cleanFrom] || 1);
  const rateTo = cleanTo === 'USD' ? 1 : (activeRates[cleanTo] || 1);

  const amountInUSD = amt / rateFrom;
  return amountInUSD * rateTo;
}

/**
 * Helper Simbol Mata Uang & Komoditas Dinamis
 */
export function getCurrencySymbolDynamic(code) {
  const symbols = {
    XAU: '🥇', BTC: '₿', ETH: 'Ξ', USDT: '₮',
    USD: '$', EUR: '€', GBP: '£', JPY: '¥', IDR: 'Rp',
    SAR: '﷼', SGD: 'S$', MYR: 'RM', KRW: '₩', THB: '฿',
    AUD: 'A$', CNY: '¥', AED: 'DH', CAD: 'CA$', HKD: 'HK$',
    NZD: 'NZ$', INR: '₹', VND: '₫', PHP: '₱', TWD: 'NT$',
    CHF: 'CHF', QAR: 'QR'
  };
  return symbols[code] || code;
}

/**
 * Sinkronisasi mata uang tujuan utama ke Native Android Widget
 */
export async function syncWidgetTargetCurrency(targetCode) {
  try {
    if (!targetCode) return;
    await Preferences.set({
      key: 'wgen_widget_target_currency',
      value: String(targetCode).trim().toUpperCase()
    });
  } catch (e) {}
}

// 🚀 ALIAS EXPORT (Biar Dashboard & komponen lama yang memanggil convertCurrency tidak crash!)
export const convertCurrency = convertCurrencyDynamic;
export const getCurrencySymbol = getCurrencySymbolDynamic;