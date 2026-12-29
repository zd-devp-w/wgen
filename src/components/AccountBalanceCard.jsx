import { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff
} from 'lucide-react';
import { getActiveAccounts } from './AccountInfo';
import { BANK_LOGOS, getBankById } from '../data/bankLogos';
import {
  convertCurrencyDynamic,
  getCurrencySymbolDynamic
} from '../lib/currencyService';

// Komponen kecil untuk menampilkan logo bank dengan fallback ikon Wallet
function BankBadge({ name, bankId, size = 'md' }) {
  const logo = useMemo(() => {
    if (bankId) {
      const byId = getBankById(bankId);
      if (byId?.logo) return byId.logo;
    }
    const target = String(name || '').toLowerCase().trim();
    if (!target) return null;

    const found =
      BANK_LOGOS.find((b) => b.name.toLowerCase() === target) ||
      BANK_LOGOS.find(
        (b) =>
          b.name.toLowerCase().includes(target) ||
          target.includes(b.name.toLowerCase()) ||
          b.code.toLowerCase() === target
      );

    return found?.logo || null;
  }, [name, bankId]);

  const sizeClass =
    size === 'sm' ? 'w-7 h-7 rounded-lg' : 'w-9 h-9 rounded-xl';

  if (logo) {
    return (
      <img
        src={logo}
        alt={name}
        className={`${sizeClass} shrink-0 object-cover`}
        loading="lazy"
      />
    );
  }
  return (
    <div
      className={`${sizeClass} bg-white/15 flex items-center justify-center shrink-0`}
    >
      <Wallet
        className={size === 'sm' ? 'w-4 h-4 text-white' : 'w-5 h-5 text-white'}
      />
    </div>
  );
}

