// src/components/MultiTotalBalance.jsx
import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Landmark,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Power,
  Check,
  SlidersHorizontal,
} from 'lucide-react';
import { getCurrencySymbolDynamic } from '../lib/currencyService';

const STORAGE_KEY_ENABLED = 'wgen_multi_total_enabled';
const STORAGE_KEY_EXPANDED = 'wgen_multi_total_expanded';
const STORAGE_KEY_CURRENCIES = 'wgen_multi_total_currencies';
const STORAGE_KEY_BANKS = 'wgen_multi_total_banks';
const STORAGE_KEY_HIDE_BALANCE = 'wgen_hide_account_balance';
const STORAGE_KEY_MAIN_CURRENCY = 'wgen_main_currency';

const LABELS = {
  id: {
    title: 'Total Saldo Akun',
    on: 'Aktif',
    off: 'Nonaktif',
    disabledMsg: 'Total saldo nonaktif.',
    empty: 'Belum ada bank aktif.',
    filter: 'Filter',
    currencies: 'Mata Uang (maks 3)',
    banks: 'Bank Aktif',
    allBanks: 'Semua',
    accounts: 'akun',
    show: 'Tampilkan Saldo',
    hide: 'Sembunyikan Saldo',
    mainBadge: 'Utama',
  },
  jp: {
    title: '口座合計残高',
    on: 'オン',
    off: 'オフ',
    disabledMsg: '合計残高はオフです。',
    empty: '有効な口座がありません。',
    filter: 'フィルター',
    currencies: '通貨 (最大3)',
    banks: '有効口座',
    allBanks: 'すべて',
    accounts: '口座',
    show: '残高を表示',
    hide: '残高を非表示',
    mainBadge: '主要',
  },
  en: {
    title: 'Total Account Balance',
    on: 'On',
    off: 'Off',
    disabledMsg: 'Total balance is turned off.',
    empty: 'No active accounts.',
    filter: 'Filter',
    currencies: 'Currencies (max 3)',
    banks: 'Active Banks',
    allBanks: 'All',
    accounts: 'acc',
    show: 'Show Balance',
    hide: 'Hide Balance',
    mainBadge: 'Main',
  },
  ar: {
    title: 'إجمالي رصيد الحسابات',
    on: 'مفعل',
    off: 'متوقف',
    disabledMsg: 'إجمالي الرصيد متوقف.',
    empty: 'لا توجد حسابات نشطة.',
    filter: 'تصفية',
    currencies: 'العملات (حد أقصى 3)',
    banks: 'الحسابات النشطة',
    allBanks: 'الكل',
    accounts: 'حساب',
    show: 'إظهار الرصيد',
    hide: 'إخفاء الرصيد',
    mainBadge: 'رئيسي',
  },
  cn: {
    title: '账户总余额',
    on: '开启',
    off: '关闭',
    disabledMsg: '总余额已关闭。',
    empty: '暂无活跃账户。',
    filter: '筛选',
    currencies: '货币 (最多3种)',
    banks: '活跃银行',
    allBanks: '全部',
    accounts: '账户',
    show: '显示余额',
    hide: '隐藏余额',
    mainBadge: '主要',
  },
};

const formatNum = (val, maxDecimals = 0) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
};

