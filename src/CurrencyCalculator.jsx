import { useState, useEffect } from 'react';
import { Calculator, RefreshCw, Plus, Trash2, ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { Preferences } from '@capacitor/preferences';
import { getThemeStyles } from './Settings';
import { WgenNumpadInput } from './WgenNumpad';

export default function CurrencyCalculator({ 
  twoToneTheme = 'emerald', 
  language = 'id',
  isDarkMode = false
}) {
  const [activeCurrencies, setActiveCurrencies] = useState(() => {
    try {
      const saved = localStorage.getItem('wgen_calc_list');
      const parsed = saved ? JSON.parse(saved) : null;
      return Array.isArray(parsed) && parsed.length >= 2 ? parsed : ['JPY', 'IDR', 'USD'];
    } catch {
      return ['JPY', 'IDR', 'USD'];
    }
  });

  const [rawInput, setRawInput] = useState(() => {
    const saved = localStorage.getItem('wgen_calc_amount') || '100000';
    return saved.replace(/,/g, '');
  });
  const [activeIndex, setActiveIndex] = useState(0);

  const [isMinimized, setIsMinimized] = useState(() => {
    return localStorage.getItem('wgen_calc_minimized') === 'true';
  });

  const [rawRates, setRawRates] = useState(() => {
    try {
      const cached = localStorage.getItem('wgen_cached_rates');
      return cached ? JSON.parse(cached) : {};
    } catch {
      return {};
    }
  });
  const [isLoadingRates, setIsLoadingRates] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');
  const [activePickerIndex, setActivePickerIndex] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const currentTheme = getThemeStyles(twoToneTheme);
  const isRTL = language === 'ar';

  useEffect(() => {
    localStorage.setItem('wgen_calc_amount', rawInput);
  }, [rawInput]);

  useEffect(() => {
    localStorage.setItem('wgen_calc_list', JSON.stringify(activeCurrencies));
  }, [activeCurrencies]);

  useEffect(() => {
    localStorage.setItem('wgen_calc_minimized', String(isMinimized));
  }, [isMinimized]);

  const currencies = [
    { code: 'XAU', label: 'Emas (Gold / Gram)', symbol: '🥇' },
    { code: 'BTC', label: 'Bitcoin', symbol: '₿' },
    { code: 'ETH', label: 'Ethereum', symbol: 'Ξ' },
    { code: 'USDT', label: 'Tether', symbol: '₮' },
    { code: 'USD', label: 'US Dollar', symbol: '$' },
    { code: 'EUR', label: 'Euro', symbol: '€' },
    { code: 'GBP', label: 'British Pound', symbol: '£' },
    { code: 'JPY', label: 'Japanese Yen', symbol: '¥' },
    { code: 'IDR', label: 'Rupiah', symbol: 'Rp' },
    { code: 'SAR', label: 'Saudi Riyal', symbol: '﷼' },
    { code: 'SGD', label: 'Singapore Dollar', symbol: 'S$' },
    { code: 'MYR', label: 'Malaysian Ringgit', symbol: 'RM' },
    { code: 'KRW', label: 'South Korean Won', symbol: '₩' },
    { code: 'THB', label: 'Thai Baht', symbol: '฿' },
    { code: 'AUD', label: 'Australian Dollar', symbol: 'A$' },
    { code: 'CNY', label: 'Chinese Yuan', symbol: '¥' },
    { code: 'AED', label: 'UAE Dirham', symbol: 'DH' },
    { code: 'CAD', label: 'Canadian Dollar', symbol: 'CA$' },
    { code: 'HKD', label: 'Hong Kong Dollar', symbol: 'HK$' },
    { code: 'NZD', label: 'New Zealand Dollar', symbol: 'NZ$' },
    { code: 'INR', label: 'Indian Rupee', symbol: '₹' },
    { code: 'VND', label: 'Vietnamese Dong', symbol: '₫' },
    { code: 'PHP', label: 'Philippine Peso', symbol: '₱' },
    { code: 'TWD', label: 'New Taiwan Dollar', symbol: 'NT$' },
    { code: 'CHF', label: 'Swiss Franc', symbol: 'CHF' },
    { code: 'QAR', label: 'Qatari Riyal', symbol: 'QR' },
  ];

  const getCurrencySymbol = (code) => {
    const found = currencies.find(c => c.code === code);
    return found ? found.symbol : code;
  };

  const i18n = {
    id: { title: 'Kalkulator Kurs & Emas', updated: 'Diperbarui:', placeholder: '0', result: 'Hasil Konversi', addRow: 'Tambah Mata Uang', maxAlert: 'Maksimal 10 mata uang!', updateBtn: 'Update Kurs', selectCurr: 'Pilih Mata Uang / Emas', search: 'Cari mata uang...' },
    jp: { title: '為替・金計算機', updated: '更新日時:', placeholder: '0', result: '換算結果', addRow: '通貨を追加', maxAlert: '最大10個の通貨まで追加できます！', updateBtn: 'レート更新', selectCurr: '通貨・金を選択', search: '通貨を検索...' },
    en: { title: 'Rate & Gold Calculator', updated: 'Updated:', placeholder: '0', result: 'Converted Amount', addRow: 'Add Currency', maxAlert: 'Maximum 10 currencies allowed!', updateBtn: 'Update Rates', selectCurr: 'Select Currency / Gold', search: 'Search currency...' },
    ar: { title: 'حاسبة أسعار الصرف والذهب', updated: 'تم التحديث:', placeholder: '0', result: 'نتيجة التحويل', addRow: 'إضافة عملة', maxAlert: 'الحد الأقصى 10 عملات فقط!', updateBtn: 'تحديث الأسعار', selectCurr: 'اختر العملة أو الذهب', search: 'بحث عن عملة...' },
    cn: { title: '汇率与黄金计算器', updated: '更新时间:', placeholder: '0', result: '转换结果', addRow: '添加货币', maxAlert: '最多可添加 10 种货币！', updateBtn: '更新汇率', selectCurr: '选择货币或黄金', search: '搜索货币...' }
  };

  const t = i18n[language] || i18n.id;

  const loadLiveRates = async () => {
    setIsLoadingRates(true);
    try {
      const resRates = await fetch('https://open.er-api.com/v6/latest/USD');
      const dataRates = await resRates.json();
      let rates = dataRates?.rates || {};

      try {
        const [resBtc, resEth] = await Promise.all([
          fetch('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT').then(r => r.json()),
          fetch('https://api.binance.com/api/v3/ticker/price?symbol=ETHUSDT').then(r => r.json())
        ]);
        if (resBtc?.price) rates['BTC'] = 1 / parseFloat(resBtc.price);
        if (resEth?.price) rates['ETH'] = 1 / parseFloat(resEth.price);
        rates['USDT'] = 1;
      } catch (cErr) {
        console.warn('Crypto fetch fallback:', cErr);
      }

      if (rates && Object.keys(rates).length > 0) {
        setRawRates(rates);
        setLastUpdated(new Date().toLocaleTimeString());
        const serializedRates = JSON.stringify(rates);
        localStorage.setItem('wgen_cached_rates', serializedRates);

        // Simpan juga ke Capacitor Preferences agar bisa dibaca Android Widget
        try {
          await Preferences.set({
            key: 'wgen_cached_rates',
            value: serializedRates,
          });
        } catch (prefErr) {
          console.warn('Preferences sync skipped:', prefErr);
        }
      }
    } catch (error) {
      console.error('Gagal memperbarui kurs live:', error);
    } finally {
      setIsLoadingRates(false);
    }
  };

  useEffect(() => {
    loadLiveRates();
  }, []);

  const evaluateExpression = (expr) => {
    if (!expr) return 0;
    try {
      const sanitized = expr.replace(/[^0-9.+\-*/]/g, '').replace(/[+\-*/.]+$/, '');
      if (!sanitized) return 0;
      // eslint-disable-next-line no-new-func
      const result = new Function(`return (${sanitized})`)();
      return isFinite(result) && !isNaN(result) ? result : 0;
    } catch {
      return parseFloat(expr) || 0;
    }
  };

  const formatDisplayExpression = (expr) => {
    if (!expr) return '';
    return expr.replace(/\d+(\.\d*)?/g, (match) => {
      const [intPart, decPart] = match.split('.');
      const formattedInt = Number(intPart).toLocaleString('en-US');
      return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
    });
  };

  const calculateConversion = (fromCurr, toCurr) => {
    const amt = evaluateExpression(rawInput);
    if (amt === 0) return '0';
    if (fromCurr === toCurr) return amt.toLocaleString('en-US', { maximumFractionDigits: 4 });

    const cryptoCodes = ['BTC', 'ETH', 'USDT'];

    let goldPriceUSD = 0;
    if (rawRates['XAU'] && rawRates['XAU'] > 0) {
      const rawXau = rawRates['XAU'];
      goldPriceUSD = rawXau < 1 ? (1 / rawXau) / 31.1034768 : rawXau / 31.1034768;
    } else if (rawRates['GOLD'] && rawRates['GOLD'] > 0) {
      goldPriceUSD = rawRates['GOLD'];
    } else {
      goldPriceUSD = 130.72;
    }

    if (fromCurr === 'XAU') {
      if (cryptoCodes.includes(toCurr)) {
        const cryptoRate = rawRates[toCurr];
        if (!cryptoRate) return '0';
        const totalUSD = amt * goldPriceUSD;
        return (totalUSD * cryptoRate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
      }
      if (toCurr === 'USD') {
        return (amt * goldPriceUSD).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
      }
      const targetRate = rawRates[toCurr] || 1;
      const totalValue = amt * goldPriceUSD * targetRate;
      return Math.round(totalValue).toLocaleString('en-US');
    }

    if (toCurr === 'XAU') {
      let amtInUSD = 0;
      if (cryptoCodes.includes(fromCurr)) {
        if (!rawRates[fromCurr]) return '0';
        amtInUSD = amt / rawRates[fromCurr];
      } else if (fromCurr === 'USD') {
        amtInUSD = amt;
      } else {
        const fromRate = rawRates[fromCurr] || 1;
        amtInUSD = amt / fromRate;
      }

      const grams = amtInUSD / goldPriceUSD;
      return grams.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
    }

    const getRateInUSD = (code) => (code === 'USD' ? 1 : rawRates[code] || null);
    const fromRate = getRateInUSD(fromCurr);
    const toRate = getRateInUSD(toCurr);

    if (!fromRate || !toRate) return '0';

    const amountInUSD = amt / fromRate;
    const finalAmount = amountInUSD * toRate;

    if (finalAmount === 0) return '0';

    if (cryptoCodes.includes(toCurr)) {
      return finalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
    }

    if (finalAmount < 1) {
      return finalAmount.toLocaleString('en-US', { maximumSignificantDigits: 4 });
    }

    return finalAmount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  const handleAddCurrency = () => {
    if (activeCurrencies.length >= 10) {
      alert(t.maxAlert);
      return;
    }
    const available = currencies.find(c => !activeCurrencies.includes(c.code));
    const nextCode = available ? available.code : 'USD';
    setActiveCurrencies([...activeCurrencies, nextCode]);
  };

  const handleRemoveCurrency = (index) => {
    if (activeCurrencies.length <= 2) return;
    const updated = activeCurrencies.filter((_, i) => i !== index);
    setActiveCurrencies(updated);
    if (activeIndex === index) setActiveIndex(0);
    else if (activeIndex > index) setActiveIndex(activeIndex - 1);
  };

  const handleSelectCurrency = (code) => {
    if (typeof activePickerIndex === 'number') {
      const updated = [...activeCurrencies];
      updated[activePickerIndex] = code;
      setActiveCurrencies(updated);
    }
    setActivePickerIndex(null);
    setSearchQuery('');
  };

  const filteredCurrencies = currencies.filter(c => 
    c.code.toLowerCase().includes(searchQuery.toLowerCase()) || 
    c.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const cardStyles = "bg-gray-200/85 dark:bg-gray-950 border border-gray-300 dark:border-gray-900 p-4 sm:p-5 rounded-3xl shadow-sm flex flex-col gap-3.5 max-w-md mx-auto w-full transition-all duration-300 box-border relative overflow-hidden";
  const controlStyles = "bg-gray-100/70 dark:bg-gray-900/70 p-2.5 sm:p-3 rounded-xl border border-gray-300 dark:border-gray-800 text-xs sm:text-sm font-semibold flex items-center justify-between cursor-pointer hover:bg-gray-200/50 dark:hover:bg-gray-800/50 transition";

  const visibleCurrencies = isMinimized ? activeCurrencies.slice(0, 3) : activeCurrencies;
  const activeSourceCurr = activeCurrencies[activeIndex] || activeCurrencies[0];

  return (
    <div className={`${cardStyles} ${isDarkMode ? 'dark' : ''}`} dir={isRTL ? 'rtl' : 'ltr'}>
      {/* HEADER */}
      <div className="flex justify-between items-center">
        <div className={`flex items-center gap-2 text-sm font-bold ${currentTheme.icon}`}>
          <Calculator className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          <span className={`bg-gradient-to-r ${currentTheme.gradText} bg-clip-text text-transparent text-sm sm:text-base truncate`}>
            {t.title}
          </span>
        </div>
        
        <div className="flex items-center gap-1.5 shrink-0">
          <button 
            onClick={loadLiveRates} 
            disabled={isLoadingRates}
            className="p-2 rounded-xl bg-gray-300/60 dark:bg-gray-800 hover:opacity-80 transition"
            title={t.updateBtn}
          >
            <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isLoadingRates ? 'animate-spin' : ''}`} />
          </button>
          
          {activeCurrencies.length > 3 && (
            <button 
              onClick={() => setIsMinimized(!isMinimized)}
              className="p-2 rounded-xl bg-gray-300/60 dark:bg-gray-800 hover:opacity-80 transition text-gray-700 dark:text-gray-300"
            >
              {isMinimized ? <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <ChevronUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* DAFTAR MATA UANG */}
      <div className="flex flex-col gap-2 animate-fadeIn">
        {lastUpdated && (
          <span className="text-[10px] opacity-60 text-right -mt-1 dir-ltr">
            {t.updated} {lastUpdated}
          </span>
        )}

        {visibleCurrencies.map((currCode, idx) => {
          const isCurrentlyEditing = activeIndex === idx;
          const calculatedVal = calculateConversion(activeSourceCurr, currCode);
          const displayValue = isCurrentlyEditing 
            ? formatDisplayExpression(rawInput) 
            : calculatedVal;

          return (
            <div key={idx} className="flex gap-2 items-stretch w-full">
              {/* KOTAK NOMINAL MENGGUNAKAN WgenNumpadInput */}
              <div 
                className={`flex-1 p-2.5 sm:p-3 rounded-xl border flex flex-col justify-center min-w-0 overflow-hidden transition-all ${
                  isCurrentlyEditing 
                    ? 'bg-white/80 dark:bg-gray-900 border-gray-400 dark:border-gray-700' 
                    : currentTheme.activeRing
                }`}
              >
                {!isCurrentlyEditing && (
                  <span className="text-[9px] sm:text-[10px] opacity-70 uppercase tracking-wider mb-0.5">
                    {t.result} #{idx}
                  </span>
                )}

                <WgenNumpadInput
                  label={`${currCode} (${t.title})`}
                  value={isCurrentlyEditing ? rawInput : calculatedVal.replace(/,/g, '')}
                  displayValue={displayValue}
                  placeholder={t.placeholder}
                  prefix={currCode !== 'XAU' ? getCurrencySymbol(currCode) : null}
                  suffix={currCode === 'XAU' ? 'Gram' : null}
                  onFocusCustom={() => {
                    if (activeIndex !== idx) {
                      setActiveIndex(idx);
                      const cleanVal = calculatedVal.replace(/,/g, '');
                      setRawInput(parseFloat(cleanVal) === 0 ? '' : cleanVal);
                    }
                  }}
                  onChange={(newVal) => setRawInput(newVal)}
                  className="w-full"
                  textClassName={`text-xs sm:text-sm font-extrabold ${
                    isCurrentlyEditing
                      ? 'text-gray-900 dark:text-white'
                      : `bg-gradient-to-r ${currentTheme.gradText} bg-clip-text text-transparent`
                  }`}
                />
              </div>
              
              {/* PEMILIH MATA UANG */}
              <div 
                onClick={() => setActivePickerIndex(idx)}
                className={`${controlStyles} w-[95px] sm:w-[110px] shrink-0`}
              >
                <span className="truncate">{currCode}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0 ml-1" />
              </div>

              {/* TOMBOL HAPUS */}
              {activeCurrencies.length > 2 && idx > 0 && (
                <button 
                  onClick={() => handleRemoveCurrency(idx)}
                  className="p-2.5 sm:p-3 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-xl transition flex items-center justify-center border border-red-500/20 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          );
        })}

        {/* Tombol Add Currency */}
        {!isMinimized && activeCurrencies.length < 10 && (
          <button 
            onClick={handleAddCurrency}
            className="flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl text-xs font-bold bg-gray-300/50 dark:bg-gray-900/50 hover:bg-gray-300 dark:hover:bg-gray-800 transition border border-gray-300 dark:border-gray-800"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.addRow} ({activeCurrencies.length}/10)</span>
          </button>
        )}
      </div>

      {/* MODAL PICKER */}
      {activePickerIndex !== null && (
        <div className="absolute inset-0 z-50 bg-white/90 dark:bg-gray-900/90 backdrop-blur-md rounded-3xl p-4 flex flex-col gap-3 animate-fadeIn border border-gray-200 dark:border-gray-800 shadow-2xl">
          <div className="flex justify-between items-center border-b border-gray-200 dark:border-gray-800 pb-2.5">
            <h3 className={`text-xs sm:text-sm font-bold bg-gradient-to-r ${currentTheme.gradText} bg-clip-text text-transparent`}>
              {t.selectCurr}
            </h3>
            <button 
              onClick={() => { setActivePickerIndex(null); setSearchQuery(''); }}
              className="p-1 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative flex items-center">
            <Search className="w-4 h-4 absolute left-3 text-gray-400" />
            <input 
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.search}
              className="w-full bg-gray-100 dark:bg-gray-950 border border-gray-300 dark:border-gray-800 rounded-xl py-2 pl-9 pr-3 text-xs text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none"
              autoFocus
            />
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col gap-1.5 pr-1 max-h-[220px]">
            {filteredCurrencies.map((c) => (
              <button
                key={c.code}
                onClick={() => handleSelectCurrency(c.code)}
                className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900/90 hover:bg-gray-200 dark:hover:bg-gray-800 border border-gray-200 dark:border-gray-800 transition text-left group"
              >
                <div className="flex items-center gap-2.5">
                  <span className={`w-7 h-7 rounded-lg bg-gray-200 dark:bg-gray-800 flex items-center justify-center text-xs font-black ${currentTheme.icon} transition`}>
                    {c.symbol}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-xs font-bold text-gray-900 dark:text-white">{c.code}</span>
                    <span className="text-[10px] text-gray-500 dark:text-gray-400">{c.label}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}