export default function AccountBalanceCard({
  transactions = [],
  totalIncome = 0,
  totalExpense = 0,
  totalBalance = 0,
  mainCurrency = 'IDR',
  liveRates = {},
  currentTheme,
  showBalance = true,
  onToggleShowBalance,
  labels = {
    balance: 'Total Balance',
    income: 'Income',
    expense: 'Expense'
  },
  // 'carousel' untuk Dashboard.jsx | 'grid' untuk Reports.jsx
  variant = 'carousel'
}) {
  const [accountCards, setAccountCards] = useState([]);
  const [activeCardIndex, setActiveCardIndex] = useState(0);

  // Sync daftar akun aktif dari AccountInfo.jsx
  useEffect(() => {
    const syncAccounts = () => {
      try {
        const active = getActiveAccounts();
        if (Array.isArray(active) && active.length > 0) {
          setAccountCards(active);
        } else {
          setAccountCards([]);
          setActiveCardIndex(0);
        }
      } catch {
        setAccountCards([]);
      }
    };

    syncAccounts();
    window.addEventListener('accounts-updated', syncAccounts);
    window.addEventListener('transaction-added', syncAccounts);
    window.addEventListener('sync-completed', syncAccounts);
    return () => {
      window.removeEventListener('accounts-updated', syncAccounts);
      window.removeEventListener('transaction-added', syncAccounts);
      window.removeEventListener('sync-completed', syncAccounts);
    };
  }, []);

  // Hitung Income, Expense, & Balance untuk tiap slide (Total + per Akun)
  const cardSlides = useMemo(() => {
    const allSlide = {
      id: 'all',
      title: labels.balance,
      ownerName: '',
      bankId: null,
      currency: mainCurrency,
      income: totalIncome,
      expense: totalExpense,
      balance: totalBalance,
      isAll: true
    };

    const perAccountSlides = accountCards.map((acc) => {
      let accInc = 0;
      let accExp = 0;

      transactions.forEach((item) => {
        const pm = String(item.payment_method || item.paymentMethod || '').trim().toLowerCase();
        const accName = String(acc.name || '').trim().toLowerCase();
        const isMatch = pm === accName || pm === `cash - wd: ${accName}`;

        if (isMatch) {
          const rawAmt = parseFloat(item.amount || item.nominal || item.total) || 0;
          const converted = convertCurrencyDynamic(
            rawAmt,
            item.currency || mainCurrency,
            acc.currency || mainCurrency,
            liveRates
          );
          const isIncome =
            String(item.type || '').toLowerCase() === 'income' ||
            String(item.type || '').toLowerCase() === 'pemasukan';
          if (isIncome) accInc += converted;
          else accExp += converted;
        }
      });

      return {
        id: acc.id,
        title: acc.name,
        ownerName: acc.ownerName || acc.owner_name || '',
        bankId: acc.logoId || null,
        currency: acc.currency || mainCurrency,
        income: accInc,
        expense: accExp,
        balance: Number(acc.balance || 0),
        isAll: false
      };
    });

    return [allSlide, ...perAccountSlides];
  }, [
    accountCards,
    transactions,
    totalIncome,
    totalExpense,
    totalBalance,
    mainCurrency,
    liveRates,
    labels.balance
  ]);

  // MODE 1: GRID (Cocok buat Reports.jsx)
  if (variant === 'grid') {
    const accountsOnly = cardSlides.filter((s) => !s.isAll);
    if (accountsOnly.length === 0) return null;

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {accountsOnly.map((acc) => {
          const sym = getCurrencySymbolDynamic(acc.currency || mainCurrency);
          return (
            <div
              key={acc.id}
              className="p-3.5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 flex flex-col gap-2 shadow-sm"
            >
              <div className="flex items-center gap-2.5">
                <BankBadge name={acc.title} bankId={acc.bankId} size="sm" />
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="text-xs font-extrabold text-gray-800 dark:text-gray-100 truncate">
                    {acc.title}
                  </span>
                  {acc.ownerName && (
                    <span className="text-[10px] font-semibold text-gray-400 truncate">
                      {showBalance ? acc.ownerName : '••••••'}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="text-rose-500">
                  {showBalance
                    ? `-${sym} ${acc.expense.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                    : '••••••••'}
                </span>
                <span className="text-emerald-500">
                  {showBalance
                    ? `+${sym} ${acc.income.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                    : '••••••••'}
                </span>
              </div>
              <div className="border-t border-gray-100 dark:border-gray-800 pt-1 text-xs font-black text-amber-500">
                {showBalance
                  ? `${sym} ${acc.balance.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                  : '••••••••'}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // MODE 2: CAROUSEL / SWAP (Cocok buat Dashboard.jsx)
  const safeIndex = Math.min(activeCardIndex, cardSlides.length - 1);
  const currentCard = cardSlides[safeIndex] || cardSlides[0];
  const sym = getCurrencySymbolDynamic(currentCard.currency || mainCurrency);

  const handlePrev = (e) => {
    e.stopPropagation();
    setActiveCardIndex((prev) => (prev === 0 ? cardSlides.length - 1 : prev - 1));
  };

  const handleNext = (e) => {
    e.stopPropagation();
    setActiveCardIndex((prev) => (prev === cardSlides.length - 1 ? 0 : prev + 1));
  };

  return (
    <div
      className={`p-5 rounded-3xl bg-gradient-to-br ${currentTheme?.btn || 'from-indigo-600 to-blue-700'} text-white shadow-xl flex flex-col gap-2.5 relative overflow-hidden transition-all duration-300 active:scale-[0.98] group`}
    >
      <div className="absolute inset-0 bg-black/35 dark:bg-black/55 group-hover:bg-black/20 group-active:bg-black/50 transition-colors pointer-events-none" />
      <div className="absolute -right-6 -bottom-6 opacity-20 group-hover:opacity-35 transition-opacity pointer-events-none">
        <Wallet className="w-36 h-36 text-white" />
      </div>

      {/* Tombol Navigasi Slide & Mata */}
      <div className="absolute top-3.5 right-4 z-20 flex items-center gap-1.5">
        {cardSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="p-1.5 rounded-xl bg-black/20 hover:bg-black/40 text-white transition cursor-pointer"
              title="Akun Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="p-1.5 rounded-xl bg-black/20 hover:bg-black/40 text-white transition cursor-pointer"
              title="Akun Berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}
        {onToggleShowBalance && (
          <button
            type="button"
            onClick={onToggleShowBalance}
            className="p-1.5 rounded-xl bg-black/20 hover:bg-black/40 text-amber-300 transition cursor-pointer"
          >
            {showBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2 relative z-10 pr-24">
        {/* 1. EXPENSE */}
        <div className="flex flex-col min-w-0">
          <span className="text-[10px] flex items-center gap-1 font-bold text-rose-400 uppercase tracking-wider">
            <TrendingDown className="w-3 h-3 shrink-0" /> {labels.expense}
          </span>
          <span className="text-sm sm:text-base font-black text-rose-400 truncate">
            {showBalance
              ? `-${sym} ${currentCard.expense.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
              : '••••••••'}
          </span>
        </div>

        {/* 2. INCOME */}
        <div className="flex flex-col min-w-0">
          <span className="text-[10px] flex items-center gap-1 font-bold text-emerald-400 uppercase tracking-wider">
            <TrendingUp className="w-3 h-3 shrink-0" /> {labels.income}
          </span>
          <span className="text-sm sm:text-base font-black text-emerald-400 truncate">
            {showBalance
              ? `+${sym} ${currentCard.income.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
              : '••••••••'}
          </span>
        </div>

        <div className="border-b border-white/20 my-0.5" />

        {/* 3. TOTAL BALANCE / NAMA AKUN + NAMA PEMILIK + LOGO BANK */}
        <div className="flex items-center gap-3 min-w-0">
          {!currentCard.isAll && <BankBadge name={currentCard.title} bankId={currentCard.bankId} size="md" />}
          <div className="flex flex-col min-w-0">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 truncate">
              {currentCard.title}
              {!currentCard.isAll && currentCard.ownerName
                ? ` • ${showBalance ? currentCard.ownerName : '••••••'}`
                : ''}
            </span>
            <h3 className="text-sm sm:text-xl font-black tracking-tight text-amber-300 truncate">
              {showBalance
                ? `${sym} ${currentCard.balance.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
                : '••••••••'}
            </h3>
          </div>
        </div>
      </div>

      {/* Indikator titik */}
      {cardSlides.length > 1 && (
        <div className="relative z-10 flex items-center justify-center gap-1.5 pt-1">
          {cardSlides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveCardIndex(idx);
              }}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === safeIndex ? 'w-5 bg-amber-300' : 'w-1.5 bg-white/40 hover:bg-white/70'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}