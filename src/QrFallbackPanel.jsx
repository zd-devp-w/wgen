import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, Trash2, History, PackageCheck } from 'lucide-react';

const STORAGE_KEY = 'wgen_qr_fallback_logs';
const MAX_LOGS = 50;

const FALLBACK_I18N = {
  id: {
    title: 'Update',
    collateralTitle: 'Update',
    clear: 'Bersihkan',
    defaultBorrower: 'Peminjam',
    defaultLabel: 'Update Status',
    agreedLabel: 'Debitur Setuju / Oke',
    agreedDetail: (curr, amt) => `Menyetujui penawaran ${curr} ${amt}.`,
    replyLabel: 'Balasan / Permintaan Debitur',
    tenorFinalLabel: 'Persetujuan Tenor Final',
    lenderActionLabel: 'Aksi Lelang / Keterangan Kreditur',
    collateralUpdateLabel: 'Update Jaminan / Drop',
    locale: 'id-ID'
  },
  en: {
    title: 'Updates',
    collateralTitle: 'Updates',
    clear: 'Clear',
    defaultBorrower: 'Borrower',
    defaultLabel: 'Status Update',
    agreedLabel: 'Borrower Agreed / OK',
    agreedDetail: (curr, amt) => `Agreed to the offer of ${curr} ${amt}.`,
    replyLabel: 'Borrower Reply / Request',
    tenorFinalLabel: 'Final Tenor Approval',
    lenderActionLabel: 'Auction Action / Lender Note',
    collateralUpdateLabel: 'Collateral / Drop Update',
    locale: 'en-US'
  },
  jp: {
    title: '履歴',
    collateralTitle: '履歴',
    clear: 'クリア',
    defaultBorrower: '借主',
    defaultLabel: 'ステータス更新',
    agreedLabel: '借主が同意 / OK',
    agreedDetail: (curr, amt) => `提案条件（${curr} ${amt}）に同意しました。`,
    replyLabel: '借主からの返信・要望',
    tenorFinalLabel: '最終期間承認',
    lenderActionLabel: 'オークション対応・貸主メモ',
    collateralUpdateLabel: '担保・引渡し更新',
    locale: 'ja-JP'
  },
  cn: {
    title: '更新',
    collateralTitle: '更新',
    clear: '清空',
    defaultBorrower: '借款人',
    defaultLabel: '状态更新',
    agreedLabel: '借款人已同意 / OK',
    agreedDetail: (curr, amt) => `已同意报价 ${curr} ${amt}。`,
    replyLabel: '借款人回复 / 请求',
    tenorFinalLabel: '最终期限审批',
    lenderActionLabel: '竞价操作 / 出借人备注',
    collateralUpdateLabel: '抵押物 / 交付更新',
    locale: 'zh-CN'
  },
  ar: {
    title: 'تحديث',
    collateralTitle: 'تحديث',
    clear: 'مسح',
    defaultBorrower: 'المقترض',
    defaultLabel: 'تحديث الحالة',
    agreedLabel: 'وافق المقترض / موافق',
    agreedDetail: (curr, amt) => `تمت الموافقة على العرض بمبلغ ${curr} ${amt}.`,
    replyLabel: 'رد / طلب المقترض',
    tenorFinalLabel: 'اعتماد المدة النهائية',
    lenderActionLabel: 'إجراء المزايدة / ملاحظة المُقرض',
    collateralUpdateLabel: 'تحديث الضمان / التسليم',
    locale: 'ar-SA'
  }
};

function resolveLang(explicitLang) {
  const raw =
    explicitLang ||
    localStorage.getItem('wgen_lang') ||
    localStorage.getItem('wgen_language') ||
    localStorage.getItem('app_lang') ||
    'id';
  const code = String(raw).toLowerCase().slice(0, 2);
  return FALLBACK_I18N[code] ? code : 'id';
}

