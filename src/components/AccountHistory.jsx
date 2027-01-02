// src/components/AccountHistory.jsx
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  History,
  TrendingUp,
  TrendingDown,
  Receipt,
  ChevronDown,
  ChevronUp,
  FileDown,
  RefreshCw,
  Cloud,
  Calendar,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import { turso } from '../lib/turso';
import {
  getCurrencySymbolDynamic,
  convertCurrencyDynamic,
} from '../lib/currencyService';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { getTranslatedCategory } from '../categoryHelper';

const LABELS = {
  id: {
    title: 'Riwayat Mutasi Akun',
    all: 'Semua Akun',
    empty: 'Belum ada mutasi untuk filter ini.',
    adminFee: 'Biaya Admin Bulanan',
    show: 'Tampilkan',
    hide: 'Sembunyikan',
    downloadPdf: 'Download PDF',
    synced: 'Turso Sync',
    syncing: 'Sinkron...',
    typeAll: 'Semua',
    typeIn: 'Masuk',
    typeOut: 'Keluar',
    typeFee: 'Admin',
    from: 'Dari',
    to: 'Sampai',
    resetFilter: 'Reset',
    totalIn: 'Total Masuk',
    totalOut: 'Total Keluar',
    statementTitle: 'E-STATEMENT / MUTASI REKENING',
    account: 'Rekening',
    period: 'Periode',
    owner: 'Pemilik',
    dateCol: 'Tanggal',
    descCol: 'Keterangan',
    typeCol: 'Jenis',
    amountCol: 'Nominal',
    allPeriod: 'Semua Periode',
    generatedAt: 'Dicetak pada',
    popupBlocked: 'Popup diblokir browser. Izinkan popup untuk download PDF.',
    generatedFooter: 'WGen Note • E-Statement Dibuat Otomatis',
    seeAll: 'Lihat Semua (max 100)',
    showLast30: 'Kembali ke 30 Hari',
    badge30d: '30 Hari Terakhir',
    badgeAll: 'Semua (max 100)',
    totalBalance: 'Saldo Akhir',
  },
  jp: {
    title: '口座取引履歴',
    all: 'すべての口座',
    empty: '該当する取引履歴はありません。',
    adminFee: '月額口座手数料',
    show: '表示',
    hide: '非表示',
    downloadPdf: 'PDFダウンロード',
    synced: 'Turso同期済',
    syncing: '同期中...',
    typeAll: 'すべて',
    typeIn: '入金',
    typeOut: '出金',
    typeFee: '手数料',
    from: '開始日',
    to: '終了日',
    resetFilter: 'リセット',
    totalIn: '合計入金',
    totalOut: '合計出金',
    statementTitle: '取引明細表 (E-STATEMENT)',
    account: '口座',
    period: '期間',
    owner: '名義人',
    dateCol: '日付',
    descCol: '内容',
    typeCol: '種別',
    amountCol: '金額',
    allPeriod: '全期間',
    generatedAt: '出力日時',
    popupBlocked: 'ポップアップがブロックされました。PDFをダウンロードするには許可してください。',
    generatedFooter: 'WGen Note • 自動生成された取引明細表',
    seeAll: 'すべて表示 (最大100件)',
    showLast30: '直近30日に戻す',
    badge30d: '直近30日',
    badgeAll: 'すべて (最大100件)',
    totalBalance: '最終残高',
  },
  en: {
    title: 'Account History',
    all: 'All Accounts',
    empty: 'No transactions match this filter.',
    adminFee: 'Monthly Admin Fee',
    show: 'Show',
    hide: 'Hide',
    downloadPdf: 'Download PDF',
    synced: 'Turso Synced',
    syncing: 'Syncing...',
    typeAll: 'All',
    typeIn: 'In',
    typeOut: 'Out',
    typeFee: 'Fee',
    from: 'From',
    to: 'To',
    resetFilter: 'Reset',
    totalIn: 'Total In',
    totalOut: 'Total Out',
    statementTitle: 'ACCOUNT E-STATEMENT',
    account: 'Account',
    period: 'Period',
    owner: 'Holder',
    dateCol: 'Date',
    descCol: 'Description',
    typeCol: 'Type',
    amountCol: 'Amount',
    allPeriod: 'All Time',
    generatedAt: 'Generated at',
    popupBlocked: 'Popup blocked by browser. Please allow popups to download PDF.',
    generatedFooter: 'WGen Note • E-Statement Generated Automatically',
    seeAll: 'See All (max 100)',
    showLast30: 'Back to 30 Days',
    badge30d: 'Last 30 Days',
    badgeAll: 'All (max 100)',
    totalBalance: 'Balance',
  },
  ar: {
    title: 'سجل معاملات الحساب',
    all: 'جميع الحسابات',
    empty: 'لا توجد معاملات مطابقة لهذا الفلتر.',
    adminFee: 'رسوم إدارية شهرية',
    show: 'إظهار',
    hide: 'إخفاء',
    downloadPdf: 'تحميل PDF',
    synced: 'متزامن Turso',
    syncing: 'جارٍ المزامنة...',
    typeAll: 'الكل',
    typeIn: 'وارد',
    typeOut: 'صادر',
    typeFee: 'رسوم',
    from: 'من',
    to: 'إلى',
    resetFilter: 'إعادة',
    totalIn: 'إجمالي الوارد',
    totalOut: 'إجمالي الصادر',
    statementTitle: 'كشف حساب إلكتروني',
    account: 'الحساب',
    period: 'الفترة',
    owner: 'صاحب الحساب',
    dateCol: 'التاريخ',
    descCol: 'البيان',
    typeCol: 'النوع',
    amountCol: 'المبلغ',
    allPeriod: 'كل الفترات',
    generatedAt: 'تاريخ الإصدار',
    popupBlocked: 'تم حظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة لتحميل PDF.',
    generatedFooter: 'WGen Note • كشف حساب إلكتروني تم إنشاؤه تلقائيًا',
    seeAll: 'عرض الكل (بحد أقصى 100)',
    showLast30: 'العودة إلى 30 يومًا',
    badge30d: 'آخر 30 يومًا',
    badgeAll: 'الكل (بحد أقصى 100)',
    totalBalance: 'الرصيد النهائي',
  },
  cn: {
    title: '账户交易明细',
    all: '全部账户',
    empty: '暂无符合条件的交易记录。',
    adminFee: '月管理费',
    show: '显示',
    hide: '隐藏',
    downloadPdf: '下载 PDF',
    synced: 'Turso 已同步',
    syncing: '同步中...',
    typeAll: '全部',
    typeIn: '转入',
    typeOut: '转出',
    typeFee: '管理费',
    from: '开始日期',
    to: '结束日期',
    resetFilter: '重置',
    totalIn: '总转入',
    totalOut: '总转出',
    statementTitle: '电子对账单 (E-STATEMENT)',
    account: '账户',
    period: '账期',
    owner: '户名',
    dateCol: '日期',
    descCol: '摘要',
    typeCol: '类型',
    amountCol: '金额',
    allPeriod: '全部时间',
    generatedAt: '生成时间',
    popupBlocked: '弹窗被浏览器拦截，请允许弹窗以下载 PDF。',
    generatedFooter: 'WGen Note • 系统自动生成的电子对账单',
    seeAll: '查看全部 (最多100条)',
    showLast30: '返回最近30天',
    badge30d: '最近30天',
    badgeAll: '全部 (最多100条)',
    totalBalance: '期末余额',
  },
};

