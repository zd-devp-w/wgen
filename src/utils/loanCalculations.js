import { convertCurrencyDynamic, getCurrencySymbolDynamic } from '../lib/currencyService';

export const addMonthsSafely = (dateStr, monthsToAdd) => {
  const base = new Date(`${dateStr}T00:00:00`);
  if (isNaN(base.getTime())) return null;
  const origDay = base.getDate();
  base.setMonth(base.getMonth() + monthsToAdd);
  if (base.getDate() < origDay) {
    base.setDate(0);
  }
  return base;
};

export const formatLocalDateStr = (dateObj) => {
  if (!dateObj || isNaN(dateObj.getTime())) return '';
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// Ekstrak nama Kota / Prefektur / Provinsi dari alamat seluruh negara (ID, JP, EN, AR, CN)
export const extractCityFromAddress = (address) => {
  if (!address || typeof address !== 'string') return '';
  const cleaned = address.trim();
  if (!cleaned) return '';

  // 1. Format eksplisit Indonesia: Kota X / Kab. X
  const idMatch = cleaned.match(/\b(?:Kota|Kabupaten|Kab\.?)\s+([A-Za-z\s]+?)(?=,|$|\.|Kode\s*Pos|\d)/i);
  if (idMatch && idMatch[1]) {
    const prefix = /kota/i.test(idMatch[0]) ? 'Kota ' : 'Kab. ';
    return `${prefix}${idMatch[1].trim()}`;
  }

  // 2. Format Jepang / Mandarin: 東京都, 大阪府, 京都府, 北海道, 横浜市, 北京市, 上海市
  const cjkMatch = cleaned.match(/([^\s,、0-9０-９]{2,6}[都道府県市区县])/);
  if (cjkMatch && cjkMatch[1]) {
    return cjkMatch[1];
  }

  // 3. Format koma internasional (misal: "Shibuya, Tokyo, Japan" atau "123 Main St, New York, NY")
  const parts = cleaned
    .split(/[,،、]/)
    .map((s) => s.replace(/\b\d{3,}[-\s]?\d*\b/g, '').trim())
    .filter(Boolean);

  if (parts.length >= 3) {
    return parts[parts.length - 2];
  }
  if (parts.length === 2) {
    return parts[0].length <= 25 ? parts[0] : parts[1];
  }

  // 4. Input satu baris singkat langsung berupa nama kota (misal: "Tokyo", "London", "Jakarta", "الرياض")
  if (parts.length === 1 && parts[0].length <= 35) {
    return parts[0];
  }

  return '';
};

// Fungsi Perhitungan Denda Sesuai Aturan Micro, Tier A & Tier B (Total Maks Sama: 32,5%)
export const computeTieredPenalty = (
  principal,
  daysLate,
  currencyCode = 'IDR',
  mode = 'auto',
  manualPct = 0,
  liveRates = null
) => {
  if (daysLate <= 0 || principal <= 0) {
    return { percent: 0, amount: 0, maxPercent: 0, tierLabel: '' };
  }

  if (mode === 'manual') {
    const basePct = Number(manualPct) || 0;
    if (basePct <= 0) return { percent: 0, amount: 0, maxPercent: 0, tierLabel: 'Manual' };
    const periods = Math.max(1, Math.ceil(daysLate / 28));
    const totalPct = Number((basePct * periods).toFixed(2));
    return {
      percent: totalPct,
      amount: Math.round(principal * (totalPct / 100)),
      maxPercent: 100,
      tierLabel: 'Manual'
    };
  }

  const cleanCurr = (currencyCode || 'IDR').toUpperCase();
  const equivalentIdr =
    cleanCurr === 'IDR'
      ? principal
      : convertCurrencyDynamic(principal, cleanCurr, 'IDR', liveRates);

  const minIdrThreshold = mode === 'micro' ? 100000 : 300000;
  if (equivalentIdr < minIdrThreshold) {
    return {
      percent: 0,
      amount: 0,
      maxPercent: 0,
      tierLabel: mode === 'micro' ? 'Below Micro' : 'Below Tier A'
    };
  }

  if (equivalentIdr >= 11000000) {
    const periods = Math.min(12, Math.max(1, Math.ceil(daysLate / 28)));
    const cappedPct = Math.min(Number((periods * 2.71).toFixed(2)), 32.5);
    return {
      percent: cappedPct,
      amount: Math.round(principal * (cappedPct / 100)),
      maxPercent: 32.5,
      tierLabel: 'Tier B'
    };
  }

  const activeTierLabel = mode === 'micro' ? 'Micro' : 'Tier A';

  if (daysLate <= 28) {
    return {
      percent: 5,
      amount: Math.round(principal * 0.05),
      maxPercent: 32.5,
      tierLabel: activeTierLabel
    };
  } else {
    const extraDays = daysLate - 28;
    const extraPeriods = Math.min(11, Math.ceil(extraDays / 28));
    const cappedPct = Math.min(Number((5 + extraPeriods * 2.5).toFixed(2)), 32.5);
    return {
      percent: cappedPct,
      amount: Math.round(principal * (cappedPct / 100)),
      maxPercent: 32.5,
      tierLabel: activeTierLabel
    };
  }
};

// Helper: Mendapatkan tanggal jatuh tempo termin ke-N (1-based)
export const getTermDueDate = (debt, termIndex) => {
  if (!debt) return null;
  const totalTerms = Number(debt.installmentCount) || 1;
  if (debt.isInstallment && debt.startDate && totalTerms > 1) {
    if (termIndex === totalTerms && debt.dueDate) {
      return new Date(`${debt.dueDate}T00:00:00`);
    }
    return addMonthsSafely(debt.startDate, termIndex);
  }
  if (debt.dueDate) {
    return new Date(`${debt.dueDate}T00:00:00`);
  }
  return null;
};

// Hitung keterlambatan dan denda berdasarkan tanggal referensi (tanggal bayar atau hari ini)
export const calculateLateStatus = (
  debt,
  referenceDateStr = null,
  fallbackCurrency = 'IDR',
  liveRates = null
) => {
  if (!debt) {
    return {
      isLate: false,
      daysLate: 0,
      activeDaysLate: 0,
      pendingLateFee: 0,
      lateFeeAmount: 0,
      effectiveLatePercent: 0,
      effectiveTotal: 0
    };
  }

  const baseAmount = Number(debt.amount) || 0;
  const principal = Number(debt.principalAmount) || baseAmount;
  const penaltyMode = debt.lateFeeMode || (Number(debt.lateFeePercent) > 0 ? 'manual' : 'auto');
  const manualPct = Number(debt.lateFeePercent) || 0;
  const dCurr = debt.currency || fallbackCurrency;

  const recordedLateFee = (debt.paymentHistory || []).reduce((sum, log) => {
    return sum + (Number(log.lateFeeCharged) || 0);
  }, 0);

  let pendingLateFee = 0;
  let activeDaysLate = 0;

  const isAlreadyPaidOff = debt.statusKey === 'paid' && !referenceDateStr;
  const evalDateStr = referenceDateStr || formatLocalDateStr(new Date());
  const evalDate = new Date(`${evalDateStr}T00:00:00`);

  if (!isAlreadyPaidOff && !isNaN(evalDate.getTime())) {
    const totalTerms = debt.isInstallment ? (Number(debt.installmentCount) || 1) : 1;
    const paidTermsCount = Math.floor(Number(debt.paidInstallments) || 0);
    const currentTermIndex = paidTermsCount + 1;

    if (currentTermIndex <= totalTerms) {
      const termDue = getTermDueDate(debt, currentTermIndex);

      if (termDue && !isNaN(termDue.getTime())) {
        const graceDeadline = new Date(termDue);
        graceDeadline.setDate(graceDeadline.getDate() + 1);

        if (evalDate > graceDeadline) {
          activeDaysLate = Math.floor(
            (evalDate.getTime() - graceDeadline.getTime()) / (1000 * 60 * 60 * 24)
          );
          const penaltyCalc = computeTieredPenalty(
            principal,
            activeDaysLate,
            dCurr,
            penaltyMode,
            manualPct,
            liveRates
          );

          const alreadyChargedForCurrentTerm = (debt.paymentHistory || []).reduce((sum, log) => {
            return log.termIndex === currentTermIndex
              ? sum + (Number(log.lateFeeCharged) || 0)
              : sum;
          }, 0);

          let termPenalty = Math.max(0, penaltyCalc.amount - alreadyChargedForCurrentTerm);

          if (penaltyMode === 'auto' && penaltyCalc.maxPercent > 0) {
            const maxCapAmount = Math.round(principal * (penaltyCalc.maxPercent / 100));
            const remainingCap = Math.max(0, maxCapAmount - recordedLateFee);
            termPenalty = Math.min(termPenalty, remainingCap);
          }

          pendingLateFee = termPenalty;
        }
      }
    }
  }

  const totalLateFee = recordedLateFee + pendingLateFee;
  const isLate = activeDaysLate > 0 || totalLateFee > 0;
  const effectiveLatePercent =
    principal > 0 ? Number(((totalLateFee / principal) * 100).toFixed(2)) : 0;

  return {
    isLate,
    daysLate: activeDaysLate,
    activeDaysLate,
    pendingLateFee,
    lateFeeAmount: totalLateFee,
    effectiveLatePercent,
    effectiveTotal: baseAmount + totalLateFee
  };
};

// Sinkronkan banner pengingat dengan aturan Grace Period 1 Hari
export const getDueReminderStatus = (debt, lateInfo, isFullyPaid) => {
  if (!debt || isFullyPaid) return null;

  const totalTerms = debt.isInstallment ? (Number(debt.installmentCount) || 1) : 1;
  const paidTermsCount = Math.floor(Number(debt.paidInstallments) || 0);
  const targetTermIndex = paidTermsCount + 1;
  if (targetTermIndex > totalTerms) return null;

  const targetDueDate = getTermDueDate(debt, targetTermIndex);
  if (!targetDueDate || isNaN(targetDueDate.getTime())) return null;

  const todayStr = formatLocalDateStr(new Date());
  const today = new Date(`${todayStr}T00:00:00`);
  const diffDays = Math.round((targetDueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const targetDueStr = formatLocalDateStr(targetDueDate);

  const reminderMilestones = [7, 5, 3, 1, 0];
  if (reminderMilestones.includes(diffDays)) {
    return {
      type: diffDays === 0 ? 'today' : 'upcoming',
      daysLeft: diffDays,
      targetDueStr
    };
  }

  if (diffDays === -1) {
    return {
      type: 'today',
      daysLeft: 0,
      targetDueStr
    };
  }

  if (lateInfo?.activeDaysLate > 0) {
    return {
      type: 'overdue',
      daysOverdue: lateInfo.activeDaysLate,
      targetDueStr
    };
  }

  return null;
};

// Konversi & format batas nominal Tier A & Tier B secara real-time mengikuti mata uang
export const formatTierThreshold = (idrAmount, targetCurr, liveRates = null) => {
  const cleanCurr = (targetCurr || 'IDR').toUpperCase();
  const sym = getCurrencySymbolDynamic(cleanCurr);

  const converted =
    cleanCurr === 'IDR'
      ? idrAmount
      : convertCurrencyDynamic(idrAmount, 'IDR', cleanCurr, liveRates);

  const safeNum = Number.isFinite(converted) ? converted : idrAmount;

  let formattedVal = '';
  if (['IDR', 'JPY', 'KRW', 'VND'].includes(cleanCurr)) {
    formattedVal = Math.round(safeNum).toLocaleString('en-US').replace(/,/g, '.');
  } else if (Math.abs(safeNum) < 10) {
    formattedVal = Number(safeNum.toFixed(2)).toLocaleString('en-US');
  } else {
    formattedVal = Math.round(safeNum).toLocaleString('en-US');
  }

  return `${sym} ${formattedVal}`;
};

export const getDynamicTierTexts = (targetCurr, language = 'id', liveRates = null) => {
  const cleanCurr = (targetCurr || 'IDR').toUpperCase();

  const aMin = formatTierThreshold(300000, cleanCurr, liveRates);
  const aMax = formatTierThreshold(10999999, cleanCurr, liveRates);
  const bMin = formatTierThreshold(11000000, cleanCurr, liveRates);
  const bMax = formatTierThreshold(50000000, cleanCurr, liveRates);

  const dynamicMap = {
    id: {
      tierATitle: `A. Pinjaman ${aMin} – ${aMax} (Tier A) [${cleanCurr}]`,
      tierA1: 'Keterlambatan hari ke-1 s.d. ke-28 (setelah grace period): denda tetap sebesar 5% dari pokok pinjaman.',
      tierA2: 'Mulai hari ke-29: tambahan denda sebesar 2,5% untuk setiap periode 28 hari berikutnya.',
      tierA3: 'Akumulasi denda maksimal adalah 32,5% dari pokok pinjaman.',
      tierBTitle: `B. Pinjaman ${bMin} – ${bMax} (Tier B) [${cleanCurr}]`,
      tierB1: 'Denda dihitung sebesar 2,71% dari pokok pinjaman untuk setiap periode 28 hari keterlambatan.',
      tierB2: 'Perhitungan mengacu pada 32,5% dibagi maksimal 12 periode.',
      tierB3: 'Akumulasi denda maksimal adalah 32,5% dari pokok pinjaman.'
    },
    jp: {
      tierATitle: `A. 元本 ${aMin} 〜 ${aMax} 相当（区分A・${cleanCurr}）`,
      tierA1: '延滞1日目〜28日目（猶予期間後）：貸付元本の5%を固定延滞金とする。',
      tierA2: '延滞29日目以降：28日経過するごとに貸付元本の2.5%を加算する。',
      tierA3: '延滞損害金の累積上限は貸付元本の32.5%とする。',
      tierBTitle: `B. 元本 ${bMin} 〜 ${bMax} 相当（区分B・${cleanCurr}）`,
      tierB1: '延滞28日ごとに貸付元本の2.71%を延滞損害金として算出する。',
      tierB2: '上記は年上限32.5%を12期間で按分した基準に基づく。',
      tierB3: '延滞損害金の累積上限は貸付元本の32.5%とする。'
    },
    en: {
      tierATitle: `A. Tier A Loans (${aMin} – ${aMax} • ${cleanCurr})`,
      tierA1: 'Days 1 to 28 overdue (after grace period): flat penalty of 5% of initial principal.',
      tierA2: 'From Day 29 onward: additional 2.5% penalty for every subsequent 28-day period.',
      tierA3: 'Maximum cumulative penalty is capped at 32.5% of the initial principal.',
      tierBTitle: `B. Tier B Loans (${bMin} – ${bMax} • ${cleanCurr})`,
      tierB1: 'Penalty of 2.71% of initial principal for every 28-day overdue period.',
      tierB2: 'Calculated as 32.5% divided across a maximum of 12 periods.',
      tierB3: 'Maximum cumulative penalty is capped at 32.5% of the initial principal.'
    },
    ar: {
      tierATitle: `أ. القروض من ${aMin} إلى ${aMax} (الفئة أ • ${cleanCurr})`,
      tierA1: 'التأخير من اليوم 1 إلى 28 (بعد فترة السماح): غرامة ثابتة 5% من أصل القرض.',
      tierA2: 'ابتداءً من اليوم 29: غرامة إضافية 2.5% عن كل فترة 28 يوماً تالية.',
      tierA3: 'الحد الأقصى لتراكم الغرامة هو 32.5% من أصل القرض.',
      tierBTitle: `ب. القروض من ${bMin} إلى ${bMax} (الفئة ب • ${cleanCurr})`,
      tierB1: 'تُحسب الغرامة بنسبة 2.71% من أصل القرض عن كل فترة تأخير مدتها 28 يوماً.',
      tierB2: 'يستند الحساب إلى 32.5% مقسومة على 12 فترة كحد أقصى.',
      tierB3: 'الحد الأقصى لتراكم الغرامة هو 32.5% من أصل القرض.'
    },
    cn: {
      tierATitle: `A. ${aMin} – ${aMax} 档（A档 • ${cleanCurr}）`,
      tierA1: '宽限期后逾期第 1 至 28 天：固定收取初始本金 5% 的滞纳金。',
      tierA2: '自逾期第 29 天起：每满 28 天追加收取初始本金 2.5% 的滞纳金。',
      tierA3: '累计滞纳金最高不超过初始借款本金的 32.5%。',
      tierBTitle: `B. ${bMin} – ${bMax} 档（B档 • ${cleanCurr}）`,
      tierB1: '每逾期 28 天按初始借款本金的 2.71% 计算滞纳金。',
      tierB2: '按年上限 32.5% 均分为 12 个周期计算。',
      tierB3: '累计滞纳金最高不超过初始借款本金的 32.5%。'
    }
  };

  return dynamicMap[language] || dynamicMap.id;
};