function isCollateralLog(log) {
  if (log.category === 'collateral') return true;
  const text = `${log.label || ''} ${log.detail || ''}`.toLowerCase();
  return (
    text.includes('jaminan') ||
    text.includes('drop') ||
    text.includes('collateral') ||
    text.includes('担保') ||
    text.includes('抵押') ||
    text.includes('الضمان')
  );
}

export function getSavedFallbackLogs() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

export function appendFallbackLog({
  appId,
  borrowerName,
  actor = 'system',
  label,
  detail = '',
  category = 'loan', // 'loan' | 'collateral'
  lang
}) {
  if (!appId || !detail) return getSavedFallbackLogs();
  const activeLang = resolveLang(lang);
  const t = FALLBACK_I18N[activeLang];

  const prev = getSavedFallbackLogs();
  const entry = {
    id: `FB-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    appId,
    borrowerName: borrowerName || t.defaultBorrower,
    actor,
    category,
    label: label || t.defaultLabel,
    detail: String(detail).trim(),
    timestamp: new Date().toISOString()
  };

  const filtered = prev.filter(
    (item) => !(item.appId === entry.appId && item.label === entry.label && item.detail === entry.detail)
  );
  const next = [entry, ...filtered]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, MAX_LOGS);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}

  window.dispatchEvent(new Event('wgen_fallback_logs_updated'));
  return next;
}

export function syncFallbackLogsFromApps(activeApps = [], lang) {
  if (!Array.isArray(activeApps) || activeApps.length === 0) return;
  const activeLang = resolveLang(lang);
  const t = FALLBACK_I18N[activeLang];

  const prev = getSavedFallbackLogs();
  const next = [...prev];
  let changed = false;

  const AGREED_STATUSES = new Set([
    'borrower_agreed',
    'agreed',
    'accepted',
    'confirmed_by_borrower',
    'tenor_agreed'
  ]);

  const addIfMissing = (app, actor, label, detail, ts, category = 'loan') => {
    const cleanDetail = String(detail || '').trim();
    if (!cleanDetail) return;
    const exists = next.some(
      (item) => item.appId === app.id && item.label === label && item.detail === cleanDetail
    );
    if (!exists) {
      next.unshift({
        id: `FB-${app.id}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        appId: app.id,
        borrowerName: app.borrower_name || t.defaultBorrower,
        actor,
        category,
        label,
        detail: cleanDetail,
        timestamp: ts || new Date().toISOString()
      });
      changed = true;
    }
  };

  for (const app of activeApps) {
    const ts = app.updated_at || app.created_at || new Date().toISOString();
    const st = String(app.status || '').toLowerCase().trim();

    if (AGREED_STATUSES.has(st)) {
      const formattedAmt = Number(app.requested_amount || 0).toLocaleString(t.locale);
      addIfMissing(
        app,
        'borrower',
        t.agreedLabel,
        t.agreedDetail(app.currency || 'IDR', formattedAmt),
        ts,
        'loan'
      );
    }

    if (app.borrower_reply_note && String(app.borrower_reply_note).trim() !== '') {
      addIfMissing(app, 'borrower', t.replyLabel, app.borrower_reply_note, ts, 'loan');
    }

    if (app.rejection_reason && String(app.rejection_reason).trim() !== '') {
      const label = st === 'tenor_offer' ? t.tenorFinalLabel : t.lenderActionLabel;
      addIfMissing(app, 'lender', label, app.rejection_reason, ts, 'loan');
    }

    if (
      app.collateral_feedback &&
      String(app.collateral_feedback).trim() !== '' &&
      !String(app.collateral_feedback).includes('[DROP_DELETED]')
    ) {
      addIfMissing(app, 'lender', t.collateralUpdateLabel, app.collateral_feedback, ts, 'collateral');
    }
  }

  if (changed) {
    const sorted = next
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, MAX_LOGS);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sorted));
    } catch {}
    window.dispatchEvent(new Event('wgen_fallback_logs_updated'));
  }
}

