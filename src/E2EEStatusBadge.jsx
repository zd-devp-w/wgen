import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { TRANSLATIONS } from './E2EEModal';

export default function E2EEStatusBadge() {
  const lang = (typeof window !== 'undefined' && localStorage.getItem('wgen_lang')) || 'id';
  const t = TRANSLATIONS[lang] || TRANSLATIONS.id;

  return (
    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
      <ShieldCheck className="w-3.5 h-3.5" />
      <span>{t.e2eeBadge}</span>
    </div>
  );
}