const getAmountSizeClass = (text, variant = 'hero') => {
  const len = String(text || '').length;
  if (variant === 'sub') {
    if (len > 20) return 'text-[8px]';
    if (len > 16) return 'text-[9px]';
    if (len > 13) return 'text-[10px]';
    return 'text-xs';
  }
  // hero (Total Saldo utama)
  if (len > 22) return 'text-[11px] sm:text-xs';
  if (len > 18) return 'text-xs sm:text-sm';
  if (len > 14) return 'text-sm sm:text-base';
  return 'text-base sm:text-lg';
};
const getTitleSizeClass = (title, expanded) => {
  const len = String(title || '').length;
  if (!expanded) return 'text-[10px]';
  if (len > 20) return 'text-[8.5px] sm:text-[10px]';
  if (len > 14) return 'text-[9px] sm:text-[10px]';
  return 'text-[10px]';
};
export default function MultiTotalBalance({
  accounts = [],
  transactions = [],
  mainCurrency = null,
  lang = 'id',
  isDark = false,
  theme,
}) {
  const t = LABELS[lang] || LABELS.id;
  const isRTL = lang === 'ar';

  // Ikuti mainCurrency dari Settings.jsx (via prop atau localStorage)
  const settingsMainCurrency = useMemo(() => {
    if (mainCurrency) return String(mainCurrency).toUpperCase();
    try {
      return (localStorage.getItem(STORAGE_KEY_MAIN_CURRENCY) || 'IDR').toUpperCase();
    } catch {
      return 'IDR';
    }
  }, [mainCurrency]);

  const [enabled, setEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ENABLED);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [expanded, setExpanded] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_EXPANDED);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [showFilter, setShowFilter] = useState(false);

  const [hideBalance, setHideBalance] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_HIDE_BALANCE) === 'true';
    } catch {
      return false;
    }
  });

  const [selectedCurrencies, setSelectedCurrencies] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CURRENCIES);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [selectedBankIds, setSelectedBankIds] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_BANKS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  
  const [activeSlide, setActiveSlide] = useState(0);


  const activeAccounts = useMemo(
    () => accounts.filter((a) => a && a.active !== false),
    [accounts]
  );

  // Daftar mata uang unik dari akun yang aktif, dengan mainCurrency di urutan pertama
  const availableCurrencies = useMemo(() => {
    const set = new Set();
    activeAccounts.forEach((acc) => {
      set.add((acc.currency || settingsMainCurrency).toUpperCase());
    });
    const list = Array.from(set);
    list.sort((a, b) => {
      if (a === settingsMainCurrency) return -1;
      if (b === settingsMainCurrency) return 1;
      return a.localeCompare(b);
    });
    return list;
  }, [activeAccounts, settingsMainCurrency]);

  // Sinkronisasi otomatis: utamakan mainCurrency dari Settings.jsx (maks 3)
  useEffect(() => {
    if (availableCurrencies.length === 0) return;
    setSelectedCurrencies((prev) => {
      const valid = prev.filter((c) => availableCurrencies.includes(c));
      if (valid.length === 0) {
        return availableCurrencies.slice(0, 3);
      }
      if (
        availableCurrencies.includes(settingsMainCurrency) &&
        !valid.includes(settingsMainCurrency)
      ) {
        return [settingsMainCurrency, ...valid].slice(0, 3);
      }
      // Pastikan mainCurrency selalu di posisi pertama
      const ordered = [...valid].sort((a, b) => {
        if (a === settingsMainCurrency) return -1;
        if (b === settingsMainCurrency) return 1;
        return 0;
      });
      return ordered.slice(0, 3);
    });
  }, [availableCurrencies, settingsMainCurrency]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ENABLED, String(enabled));
    } catch {}
  }, [enabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_EXPANDED, String(expanded));
    } catch {}
  }, [expanded]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_HIDE_BALANCE, String(hideBalance));
    } catch {}
  }, [hideBalance]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CURRENCIES, JSON.stringify(selectedCurrencies));
    } catch {}
  }, [selectedCurrencies]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_BANKS, JSON.stringify(selectedBankIds));
    } catch {}
  }, [selectedBankIds]);

  const toggleCurrency = (curr) => {
    setSelectedCurrencies((prev) => {
      if (prev.includes(curr)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== curr);
      }
      if (prev.length >= 3) return prev;
      return [...prev, curr];
    });
  };

  const toggleBank = (accId) => {
    setSelectedBankIds((prev) => {
      if (prev.includes(accId)) return prev.filter((id) => id !== accId);
      return [...prev, accId];
    });
  };

  const maskMoney = (text) => (hideBalance ? '••••••' : text);

  // Hitung maksimal 3 kartu Total Saldo sesuai mata uang & bank aktif yang dipilih
  const summaryCards = useMemo(() => {
    const chosenBanks =
      selectedBankIds.length === 0
        ? activeAccounts
        : activeAccounts.filter((a) => selectedBankIds.includes(a.id));

    return selectedCurrencies.slice(0, 3).map((curr) => {
      const banksInCurr = chosenBanks.filter(
        (a) => (a.currency || settingsMainCurrency).toUpperCase() === curr
      );
      const totalBalance = banksInCurr.reduce(
        (sum, acc) => sum + (Number(acc.balance) || 0),
        0
      );

      const bankNamesLower = banksInCurr
        .map((a) => String(a.name || '').trim().toLowerCase())
        .filter(Boolean);

      let totalIncome = 0;
      let totalExpense = 0;

      if (Array.isArray(transactions) && bankNamesLower.length > 0) {
        transactions.forEach((tx) => {
          if (!tx) return;
          const pm = String(tx.payment_method || tx.paymentMethod || '')
            .trim()
            .toLowerCase();
          if (!pm || pm === 'cash') return;

          const matched = bankNamesLower.some(
            (bn) =>
              pm === bn ||
              pm === `cash - wd: ${bn}` ||
              pm.includes(bn) ||
              bn.includes(pm)
          );
          if (!matched) return;

          const txCurr = String(tx.currency || curr).toUpperCase();
          if (txCurr !== curr) return;

          const rawAmt = Math.abs(parseFloat(tx.amount || tx.nominal || tx.total) || 0);
          if (!rawAmt) return;

          const typeStr = String(tx.type || '').toLowerCase().trim();
          if (typeStr === 'income' || typeStr === 'pemasukan') {
            totalIncome += rawAmt;
          } else {
            totalExpense += rawAmt;
          }
        });
      }

      const decimals = ['IDR', 'JPY', 'KRW'].includes(curr) ? 0 : 2;
      const symbol = getCurrencySymbolDynamic(curr);

      return {
        currency: curr,
        isMain: curr === settingsMainCurrency,
        symbol,
        decimals,
        totalBalance,
        totalIncome,
        totalExpense,
        count: banksInCurr.length,
        names: banksInCurr.map((a) => a.name).filter(Boolean),
      };
    });
  }, [activeAccounts, selectedBankIds, selectedCurrencies, transactions, settingsMainCurrency]);

  const safeSlide = Math.min(activeSlide, Math.max(0, summaryCards.length - 1));
  const currentCard = summaryCards[safeSlide] || null;

  const prevSlide = () => {
    setActiveSlide((prev) => (prev <= 0 ? summaryCards.length - 1 : prev - 1));
  };

  const nextSlide = () => {
    setActiveSlide((prev) => (prev >= summaryCards.length - 1 ? 0 : prev + 1));
  };

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className={`border rounded-2xl p-3 transition-colors flex flex-col gap-2 ${
        isDark
          ? 'bg-slate-900 border-emerald-900/60'
          : 'bg-white border-emerald-200 shadow-sm'
      }`}
    >
      {/* Header: Judul + Tombol Filter + Hide + ON/OFF + Minimize */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setExpanded((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setExpanded((v) => !v);
            }
          }}
          className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer"
        >
          <div className={`p-1.5 rounded-lg shrink-0 ${isDark ? 'bg-emerald-950/60' : 'bg-emerald-50'}`}>
            <Landmark className={`w-3.5 h-3.5 ${theme?.icon || 'text-emerald-500'}`} />
          </div>
          <span
            className={`${getTitleSizeClass(t.title, expanded)} font-semibold uppercase tracking-tight leading-tight ${
              isDark ? 'text-slate-300' : 'text-gray-600'
            }`}
          >
            {t.title}
          </span>
          {expanded && (
            <span
              className={`text-[9.5px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 ${
                isDark ? 'bg-slate-800 text-slate-300' : 'bg-gray-100 text-gray-600'
              }`}
            >
              {enabled ? `${summaryCards.length}/3` : t.off}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {enabled && expanded && (
            <>
              <button
                type="button"
                onClick={() => setShowFilter((v) => !v)}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  showFilter
                    ? isDark
                      ? 'bg-emerald-950 text-emerald-400'
                      : 'bg-emerald-100 text-emerald-700'
                    : isDark
                      ? 'bg-slate-800 text-slate-300 hover:text-white'
                      : 'bg-gray-100 text-gray-500 hover:text-gray-900'
                }`}
                title={t.filter}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setHideBalance((v) => !v)}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  isDark
                    ? 'bg-slate-800 text-slate-300 hover:text-white'
                    : 'bg-gray-100 text-gray-500 hover:text-gray-900'
                }`}
                title={hideBalance ? t.show : t.hide}
              >
                {hideBalance ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </>
          )}

          {/* Switch ON / OFF hanya tampil saat expanded */}
          {expanded && (
            <button
              type="button"
              onClick={() => setEnabled((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold border transition cursor-pointer ${
                enabled
                  ? isDark
                    ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : isDark
                    ? 'bg-slate-800 border-slate-700 text-slate-400'
                    : 'bg-gray-100 border-gray-200 text-gray-500'
              }`}
            >
              <Power className="w-3 h-3" />
              {enabled ? t.on : t.off}
            </button>
          )}

          {/* Minimize / Expand */}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={`p-1 rounded-lg cursor-pointer ${isDark ? 'text-slate-400 hover:text-white' : 'text-gray-500 hover:text-gray-900'}`}
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>
      {/* Isi Kartu saat expanded */}
      {expanded && (
        <>
          {!enabled ? (
            <p className={`text-xs text-center py-2 ${isDark ? 'text-slate-500' : 'text-gray-400'}`}>
              {t.disabledMsg}
            </p>
          ) : activeAccounts.length === 0 ? (
            <p className={`text-xs text-center py-2 ${isDark ? 'text-slate-500' : 'text-gray-400'}`}>
              {t.empty}
            </p>
          ) : (
            <div className="space-y-2">
              {/* Daftar Kartu Total Saldo (1 kartu aktif penuh, pindah pakai tombol < >) */}
              {currentCard && (() => {
                const heroText = maskMoney(
                  `${currentCard.symbol} ${formatNum(currentCard.totalBalance, currentCard.decimals)}`
                );
                const incText = maskMoney(
                  `+${currentCard.symbol} ${formatNum(currentCard.totalIncome, currentCard.decimals)}`
                );
                const expText = maskMoney(
                  `-${currentCard.symbol} ${formatNum(currentCard.totalExpense, currentCard.decimals)}`
                );

                return (
                  <div
                    className={`border rounded-xl p-2.5 flex flex-col gap-2 ${
                      isDark
                        ? 'bg-slate-950/60 border-slate-800'
                        : 'bg-gray-50/70 border-emerald-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1">
                          <span className={`text-[10px] font-bold uppercase tracking-wide ${theme?.icon || 'text-emerald-500'}`}>
                            {currentCard.currency}
                          </span>
                          {currentCard.isMain && (
                            <span
                              className={`text-[8.5px] px-1 py-0.2 rounded font-bold ${
                                isDark
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {t.mainBadge}
                            </span>
                          )}
                        </div>
                        <span className={`text-[9.5px] truncate ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                          {currentCard.count} {t.accounts}
                        </span>
                      </div>
                      <div
                        className={`${getAmountSizeClass(heroText, 'hero')} font-bold font-mono truncate mt-0.5 ${
                          isDark ? 'text-cyan-300' : 'text-cyan-700'
                        }`}
                      >
                        {heroText}
                      </div>
                      {currentCard.names.length > 0 && (
                        <div className={`text-[9.5px] truncate ${isDark ? 'text-slate-500' : 'text-gray-400'}`}>
                          {currentCard.names.join(', ')}
                        </div>
                      )}
                    </div>

                    <div className={`grid grid-cols-2 gap-1.5 pt-1.5 border-t ${isDark ? 'border-slate-800' : 'border-emerald-100'}`}>
                      <div className="flex items-center gap-1 min-w-0">
                        <TrendingUp className="w-3 h-3 text-emerald-500 shrink-0" />
                        <span
                          className={`${getAmountSizeClass(incText, 'sub')} font-bold font-mono truncate ${
                            isDark ? 'text-emerald-400' : 'text-emerald-600'
                          }`}
                        >
                          {incText}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 min-w-0">
                        <TrendingDown className="w-3 h-3 text-rose-500 shrink-0" />
                        <span
                          className={`${getAmountSizeClass(expText, 'sub')} font-bold font-mono truncate ${
                            isDark ? 'text-rose-400' : 'text-rose-600'
                          }`}
                        >
                          {expText}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Navigasi tombol < dots > saat lebih dari 1 mata uang */}
              {summaryCards.length > 1 && (
                <div className="flex items-center justify-center gap-3 pt-0.5">
                  <button
                    type="button"
                    onClick={prevSlide}
                    aria-label="Previous currency"
                    className={`p-1 rounded-lg border transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-emerald-50 hover:border-emerald-200'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    {summaryCards.map((card, idx) => (
                      <button
                        key={`dot-${card.currency}`}
                        type="button"
                        onClick={() => setActiveSlide(idx)}
                        aria-label={card.currency}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          idx === safeSlide
                            ? `w-5 ${isDark ? 'bg-emerald-400' : 'bg-emerald-500'}`
                            : `w-1.5 ${isDark ? 'bg-slate-700 hover:bg-slate-600' : 'bg-emerald-200 hover:bg-emerald-300'}`
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={nextSlide}
                    aria-label="Next currency"
                    className={`p-1 rounded-lg border transition cursor-pointer ${
                      isDark
                        ? 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                        : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-emerald-50 hover:border-emerald-200'
                    }`}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
           {/* Panel Pilih Mata Uang & Bank Aktif */}
              {showFilter && (
                <div
                  className={`border-t pt-2 space-y-2 ${
                    isDark ? 'border-slate-800' : 'border-emerald-100'
                  }`}
                >
                  {availableCurrencies.length > 1 && (
                    <div className="space-y-1">
                      <span className={`text-[10px] font-semibold block ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                        {t.currencies} ({selectedCurrencies.length}/3)
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {availableCurrencies.map((curr) => {
                          const active = selectedCurrencies.includes(curr);
                          const disabled = !active && selectedCurrencies.length >= 3;
                          return (
                            <button
                              key={curr}
                              type="button"
                              disabled={disabled}
                              onClick={() => toggleCurrency(curr)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                active
                                  ? `bg-gradient-to-r ${theme?.btn || 'from-emerald-500 to-teal-500'} border-transparent text-white`
                                  : isDark
                                    ? 'bg-slate-950 border-slate-800 text-slate-400'
                                    : 'bg-white border-gray-200 text-gray-600'
                              }`}
                            >
                              {active && <Check className="w-2.5 h-2.5" />}
                              {curr}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <span className={`text-[10px] font-semibold block ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                      {t.banks}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedBankIds([])}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-medium border transition cursor-pointer ${
                          selectedBankIds.length === 0
                            ? `bg-gradient-to-r ${theme?.btn || 'from-emerald-500 to-teal-500'} border-transparent text-white`
                            : isDark
                              ? 'bg-slate-950 border-slate-800 text-slate-400'
                              : 'bg-white border-gray-200 text-gray-600'
                        }`}
                      >
                        {t.allBanks}
                      </button>
                      {activeAccounts.map((acc) => {
                        const active = selectedBankIds.includes(acc.id);
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => toggleBank(acc.id)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-medium border transition cursor-pointer ${
                              active
                                ? `bg-gradient-to-r ${theme?.btn || 'from-emerald-500 to-teal-500'} border-transparent text-white`
                                : isDark
                                  ? 'bg-slate-950 border-slate-800 text-slate-400'
                                  : 'bg-white border-gray-200 text-gray-600'
                            }`}
                          >
                            {active && <Check className="w-2.5 h-2.5" />}
                            <span>{acc.name}</span>
                            <span className="opacity-70">({(acc.currency || settingsMainCurrency).toUpperCase()})</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

    </div>
  );
}