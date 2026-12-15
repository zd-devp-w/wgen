import { createContext, useContext, useState, useCallback, useId, useRef } from 'react';
import { Delete, ChevronDown } from 'lucide-react';
import { getThemeStyles } from './Settings';

const WgenNumpadContext = createContext(null);

// 1. PROVIDER + GLOBAL NUMPAD UI (Cukup pasang 1x di App.jsx)
export function WgenNumpadProvider({ children, twoToneTheme = 'emerald', isDarkMode = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [rawValue, setRawValue] = useState('');
  const [label, setLabel] = useState('');
  const [onValueChange, setOnValueChange] = useState(null);

  const openNumpad = useCallback(({ id, initialValue = '', fieldLabel = '', onChange }) => {
    setActiveId(id);
    setRawValue(String(initialValue).replace(/,/g, ''));
    setLabel(fieldLabel);
    setOnValueChange(() => onChange);
    setIsOpen(true);
  }, []);

  const closeNumpad = useCallback(() => {
    setIsOpen(false);
    setActiveId(null);
    setOnValueChange(null);
  }, []);

  const updateValue = useCallback((newVal) => {
    setRawValue(newVal);
    if (onValueChange) {
      onValueChange(newVal);
    }
  }, [onValueChange]);

  const currentTheme = getThemeStyles(twoToneTheme);

  const evaluateMath = (expr) => {
    try {
      const sanitized = expr.replace(/[^0-9.+\-*/]/g, '').replace(/[+\-*/.]+$/, '');
      if (!sanitized) return '0';
      // eslint-disable-next-line no-new-func
      const res = new Function(`return (${sanitized})`)();
      const rounded = Math.round(res * 1000000) / 1000000;
      return isFinite(rounded) && !isNaN(rounded) ? String(rounded) : '0';
    } catch {
      return expr;
    }
  };

  const handlePress = (key) => {
    const operators = ['+', '-', '*', '/'];

    if (key === 'C') return updateValue('');
    if (key === 'BACK') return updateValue(rawValue.slice(0, -1));
    if (key === '=') {
      const evaluated = evaluateMath(rawValue);
      return updateValue(evaluated === '0' ? '' : evaluated);
    }

    const lastChar = rawValue.slice(-1);

    if (operators.includes(key)) {
      if (!rawValue) return;
      if (operators.includes(lastChar)) return updateValue(rawValue.slice(0, -1) + key);
      return updateValue(rawValue + key);
    }

    if (key === '.') {
      const parts = rawValue.split(/[+\-*/]/);
      const currentNum = parts[parts.length - 1];
      if (currentNum.includes('.')) return;
      return updateValue(rawValue + (!currentNum ? '0.' : '.'));
    }

    if (key === '000') {
      if (!rawValue || operators.includes(lastChar) || rawValue === '0') return;
      return updateValue(rawValue + '000');
    }

    updateValue(rawValue === '0' ? key : rawValue + key);
  };

  const buttons = [
    { label: 'C', val: 'C', style: 'danger' },
    { label: '÷', val: '/', style: 'op' },
    { label: '×', val: '*', style: 'op' },
    { label: 'BACK', val: 'BACK', style: 'action' },
    { label: '7', val: '7' }, { label: '8', val: '8' }, { label: '9', val: '9' },
    { label: '-', val: '-', style: 'op' },
    { label: '4', val: '4' }, { label: '5', val: '5' }, { label: '6', val: '6' },
    { label: '+', val: '+', style: 'op' },
    { label: '1', val: '1' }, { label: '2', val: '2' }, { label: '3', val: '3' },
    { label: '=', val: '=', style: 'eq' },
    { label: '0', val: '0' }, { label: '000', val: '000' }, { label: '.', val: '.' },
    { label: 'OK', val: 'DONE', style: 'done' },
  ];

  return (
    <WgenNumpadContext.Provider value={{ isOpen, activeId, openNumpad, closeNumpad }}>
      {children}

      {/* SPACER OTOMATIS: Supaya halaman bisa di-scroll sampai baris ke-10 saat Numpad muncul */}
      {isOpen && <div className="h-[320px] w-full shrink-0 pointer-events-none" />}

      {/* UI NUMPAD MENGAMBANG */}
      {isOpen && (
        <div
          className={`fixed bottom-0 left-0 right-0 z-[999] ${isDarkMode ? 'dark' : ''} animate-fadeIn select-none`}
          dir="ltr"
        >
          <div className="max-w-md mx-auto bg-gray-200/95 dark:bg-gray-950/95 backdrop-blur-xl border-t border-x border-gray-300 dark:border-gray-800 rounded-t-3xl p-3.5 shadow-2xl">
            <div className="flex justify-between items-center mb-2.5 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`text-[10px] font-black uppercase tracking-wider bg-gradient-to-r ${currentTheme.gradText} bg-clip-text text-transparent shrink-0`}>
                  WGEN NUMPAD
                </span>
                {label && (
                  <span className="text-[10px] opacity-60 truncate">
                    • {label}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={closeNumpad}
                className="p-1.5 rounded-xl bg-gray-300/70 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:opacity-80 transition"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {buttons.map((btn) => {
                if (btn.val === 'DONE') {
                  return (
                    <button
                      key={btn.val}
                      type="button"
                      onClick={closeNumpad}
                      className={`h-12 rounded-xl font-bold text-xs text-white shadow-sm active:scale-95 transition flex items-center justify-center bg-gradient-to-r ${currentTheme.gradBg || 'from-emerald-500 to-teal-600'}`}
                    >
                      OK
                    </button>
                  );
                }

                let style = "bg-white dark:bg-gray-900 text-gray-900 dark:text-white border-gray-300/80 dark:border-gray-800";
                if (btn.style === 'danger') style = "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/20";
                if (btn.style === 'op') style = `bg-gray-300/70 dark:bg-gray-800 ${currentTheme.icon} border-gray-300 dark:border-gray-700`;
                if (btn.style === 'eq') style = `bg-emerald-500/15 ${currentTheme.icon} border-emerald-500/30 font-black`;
                if (btn.style === 'action') style = "bg-gray-300/70 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700";

                return (
                  <button
                    key={btn.val}
                    type="button"
                    onClick={() => handlePress(btn.val)}
                    className={`h-12 rounded-xl border text-base font-bold active:scale-95 transition flex items-center justify-center ${style}`}
                  >
                    {btn.val === 'BACK' ? <Delete className="w-4 h-4" /> : btn.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </WgenNumpadContext.Provider>
  );
}

// 2. KOMPONEN INPUT ANGKA (Tinggal import ini di menu mana pun)
export function WgenNumpadInput({
  value = '',
  displayValue,
  onChange,
  label = '',
  placeholder = '0',
  prefix = null,
  suffix = null,
  className = '',
  textClassName = '',
  onFocusCustom,
}) {
  const id = useId();
  const inputRef = useRef(null);
  const context = useContext(WgenNumpadContext);
  const isFocused = context?.isOpen && context?.activeId === id;

  const handleTap = () => {
    if (onFocusCustom) onFocusCustom();
    context?.openNumpad({
      id,
      initialValue: value,
      fieldLabel: label,
      onChange: (newVal) => onChange && onChange(newVal),
    });

    // Otomatis scroll kotak input yang diklik ke atas Numpad
    setTimeout(() => {
      inputRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 120);
  };

  const shownText = displayValue !== undefined ? displayValue : value;

  return (
    <div
      ref={inputRef}
      onClick={handleTap}
      className={`cursor-pointer select-none flex items-center gap-1 min-w-0 transition-all scroll-mb-[330px] ${
        isFocused ? 'ring-2 ring-emerald-500/40' : ''
      } ${className}`}
    >
      {prefix && <span className="shrink-0">{prefix}</span>}

      <div className={`truncate flex items-center min-w-0 ${textClassName}`}>
        {shownText ? (
          <span>{shownText}</span>
        ) : (
          <span className="opacity-40">{placeholder}</span>
        )}
        {isFocused && (
          <span className="w-[2px] h-4 bg-emerald-500 ml-0.5 animate-pulse inline-block shrink-0" />
        )}
      </div>

      {suffix && <span className="shrink-0">{suffix}</span>}
    </div>
  );
}