export default function QrFallbackPanel({
  isDarkMode = true,
  incomingApps = [],
  className = '',
  scope = 'all', // 'all' | 'collateral'
  lang
}) {
  const [detectedLang, setDetectedLang] = useState(() => resolveLang(lang));
  const [logs, setLogs] = useState(() => getSavedFallbackLogs());
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    const syncLang = () => setDetectedLang(resolveLang(lang));
    syncLang();
    window.addEventListener('storage', syncLang);
    return () => window.removeEventListener('storage', syncLang);
  }, [lang]);

  useEffect(() => {
    const refresh = () => setLogs(getSavedFallbackLogs());
    window.addEventListener('wgen_fallback_logs_updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('wgen_fallback_logs_updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  useEffect(() => {
    if (Array.isArray(incomingApps) && incomingApps.length > 0) {
      syncFallbackLogsFromApps(incomingApps, detectedLang);
    }
  }, [incomingApps, detectedLang]);

  const visibleLogs =
    scope === 'collateral' ? logs.filter((l) => isCollateralLog(l)) : logs;

  if (visibleLogs.length === 0) return null;

  const t = FALLBACK_I18N[detectedLang] || FALLBACK_I18N.id;
  const isRtl = detectedLang === 'ar';
  const isCollateralScope = scope === 'collateral';

  const containerClass = isDarkMode
    ? 'bg-slate-950/70 border-slate-800 text-slate-100'
    : 'bg-slate-50 border-slate-300 text-slate-900';

  const handleClear = () => {
    if (isCollateralScope) {
      const remaining = logs.filter((l) => !isCollateralLog(l));
      setLogs(remaining);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(remaining));
      } catch {}
      window.dispatchEvent(new Event('wgen_fallback_logs_updated'));
    } else {
      setLogs([]);
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    }
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className={`p-3 rounded-xl border space-y-2 ${containerClass} ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          className="flex items-center gap-1.5 text-xs font-bold text-left"
        >
          {isCollateralScope ? (
            <PackageCheck className={`w-3.5 h-3.5 ${isDarkMode ? 'text-sky-400' : 'text-sky-600'}`} />
          ) : (
            <History className={`w-3.5 h-3.5 ${isDarkMode ? 'text-amber-400' : 'text-amber-600'}`} />
          )}
          <span
            className={
              isCollateralScope
                ? isDarkMode
                  ? 'text-sky-300'
                  : 'text-sky-700'
                : isDarkMode
                ? 'text-amber-300'
                : 'text-amber-700'
            }
          >
            {isCollateralScope ? t.collateralTitle : t.title} ({visibleLogs.length})
          </span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={handleClear}
          className={`flex items-center gap-1 text-[10px] hover:underline ${
            isDarkMode ? 'text-slate-400 hover:text-rose-300' : 'text-slate-500 hover:text-rose-600'
          }`}
        >
          <Trash2 className="w-3 h-3" />
          <span>{t.clear}</span>
        </button>
      </div>

      {expanded && (
        <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
          {visibleLogs.map((log) => (
            <div
              key={log.id}
              className={`p-2 rounded-lg border text-[11px] space-y-0.5 ${
                isCollateralScope
                  ? isDarkMode
                    ? 'bg-sky-950/35 border-sky-500/40 text-sky-100'
                    : 'bg-sky-50 border-sky-300 text-sky-900'
                  : log.actor === 'borrower'
                  ? isDarkMode
                    ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : isDarkMode
                  ? 'bg-amber-950/35 border-amber-500/40 text-amber-100'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/20">
                    {log.appId}
                  </span>
                  <span className="font-bold">{log.borrowerName}</span>
                  <span className="opacity-75">• {log.label}</span>
                </div>
                <span className="text-[10px] opacity-70 font-mono">
                  {new Date(log.timestamp).toLocaleTimeString(t.locale, {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </span>
              </div>
              <div className="leading-snug opacity-90 whitespace-pre-line">{log.detail}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}