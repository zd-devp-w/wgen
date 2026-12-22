import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, Trash2, History } from 'lucide-react';

const STORAGE_KEY = 'wgen_qr_fallback_logs';
const MAX_LOGS = 50;

export function getSavedFallbackLogs() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

export function appendFallbackLog({ appId, borrowerName, actor = 'system', label = 'Update Status', detail = '' }) {
  if (!appId || !detail) return getSavedFallbackLogs();
  const prev = getSavedFallbackLogs();
  const entry = {
    id: `FB-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    appId,
    borrowerName: borrowerName || 'Peminjam',
    actor, // 'lender' | 'borrower' | 'system'
    label,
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

export function syncFallbackLogsFromApps(activeApps = []) {
  if (!Array.isArray(activeApps) || activeApps.length === 0) return;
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

  const addIfMissing = (app, actor, label, detail, ts) => {
    const cleanDetail = String(detail || '').trim();
    if (!cleanDetail) return;
    const exists = next.some(
      (item) => item.appId === app.id && item.label === label && item.detail === cleanDetail
    );
    if (!exists) {
      next.unshift({
        id: `FB-${app.id}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        appId: app.id,
        borrowerName: app.borrower_name || 'Peminjam',
        actor,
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
      addIfMissing(
        app,
        'borrower',
        'Debitur Setuju / Oke',
        `Menyetujui penawaran ${app.currency || 'IDR'} ${Number(app.requested_amount || 0).toLocaleString('id-ID')}.`,
        ts
      );
    }

    if (app.borrower_reply_note && String(app.borrower_reply_note).trim() !== '') {
      addIfMissing(app, 'borrower', 'Balasan / Permintaan Debitur', app.borrower_reply_note, ts);
    }

    if (app.rejection_reason && String(app.rejection_reason).trim() !== '') {
      const label = st === 'tenor_offer' ? 'Persetujuan Tenor Final' : 'Aksi Lelang / Keterangan Kreditur';
      addIfMissing(app, 'lender', label, app.rejection_reason, ts);
    }

    if (
      app.collateral_feedback &&
      String(app.collateral_feedback).trim() !== '' &&
      !String(app.collateral_feedback).includes('[DROP_DELETED]')
    ) {
      addIfMissing(app, 'lender', 'Update Jaminan / Drop', app.collateral_feedback, ts);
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

export default function QrFallbackPanel({ isDarkMode = true, incomingApps = [], className = '' }) {
  const [logs, setLogs] = useState(() => getSavedFallbackLogs());
  const [expanded, setExpanded] = useState(true);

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
      syncFallbackLogsFromApps(incomingApps);
    }
  }, [incomingApps]);

  if (logs.length === 0) return null;

  const containerClass = isDarkMode
    ? 'bg-slate-950/70 border-slate-800 text-slate-100'
    : 'bg-slate-50 border-slate-300 text-slate-900';

  const handleClear = () => {
    setLogs([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  return (
    <div className={`p-3 rounded-xl border space-y-2 ${containerClass} ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          className="flex items-center gap-1.5 text-xs font-bold text-left"
        >
          <History className={`w-3.5 h-3.5 ${isDarkMode ? 'text-amber-400' : 'text-amber-600'}`} />
          <span className={isDarkMode ? 'text-amber-300' : 'text-amber-700'}>
            Update Fallback ({logs.length})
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
          <span>Bersihkan</span>
        </button>
      </div>

      {expanded && (
        <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
          {logs.map((log) => (
            <div
              key={log.id}
              className={`p-2 rounded-lg border text-[11px] space-y-0.5 ${
                log.actor === 'borrower'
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
                  {new Date(log.timestamp).toLocaleTimeString('id-ID', {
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