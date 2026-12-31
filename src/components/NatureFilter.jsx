import React from 'react';
import { Layers, Zap, Landmark } from 'lucide-react';
import { getThemeStyles } from '../Settings';

const NATURE_LABELS = {
  id: { all: 'Semua Sifat', routine: 'Rutin / Operasional', nonRoutine: 'Non-Rutin / Aset' },
  jp: { all: 'すべて', routine: '定期・運用', nonRoutine: '臨時・資産' },
  en: { all: 'All Nature', routine: 'Routine / Operational', nonRoutine: 'Non-Routine / Asset' },
  ar: { all: 'كل الطبيعة', routine: 'روتيني / تشغيلي', nonRoutine: 'غير روتيني / أصول' },
  cn: { all: '全部性质', routine: '常规 / 运营', nonRoutine: '非常规 / 资产' },
};

/**
 * Helper untuk mengecek apakah transaksi cocok dengan filter sifat (routine / non_routine).
 * Aman untuk data lama (cek expense_nature, income_nature, dan is_asset).
 */
export function getTransactionNature(trx) {
  if (!trx) return 'routine';
  const type = String(trx.type || '').toLowerCase();
  const isIncome = type === 'income' || type === 'pemasukan';

  if (trx.is_asset === 1 || trx.is_asset === true) return 'non_routine';

  if (isIncome) {
    const incNature = String(trx.income_nature || trx.expense_nature || 'salary').toLowerCase();
    return incNature === 'asset' ? 'non_routine' : 'routine';
  }

  const expNature = String(trx.expense_nature || 'operational').toLowerCase();
  return expNature === 'asset' ? 'non_routine' : 'routine';
}

export function matchesNatureFilter(trx, filterNature = 'all') {
  if (!filterNature || filterNature === 'all') return true;
  return getTransactionNature(trx) === filterNature;
}

export default function NatureFilter({ value = 'all', onChange, language = 'id', twoToneTheme = 'emerald' }) {
  const t = NATURE_LABELS[language] || NATURE_LABELS.id;
  const theme = getThemeStyles(twoToneTheme || 'emerald');

  const options = [
    { key: 'all', label: t.all, Icon: Layers },
    { key: 'routine', label: t.routine, Icon: Zap },
    { key: 'non_routine', label: t.nonRoutine, Icon: Landmark },
  ];

  return (
    <div className="grid grid-cols-3 gap-1.5 w-full">
      {options.map(({ key, label, Icon }) => {
        const isActive = value === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            className={`py-1.5 px-2 rounded-lg text-[10px] sm:text-[11px] font-bold border transition flex items-center justify-center gap-1 cursor-pointer truncate ${
              isActive
                ? `bg-gradient-to-br ${theme.btn} text-white border-transparent shadow-sm`
                : 'bg-gray-50 dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
            title={label}
          >
            <Icon className="w-3 h-3 shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
}