const formatNum = (val, decimals = 0) => {
  const num = Number(val || 0);
  if (isNaN(num)) return '0';
  return num.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
};

// Otomatis perkecil font judul mutasi jika lebih dari 18 karakter
const getTitleSizeClass = (text) => {
  const len = String(text || '').length;
  if (len > 30) return 'text-[10px] leading-tight';
  if (len > 24) return 'text-[10.5px] leading-tight';
  if (len > 18) return 'text-[11px] leading-tight';
  return 'text-xs';
};
// Otomatis perkecil font nominal jika panjang (banyak angka 0)
const getAmountSizeClass = (text) => {
  const len = String(text || '').length;
  if (len > 18) return 'text-[9.5px]';
  if (len > 15) return 'text-[10px]';
  if (len > 12) return 'text-[11px]';
  return 'text-xs';
};

export const ensureAdminLogsTable = async () => {
  if (!turso) return;
  try {
    await turso.execute(`
      CREATE TABLE IF NOT EXISTS wgen_admin_fee_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        account_id TEXT NOT NULL,
        account_name TEXT,
        amount TEXT,
        currency TEXT DEFAULT 'IDR',
        fee_date TEXT,
        note TEXT DEFAULT '',
        created_at TEXT
      )
    `);
    // Auto-migrate untuk server Turso lama yang belum punya kolom note
    try {
      await turso.execute(`ALTER TABLE wgen_admin_fee_logs ADD COLUMN note TEXT DEFAULT ''`);
    } catch {
      // Abaikan jika kolom note sudah ada
    }
  } catch (err) {
    console.warn('Turso ensureAdminLogsTable skipped:', err?.message || err);
  }
};
const extractTxDate = (tx, decFn) => {
  const raw =
    tx?.date ||
    tx?.created_at ||
    tx?.createdAt ||
    tx?.transaction_date ||
    tx?.transactionDate ||
    tx?.tanggal ||
    tx?.tgl ||
    tx?.timestamp ||
    '';

  if (!raw) return '';

  if (typeof raw === 'number') {
    const ms = raw < 1e12 ? raw * 1000 : raw;
    return new Date(ms).toISOString().slice(0, 10);
  }

  const dec = decFn ? String(decFn(raw)).trim() : String(raw).trim();
  if (!dec) return '';

  if (/^\d{4}-\d{2}-\d{2}/.test(dec)) return dec.slice(0, 10);

  const dmy = dec.match(/^(\d{2})[/-](\d{2})[/-](\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;

  const parsed = new Date(dec);
  if (!isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);

  return dec;
};

const getDateDaysAgo = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
};

export default function AccountHistory({
  accounts = [],
  transactions = [],
  adminLogs = [],
  onAdminLogsSynced = null,
  userId = null,
  encryptFn = null,
  decryptFn = null,
  multiCurrencyEnabled = false,
  baseCurrency = 'IDR',
  liveRates = null,
  lang = 'id',
  isDark = false,
  theme,
}) {
  const t = LABELS[lang] || LABELS.id;
  const [selectedAccId, setSelectedAccId] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showAllMode, setShowAllMode] = useState(false); // false = 30 hari terakhir (all items), true = max 100 semua periode
  const [expanded, setExpanded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [hideHistoryBalance, setHideHistoryBalance] = useState(() => {
    try {
      return localStorage.getItem('wgen_hide_history_balance') === 'true';
    } catch {
      return false;
    }
  });

  const toggleHideHistory = (e) => {
    e?.stopPropagation();
    setHideHistoryBalance((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('wgen_hide_history_balance', String(next));
      } catch {}
      return next;
    });
  };

  const maskMoney = (text) => (hideHistoryBalance ? '••••••' : text);

  const safeEnc = useCallback(
    (val) => {
      const str = String(val ?? '');
      if (!encryptFn) return str;
      try {
        return encryptFn(str);
      } catch {
        return str;
      }
    },
    [encryptFn]
  );

  const safeDec = useCallback(
    (val) => {
      const str = String(val ?? '');
      if (str.startsWith('Enc:V1:') && decryptFn) {
        try {
          return decryptFn(str);
        } catch {
          return str;
        }
      }
      return str;
    },
    [decryptFn]
  );

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.active !== false),
    [accounts]
  );

  const syncAdminLogsWithTurso = useCallback(async () => {
    if (!turso || !userId) return;
    setSyncing(true);
    try {
      await ensureAdminLogsTable();

      const validAccIds = new Set(activeAccounts.map((a) => a.id));
      const validLocalLogs = [];
      const orphanIds = [];

      for (const log of adminLogs) {
        if (!log?.id) continue;
        if (validAccIds.has(log.accountId)) {
          validLocalLogs.push(log);
        } else {
          orphanIds.push(log.id);
        }
      }

    for (const log of validLocalLogs) {
        await turso.execute({
          sql: `INSERT OR REPLACE INTO wgen_admin_fee_logs (
            id, user_id, account_id, account_name, amount, currency, fee_date, note, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            log.id,
            userId,
            log.accountId || '',
            safeEnc(log.accountName || ''),
            safeEnc(String(log.amount ?? 0)),
            log.currency || 'IDR',
            log.date || '',
            safeEnc(log.note || log.detail || ''),
            log.createdAt || new Date().toISOString(),
          ],
        });
      }
      const res = await turso.execute({
        sql: `SELECT * FROM wgen_admin_fee_logs WHERE user_id = ? ORDER BY fee_date DESC`,
        args: [userId],
      });

      const cloudLogs = [];
      if (res?.rows) {
        for (const r of res.rows) {
          if (!validAccIds.has(r.account_id)) {
            orphanIds.push(r.id);
            continue;
          }
          cloudLogs.push({
            id: r.id,
            accountId: r.account_id,
            accountName: safeDec(r.account_name),
            amount: Number(String(safeDec(r.amount)).replace(/[^\d.-]/g, '')) || 0,
            currency: r.currency || 'IDR',
            date: r.fee_date || '',
            note: safeDec(r.note || ''),
            createdAt: r.created_at || '',
          });
        }
      }

      const uniqueOrphanIds = [...new Set(orphanIds)];
      for (const id of uniqueOrphanIds) {
        await turso.execute({
          sql: `DELETE FROM wgen_admin_fee_logs WHERE id = ? AND user_id = ?`,
          args: [id, userId],
        });
      }

      if (onAdminLogsSynced) {
        const map = new Map();
        [...cloudLogs, ...validLocalLogs].forEach((item) => {
          if (item?.id) map.set(item.id, item);
        });
        const merged = Array.from(map.values()).sort((a, b) =>
          String(b.date || '').localeCompare(String(a.date || ''))
        );
        if (merged.length !== adminLogs.length || uniqueOrphanIds.length > 0) {
          onAdminLogsSynced(merged);
        }
      }

      setCloudSynced(true);
    } catch (err) {
      console.warn('Turso syncAdminLogs failed:', err?.message || err);
    } finally {
      setSyncing(false);
    }
  }, [userId, adminLogs, activeAccounts, safeEnc, safeDec, onAdminLogsSynced]);

  useEffect(() => {
    if (turso && userId) {
      syncAdminLogsWithTurso();
    }
  }, [userId, adminLogs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  // Kunci pemicu sync agar setiap edit nominal/catatan/tanggal di TransactionList.jsx langsung ter-render ulang
  const txSyncKey = useMemo(
    () =>
      transactions
        .map(
          (tx) =>
            `${tx?.id || ''}|${tx?.amount ?? tx?.nominal ?? ''}|${tx?.note || ''}|${tx?.category || ''}|${tx?.date || tx?.created_at || ''}|${tx?.payment_method || tx?.paymentMethod || ''}`
        )
        .join(';;'),
    [transactions]
  );
  const { mutations, hasOlderOrMore } = useMemo(() => {
    const targetAcc =
      selectedAccId === 'all'
        ? null
        : activeAccounts.find((a) => a.id === selectedAccId);

    const formatAccBadge = (acc) => {
      if (!acc) return '';
      const num = acc.number ? `(${acc.number})` : '';
      const owner = acc.ownerName ? ` - ${acc.ownerName}` : '';
      return `${acc.name} ${num}${owner}`.replace(/\s+/g, ' ').trim();
    };

    const txList = [];
    transactions.forEach((tx, idx) => {
      if (!tx) return;
      const txId = String(tx.id || '');
      const isAutoAdminTx =
        txId.startsWith('tx_fee_') ||
        txId.startsWith('tx_pending_') ||
        txId.startsWith('tx_pen_') ||
        String(tx.category || '').toLowerCase() === 'admin bank';
      if (isAutoAdminTx) return; // jangan dobel di AccountHistory, tetap tampil di Recent

      const pm = String(tx.payment_method || tx.paymentMethod || '')
        .trim()
        .toLowerCase();
      if (!pm || pm === 'cash') return;

      let matched = false;
      if (targetAcc) {
        const tn = String(targetAcc.name || '').trim().toLowerCase();
        matched =
          pm === tn ||
          pm === `cash - wd: ${tn}` ||
          pm === `cash - dep: ${tn}` ||
          pm.includes(tn) ||
          tn.includes(pm);
      } else {
        matched = activeAccounts.some((acc) => {
          const accName = String(acc.name || '').trim().toLowerCase();
          if (!accName) return false;
          return (
            pm === accName ||
            pm === `cash - wd: ${accName}` ||
            pm === `cash - dep: ${accName}` ||
            pm.includes(accName) ||
            accName.includes(pm)
          );
        });
      }
      if (!matched) return;

      const rawAmt = parseFloat(tx.amount || tx.nominal || tx.total) || 0;
      if (!rawAmt) return;

      const typeStr = String(tx.type || '').toLowerCase().trim();
      const isIncome = typeStr === 'income' || typeStr === 'pemasukan';
      const origCurr = tx.currency || 'IDR';
      const displayCurr = multiCurrencyEnabled ? baseCurrency : origCurr;
      const amt = multiCurrencyEnabled
        ? convertCurrencyDynamic(Math.abs(rawAmt), origCurr, baseCurrency, liveRates)
        : Math.abs(rawAmt);

      const isTransfer =
        String(tx.category || '').toLowerCase().includes('transfer') ||
        String(tx.id || '').startsWith('trf_');

      const matchedAcc =
        targetAcc ||
        activeAccounts.find((acc) => {
          const accName = String(acc.name || '').trim().toLowerCase();
          return (
            accName &&
            (pm === accName ||
              pm === `cash - wd: ${accName}` ||
              pm === `cash - dep: ${accName}` ||
              pm.includes(accName) ||
              accName.includes(pm))
          );
        });

     const transferTitle = isTransfer && tx.note
        ? tx.note.split('•')[0].trim()
        : tx.category
          ? getTranslatedCategory(tx.category, lang)
          : tx.payment_method || 'Transaction';

      // Bangun rute persis seperti Admin Fee: "Bank Mandiri (112) → BCA (0893)"
      let routeSubtitle = '';
      if (isTransfer) {
        const txDateStr = extractTxDate(tx, safeDec);
        const txIdClean = String(tx.id || '').replace(/^trf_/, '');
        const matchingFee = adminLogs.find((l) => {
          const isFee =
            l.feeType === 'transfer_fee' || String(l.id || '').startsWith('trf_fee_');
          if (!isFee || !l.accountName) return false;
          // Prioritaskan kecocokan ID transaksi jika ada
          if (txIdClean && String(l.id || '').includes(txIdClean)) return true;
          return extractTxDate(l, safeDec) === txDateStr;
        });
        if (matchingFee?.accountName) {
          routeSubtitle = matchingFee.accountName;
        } else if (transferTitle.includes('→')) {
          const afterColon = transferTitle.includes(':')
            ? transferTitle.split(':').slice(1).join(':').trim()
            : transferTitle;
          const [fromRaw, toRaw] = afterColon.split('→').map((s) => s.trim());
          const findAcc = (name) =>
            activeAccounts.find(
              (a) => String(a.name || '').trim().toLowerCase() === String(name || '').toLowerCase()
            );
          const fromAcc = findAcc(fromRaw);
          const toAcc = findAcc(toRaw);
          const fmtShort = (acc, fallback) => {
            if (!acc) return fallback || '';
            const last4 = acc.number ? String(acc.number).slice(-4) : '';
            return last4 ? `${acc.name} (${last4})` : acc.name;
          };
          routeSubtitle = `${fmtShort(fromAcc, fromRaw)} → ${fmtShort(toAcc, toRaw)}`;
        }
      }
      txList.push({
        id: tx.id || `tx_${idx}`,
        kind: isIncome ? 'income' : 'expense',
        title: transferTitle,
        subtitle: routeSubtitle || (matchedAcc ? formatAccBadge(matchedAcc) : (tx.payment_method || '')),
        detail: '',
        note: tx.note || '',
        amount: amt,
        currency: displayCurr,
        date: extractTxDate(tx, safeDec),
      });
    });

    const validAccIds = new Set(activeAccounts.map((a) => a.id));

    const feeList = adminLogs
      .filter((log) => {
        if (!validAccIds.has(log.accountId)) return false;
        return targetAcc ? log.accountId === targetAcc.id : true;
      })
      .map((log) => {
        const origCurr = log.currency || 'IDR';
        const displayCurr = multiCurrencyEnabled ? baseCurrency : origCurr;
        const amt = multiCurrencyEnabled
          ? convertCurrencyDynamic(
              Math.abs(Number(log.amount || 0)),
              origCurr,
              baseCurrency,
              liveRates
            )
          : Math.abs(Number(log.amount || 0));

        const isInitialBalance =
          log.feeType === 'initial_balance' ||
          String(log.id || '').startsWith('fee_init_') ||
          String(log.id || '').startsWith('init_');
        const isTransferFee =
          log.feeType === 'transfer_fee' || String(log.id || '').startsWith('trf_fee_');
        const transferFeeLabel =
          lang === 'id'
            ? 'Biaya Transfer'
            : lang === 'jp'
              ? '振込手数料'
              : lang === 'ar'
                ? 'رسوم التحويل'
                : lang === 'cn'
                  ? '转账手续费'
                  : 'Transfer Fee';

        const feeAcc = activeAccounts.find((a) => a.id === log.accountId);

        const rawDetail = String(log.note || log.detail || '');
        const hasActivePending =
          Number(feeAcc?.pendingAdminFee || feeAcc?.pending_admin_fee || 0) > 0 ||
          Number(log.pendingAmount || 0) > 0 ||
          /\(\d+m\)/i.test(rawDetail); // tetap tampil selama masih masa tunggu 3 menit

        const isPendingText = /^(pending|tertunda|保留中|معلق|待扣)\s*:/i.test(rawDetail.trim());

        const pendingWord =
          lang === 'id'
            ? 'Pending'
            : lang === 'jp'
              ? '保留中'
              : lang === 'ar'
                ? 'معلق'
                : lang === 'cn'
                  ? '待扣'
                  : 'Pending';

        const localizedDetail = rawDetail.replace(
          /^(pending|tertunda|保留中|معلق|待扣)\s*:/i,
          `${pendingWord}:`
        );

        const cleanDetail = !hasActivePending && isPendingText ? '' : localizedDetail;

        return {
          id: log.id,
          kind: isInitialBalance ? 'initial_balance' : 'admin_fee',
          title: log.title
            ? log.title
            : isInitialBalance
              ? lang === 'id'
                ? 'Saldo Awal'
                : lang === 'jp'
                  ? '初期残高'
                  : lang === 'ar'
                    ? 'الرصيد الافتتاحي'
                    : lang === 'cn'
                      ? '初始余额'
                      : 'Initial Balance'
              : isTransferFee
                ? `${log.methodName ? `${log.methodName} • ` : ''}${transferFeeLabel}`
                : t.adminFee,
          subtitle: isTransferFee && log.accountName
            ? log.accountName
            : (feeAcc ? formatAccBadge(feeAcc) : (log.accountName || '')),
          detail: cleanDetail,
          note: cleanDetail,
          amount: amt,
          currency: displayCurr,
          date: extractTxDate(log, safeDec),
        };
        });

    const allSorted = [...txList, ...feeList]
      .filter((m) => {
        if (typeFilter !== 'all' && m.kind !== typeFilter) return false;
        const dStr = String(m.date || '').slice(0, 10);
        if (dateFrom && dStr && dStr < dateFrom) return false;
        if (dateTo && dStr && dStr > dateTo) return false;
        if ((dateFrom || dateTo) && !dStr) return false;
        return true;
      })
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    const manualDateActive = Boolean(dateFrom || dateTo);
    const cutoff30d = getDateDaysAgo(30);

    // Jika mode 30 hari & tidak ada filter tanggal manual:
    // tampilkan SEMUA transaksi dalam 30 hari terakhir (walau ada 100+ tetap tampil semua)
    if (!showAllMode && !manualDateActive) {
      const within30 = allSorted.filter((m) => {
        const dStr = String(m.date || '').slice(0, 10);
        return !dStr || dStr >= cutoff30d;
      });
      return {
        mutations: within30,
        hasOlderOrMore: allSorted.length > within30.length,
      };
    }

    // Jika mode See All (atau filter tanggal manual): batasi maksimal 100 item terbaru
    return {
      mutations: allSorted.slice(0, 100),
      hasOlderOrMore: allSorted.length > 0,
    };
  }, [
    selectedAccId,
    activeAccounts,
    transactions,
    txSyncKey,
    adminLogs,
    typeFilter,
    dateFrom,
    dateTo,
    showAllMode,
    multiCurrencyEnabled,
    baseCurrency,
    liveRates,
    t.adminFee,
    lang,
    safeDec,
  ]);

  const totals = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    mutations.forEach((m) => {
      if (m.kind === 'initial_balance') return;
      if (m.kind === 'income') totalIn += m.amount;
      else totalOut += m.amount;
    });
    const refCurr = multiCurrencyEnabled
      ? baseCurrency
      : mutations[0]?.currency || 'IDR';
    return { totalIn, totalOut, curr: refCurr };
  }, [mutations, multiCurrencyEnabled, baseCurrency]);

  const refDecimals = 2;
  const refSym = getCurrencySymbolDynamic(totals.curr);

  const hasActiveFilter = typeFilter !== 'all' || dateFrom || dateTo;

  const resetFilters = () => {
    setTypeFilter('all');
    setDateFrom('');
    setDateTo('');
    setShowAllMode(false);
  };

  const handleDownloadPDF = async () => {
    const targetAcc =
      selectedAccId === 'all'
        ? null
        : activeAccounts.find((a) => a.id === selectedAccId);
    const accLabel = targetAcc
      ? `${targetAcc.name} (${targetAcc.number || '-'})`
      : t.all;
    const ownerLabel = targetAcc?.ownerName || '-';
    const periodLabel =
      dateFrom || dateTo
        ? `${dateFrom || '...'} — ${dateTo || '...'}`
        : showAllMode
          ? t.badgeAll
          : t.badge30d;
          // Hitung total saldo sekarang sesuai akun yang dipilih
    const targetAccsForBalance = targetAcc ? [targetAcc] : activeAccounts;
    const totalBalance = targetAccsForBalance.reduce((sum, acc) => {
      const rawBal = Number(acc?.balance ?? acc?.saldo ?? 0) || 0;
      const origCurr = acc?.currency || 'IDR';
      const val = multiCurrencyEnabled
        ? convertCurrencyDynamic(rawBal, origCurr, baseCurrency, liveRates)
        : rawBal;
      return sum + val;
    }, 0);
    const totalHeldBalance = targetAccsForBalance.reduce((sum, acc) => {
      const isMode1 =
        acc?.guard_mode &&
        acc.guard_mode !== 'off' &&
        !Boolean(acc?.include_held_in_display);
      if (!isMode1) return sum;
      const rawHeld = Number(acc?.min_balance ?? acc?.minBalance ?? 0) || 0;
      const origCurr = acc?.currency || 'IDR';
      const val = multiCurrencyEnabled
        ? convertCurrencyDynamic(rawHeld, origCurr, baseCurrency, liveRates)
        : rawHeld;
      return sum + val;
    }, 0);

    const heldLabel =
      lang === 'id'
        ? 'Saldo Tertahan (Mengendap)'
        : lang === 'jp'
          ? '保留残高 (最低残高)'
          : lang === 'ar'
            ? 'الرصيد المحجوز (الحد الأدنى)'
            : lang === 'cn'
              ? '冻结余额 (最低留存)'
              : 'Held / Min Balance';

    const rowsHtml = mutations
      .map((m) => {
        const isInc = m.kind === 'income';
        const isFee = m.kind === 'admin_fee';
        const isInit = m.kind === 'initial_balance';
        const c = m.currency || 'IDR';
        const dec = 2;
        const sym = getCurrencySymbolDynamic(c);
        const typeLabel = isInit
          ? lang === 'id'
            ? 'Saldo Awal'
            : lang === 'jp'
              ? '初期残高'
              : lang === 'ar'
                ? 'رصيد افتتاحي'
                : lang === 'cn'
                  ? '初始余额'
                  : 'Initial'
          : isInc
            ? t.typeIn
            : isFee
              ? t.typeFee
              : t.typeOut;
        const color = isInit ? '#0891b2' : isInc ? '#059669' : '#e11d48';
        const prefix = isInit ? '' : isInc ? '+' : '-';
        return `
          <tr>
            <td>${String(m.date || '-').slice(0, 10)}</td>
            <td><strong>${m.title}</strong><br/><span class="sub">${m.subtitle || ''}${m.detail ? ` • ${m.detail}` : ''}${m.note && !m.detail ? ` • ${m.note}` : ''}</span></td>
            <td><span class="badge" style="color:${color};border-color:${color}33;background:${color}12">${typeLabel}</span></td>
            <td class="amt" style="color:${color}">${prefix}${sym} ${formatNum(m.amount, dec)}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <!DOCTYPE html>
      <html dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
        <head>
          <meta charset="utf-8" />
          <title>E-Statement - ${accLabel}</title>
          <style>
            * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
            body { margin: 28px; color: #0f172a; font-size: 12px; }
            .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #059669; padding-bottom: 14px; margin-bottom: 16px; }
            .brand { font-size: 18px; font-weight: 800; color: #059669; letter-spacing: 0.5px; }
            .doc-title { font-size: 11px; font-weight: 700; color: #475569; margin-top: 2px; }
            .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin-bottom: 14px; }
            .meta div span { display: block; font-size: 10px; color: #64748b; text-transform: uppercase; }
            .meta div strong { font-size: 12px; color: #0f172a; }
            .summary { display: flex; flex-direction: column; gap: 8px; margin-top: 16px; margin-bottom: 12px; margin-left: auto; max-width: 320px; }
            .sum-box { display: flex; justify-content: space-between; align-items: center; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
            .sum-box.balance { background: #ecfdf5; border-color: #a7f3d0; }
            .sum-box span { font-size: 11px; color: #475569; font-weight: 600; }
            .sum-box strong { font-size: 14px; font-family: monospace; }
            table { width: 100%; border-collapse: collapse; margin-top: 6px; }
            th { text-align: left; font-size: 10px; text-transform: uppercase; color: #475569; background: #f1f5f9; padding: 8px; border-bottom: 1px solid #cbd5e1; }
            td { padding: 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
            .amt { text-align: right; font-family: monospace; font-weight: 700; white-space: nowrap; }
            .sub { font-size: 10px; color: #64748b; }
            .badge { display: inline-block; font-size: 9px; font-weight: 700; padding: 2px 6px; border-radius: 99px; border: 1px solid; }
            .footer { margin-top: 20px; font-size: 10px; color: #94a3b8; text-align: center; }
            @media print { body { margin: 14px; } }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="brand">WGen Note</div>
              <div class="doc-title">${t.statementTitle}</div>
            </div>
            <div style="text-align:right;font-size:10px;color:#64748b">
              ${t.generatedAt}:<br/><strong>${new Date().toLocaleString()}</strong>
            </div>
          </div>

          <div class="meta">
            <div><span>${t.account}</span><strong>${accLabel}</strong></div>
            <div><span>${t.period}</span><strong>${periodLabel}</strong></div>
            ${targetAcc ? `<div><span>${t.owner}</span><strong>${ownerLabel}</strong></div>` : ''}
          </div>

          <table>
            <thead>
              <tr>
                <th>${t.dateCol}</th>
                <th>${t.descCol}</th>
                <th>${t.typeCol}</th>
                <th style="text-align:right">${t.amountCol}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <div class="summary">
         <div class="sum-box">
           <span>${t.totalIn}</span>
           <strong style="color:#059669">+${refSym} ${formatNum(totals.totalIn, refDecimals)}</strong>
         </div>
         <div class="sum-box">
           <span>${t.totalOut}</span>
           <strong style="color:#e11d48">-${refSym} ${formatNum(totals.totalOut, refDecimals)}</strong>
         </div>
         <div class="sum-box balance">
           <span>${t.totalBalance}</span>
           <strong style="color:${totalBalance >= 0 ? '#047857' : '#e11d48'}">${refSym} ${formatNum(totalBalance, refDecimals)}</strong>
         </div>
         ${
           totalHeldBalance > 0
             ? `<div class="sum-box">
                  <span>${heldLabel}</span>
                  <strong style="color:#d97706">${refSym} ${formatNum(totalHeldBalance, refDecimals)}</strong>
                </div>`
             : ''
         }
        
          <div class="footer">${t.generatedFooter}</div>
        </body>
      </html>
    `;

    const safeAccName = (targetAcc?.name || 'All_Accounts').replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `WGen_Statement_${safeAccName}_${new Date().toISOString().slice(0, 10)}.html`;

    try {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });

      if (Capacitor.isNativePlatform()) {
        const base64data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const result = reader.result;
            resolve(
              typeof result === 'string' && result.includes(',')
                ? result.split(',')[1]
                : result
            );
          };
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });

        await Filesystem.writeFile({
          path: `Download/WGen Note/${filename}`,
          data: base64data,
          directory: Directory.ExternalStorage,
          recursive: true,
        });
        alert(`✅ Berhasil diunduh ke Download/WGen Note/${filename}`);
      } else {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (err) {
      console.error('Download statement gagal:', err);
      alert(`Gagal menyimpan file: ${err?.message || err}`);
    }
  };

  const inputClass = `border rounded-lg px-2 py-1 text-[10px] outline-none ${
    isDark
      ? 'bg-slate-950 border-slate-700 text-slate-200'
      : 'bg-gray-50 border-gray-200 text-gray-800'
  }`;

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={`border rounded-2xl p-3.5 space-y-3 transition-colors ${
        isDark
          ? 'bg-slate-900 border-slate-800'
          : 'bg-white border-gray-200 shadow-sm'
      }`}
    >
      {/* Header collapsible */}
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
        className="w-full flex items-center justify-between gap-2 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <History className={`w-4 h-4 shrink-0 ${theme?.icon || 'text-emerald-500'}`} />
          <span
            className={`text-xs font-bold truncate ${
              isDark ? 'text-white' : 'text-gray-900'
            }`}
          >
            {t.title}
          </span>
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 ${
              isDark
                ? 'bg-slate-800 text-slate-300'
                : 'bg-gray-100 text-gray-600'
            }`}
          >
            {mutations.length}
          </span>
          {cloudSynced && (
            <Cloud className="w-3 h-3 text-emerald-500 shrink-0" title={t.synced} />
          )}
          <button
            type="button"
            onClick={toggleHideHistory}
            className={`p-1 rounded-lg transition cursor-pointer ${
              isDark
                ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'
            }`}
            title={hideHistoryBalance ? t.show : t.hide}
          >
            {hideHistoryBalance ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
        <span
          className={`flex items-center gap-1 text-[11px] font-medium shrink-0 ${
            isDark ? 'text-slate-400' : 'text-gray-500'
          }`}
        >
          {expanded ? t.hide : t.show}
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </span>
      </div>

      {expanded && (
        <>
          {/* Filter per bank + Tombol Sync & Download PDF */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedAccId('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                  selectedAccId === 'all'
                    ? `bg-gradient-to-r ${theme?.btn || 'from-emerald-500 to-teal-500'} border-transparent text-white`
                    : isDark
                      ? 'bg-slate-950 border-slate-800 text-slate-400'
                      : 'bg-gray-50 border-gray-200 text-gray-600'
                }`}
              >
                {t.all}
              </button>
              {activeAccounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setSelectedAccId(acc.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                    selectedAccId === acc.id
                      ? `bg-gradient-to-r ${theme?.btn || 'from-emerald-500 to-teal-500'} border-transparent text-white`
                      : isDark
                        ? 'bg-slate-950 border-slate-800 text-slate-400'
                        : 'bg-gray-50 border-gray-200 text-gray-600'
                  }`}
                >
                  {acc.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={syncAdminLogsWithTurso}
                disabled={syncing}
                className={`inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-lg border cursor-pointer transition ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-cyan-400 hover:bg-slate-700'
                    : 'bg-cyan-50 border-cyan-200 text-cyan-700 hover:bg-cyan-100'
                }`}
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? t.syncing : t.synced}
              </button>
              <button
                type="button"
                onClick={handleDownloadPDF}
                disabled={mutations.length === 0}
                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-lg border cursor-pointer transition disabled:opacity-40 ${
                  isDark
                    ? 'bg-rose-950/60 border-rose-800 text-rose-300 hover:bg-rose-900/60'
                    : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                }`}
              >
                <FileDown className="w-3 h-3" />
                {t.downloadPdf}
              </button>
            </div>
          </div>

          {/* Filter Jenis Mutasi & Rentang Tanggal */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl border ${
              isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-gray-50/80 border-gray-200'
            }`}
          >
            <div className="flex flex-wrap items-center gap-1">
              {[
                { key: 'all', label: t.typeAll },
                { key: 'income', label: t.typeIn },
                { key: 'expense', label: t.typeOut },
                { key: 'admin_fee', label: t.typeFee },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTypeFilter(item.key)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer transition ${
                    typeFilter === item.key
                      ? 'bg-emerald-500 text-white'
                      : isDark
                        ? 'text-slate-400 hover:bg-slate-800'
                        : 'text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              {!dateFrom && !dateTo && (
                <span
                  className={`ml-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md ${
                    showAllMode
                      ? isDark
                        ? 'bg-cyan-950/60 text-cyan-300 border border-cyan-800/60'
                        : 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                      : isDark
                        ? 'bg-slate-800 text-slate-300'
                        : 'bg-gray-200/80 text-gray-600'
                  }`}
                >
                  {showAllMode ? t.badgeAll : t.badge30d}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Calendar className="w-3 h-3 text-slate-400" />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label={t.from}
                className={inputClass}
              />
              <span className="text-[10px] text-slate-400">-</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label={t.to}
                className={inputClass}
              />
              {(hasActiveFilter || showAllMode) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-0.5 text-[10px] text-rose-500 hover:underline cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  {t.resetFilter}
                </button>
              )}
            </div>
          </div>

          {/* Ringkasan Masuk & Keluar sesuai filter */}
          {mutations.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              <div
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-[10px] ${
                  isDark
                    ? 'bg-emerald-950/20 border-emerald-900/40 text-emerald-300'
                    : 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                }`}
              >
                <span>{t.totalIn}</span>
                <span className="font-mono font-bold">
                  {maskMoney(`+${refSym} ${formatNum(totals.totalIn, refDecimals)}`)}
                </span>
              </div>
              <div
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-[10px] ${
                  isDark
                    ? 'bg-rose-950/20 border-rose-900/40 text-rose-300'
                    : 'bg-rose-50/70 border-rose-200 text-rose-700'
                }`}
              >
                <span>{t.totalOut}</span>
                <span className="font-mono font-bold">
                  {maskMoney(`-${refSym} ${formatNum(totals.totalOut, refDecimals)}`)}
                </span>
              </div>
            </div>
          )}

          {/* Daftar mutasi */}
          {mutations.length === 0 ? (
            <p
              className={`text-xs text-center py-4 ${
                isDark ? 'text-slate-500' : 'text-gray-400'
              }`}
            >
              {t.empty}
            </p>
          ) : (
            <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
              {mutations.map((m) => {
                const isInc = m.kind === 'income';
                const isInit = m.kind === 'initial_balance';
                const isFee = m.kind === 'admin_fee';
                const itemCurr = m.currency || 'IDR';
                const itemDecimals = 2;
                return (
                  <div
                    key={m.id}
                    className={`flex items-start justify-between gap-2 p-2.5 rounded-xl border ${
                      isDark
                        ? 'bg-slate-950/60 border-slate-800'
                        : 'bg-gray-50 border-gray-100'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <div
                        className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${
                          isInit
                            ? 'bg-cyan-500/15 text-cyan-500'
                            : isInc
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-rose-500/15 text-rose-500'
                        }`}
                      >
                        {isInit ? (
                          <Receipt className="w-3.5 h-3.5" />
                        ) : isInc ? (
                          <TrendingUp className="w-3.5 h-3.5" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        {/* Baris 1: Judul */}
                        <div
                          className={`${getTitleSizeClass(m.title)} font-semibold leading-snug break-words ${
                            isDark ? 'text-white' : 'text-gray-900'
                          }`}
                        >
                          {m.title}
                        </div>
                        {/* Baris 2: Nama Bank + No. Rek + Pemilik (wrap, tidak kepotong) */}
                        <div
                          className={`text-[10px] leading-tight mt-0.5 break-words ${
                            isDark ? 'text-slate-300' : 'text-gray-600'
                          }`}
                        >
                          {m.subtitle}
                        </div>
                        {/* Baris 3: Rute transfer (kalau ada) + Tanggal selalu utuh */}
                        <div
                          className={`text-[9.5px] mt-0.5 flex flex-wrap items-center gap-x-1.5 ${
                            isDark ? 'text-slate-500' : 'text-gray-400'
                          }`}
                        >
                          {m.detail && <span>{m.detail}</span>}
                          {m.date && (
                            <span className="font-mono shrink-0">
                              {m.detail ? '• ' : ''}{String(m.date).slice(0, 10)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                  {(() => {
                      const prefix = isInit ? '' : isInc ? '+' : '-';
                      const amtText = maskMoney(
                        `${prefix}${getCurrencySymbolDynamic(itemCurr)} ${formatNum(m.amount, itemDecimals)}`
                      );
                      return (
                        <span
                          className={`${getAmountSizeClass(amtText)} font-bold font-mono shrink-0 pt-0.5 ${
                            isInit
                              ? isDark
                                ? 'text-cyan-300'
                                : 'text-cyan-700'
                              : isInc
                                ? isDark
                                  ? 'text-emerald-400'
                                  : 'text-emerald-600'
                                : isDark
                                  ? 'text-rose-400'
                                  : 'text-rose-600'
                          }`}
                        >
                          {amtText}
                        </span>
                      );
                    })()}            
                   </div>
                );
              })}
            </div>
          )}

          {/* Tombol See All (max 100) / Kembali ke 30 Hari */}
          {!dateFrom && !dateTo && (hasOlderOrMore || showAllMode) && (
            <button
              type="button"
              onClick={() => setShowAllMode((v) => !v)}
              className={`w-full py-2 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800/80 border-slate-700 text-cyan-300 hover:bg-slate-800'
                  : 'bg-gray-50 border-gray-200 text-cyan-700 hover:bg-gray-100'
              }`}
            >
              {showAllMode ? t.showLast30 : t.seeAll}
            </button>
          )}
        </>
      )}
    </div>
  );
}