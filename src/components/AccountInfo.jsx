  // src/components/AccountInfo.jsx
  import React, { useState, useEffect, useMemo, useCallback } from 'react';
  import {
    Plus,
    Trash2,
    Edit3,
    Power,
    Building2,
    CreditCard,
    Wallet,
    Search,
    Check,
    X,
    Copy,
    CalendarClock,
    RefreshCw,
    User,
    Globe,
    Coins,
    TrendingUp,
    TrendingDown,
    Landmark,
    ChevronDown,
    ChevronUp,
    Receipt,
    Eye, EyeOff,
    AlertCircle,
    ArrowLeftRight,
  } from 'lucide-react';
  import { BANK_LOGOS, COUNTRY_LABELS } from '../data/bankLogos';
  import { turso } from '../lib/turso';
  import { initDB } from '../lib/db';
  import { getThemeStyles } from '../Settings';
  import {
    fetchLiveExchangeRates,
    convertCurrencyDynamic,
    getCurrencySymbolDynamic,
  } from '../lib/currencyService';
  import AccountHistory from './AccountHistory';
  import BankTransferModal from './BankTransferModal';
  import MultiTotalBalance from './MultiTotalBalance';
  import MinimumBalanceGuard, {
    evaluateBalanceGuard,
    ensureGuardColumns,
    parseGuardFromRow,
    checkAdminFeeGrace,
    clearAdminFeeGrace,
  } from './MinimumBalanceGuard';
  import { canDeductAdminFeeNow } from '../lib/adminFeeGuard';

  const STORAGE_KEY_ACCOUNTS = 'wgen_accounts_v1';
  const STORAGE_KEY_ENABLED = 'wgen_show_account_info';
  const STORAGE_KEY_LIVE_CURRENCY = 'wgen_acc_live_currency';
  const STORAGE_KEY_MULTI_CURRENCY = 'wgen_acc_multi_currency';
  const STORAGE_KEY_BASE_CURRENCY = 'wgen_acc_base_currency';
  const STORAGE_KEY_ADMIN_LOGS = 'wgen_admin_fee_logs_v1';

  const CURRENCY_OPTIONS = ['IDR', 'JPY', 'USD', 'CNY', 'KRW', 'SGD', 'MYR', 'EUR', 'GBP', 'AUD', 'SAR'];

 // Helper format angka dengan titik ribuan (bisa support desimal ringan untuk mata uang asing)
  const formatNumberWithSeparator = (value, maxDecimals = 0) => {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'number' || maxDecimals > 0) {
      const num = Number(value);
      if (!Number.isFinite(num)) return '';
      return num.toLocaleString('id-ID', {
        minimumFractionDigits: 0,
        maximumFractionDigits: maxDecimals,
      });
    }
    const str = String(value);
    const isNegative = str.trim().startsWith('-');
    const cleanValue = str.replace(/\D/g, '');
    const formatted = cleanValue.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return isNegative && formatted ? `-${formatted}` : formatted;
  };

  // Izinkan input angka + koma (maks 2 digit desimal), contoh: "2000,50" -> "2000,50"
  const sanitizeDecimalInput = (raw) => {
    const cleaned = String(raw || '').replace(/[^\d,]/g, '');
    const parts = cleaned.split(',');
    if (parts.length <= 1) return parts[0];
    return `${parts[0]},${parts.slice(1).join('').slice(0, 2)}`;
  };

  // Ubah string input koma "2000,50" -> Number 2000.5
  const parseDecimalInput = (raw) => {
    const str = String(raw || '').replace(/\./g, '').replace(',', '.');
    const num = parseFloat(str);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
  };

  // Format tampilan input saat user mengetik: "2000,50" -> "2.000,50"
  const formatDecimalInputDisplay = (raw) => {
    if (raw === null || raw === undefined || raw === '') return '';
    const str = String(raw);
    const hasComma = str.includes(',');
    const [intPart, decPart = ''] = str.split(',');
    const cleanInt = intPart.replace(/\D/g, '');
    const formattedInt = cleanInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return hasComma ? `${formattedInt},${decPart.slice(0, 2)}` : formattedInt;
  };

  // Auto-kecilkan ukuran font kalau nominal panjang supaya tidak kepotong
  const getAmountSizeClass = (text, variant = 'card') => {
    const len = String(text || '').length;
    if (variant === 'hero') {
      if (len > 20) return 'text-xs sm:text-sm';
      if (len > 16) return 'text-sm sm:text-base';
      return 'text-base sm:text-lg';
    }
    if (variant === 'sub') {
      if (len > 18) return 'text-[9px]';
      if (len > 14) return 'text-[10px]';
      return 'text-xs';
    }
    // default: 'card' (saldo di tiap kartu akun)
    if (len > 20) return 'text-xs';
    if (len > 15) return 'text-sm';
    return 'text-base';
  };
  const getTodayDate = () => new Date().toISOString().split('T')[0];
  const getCurrentTime = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };

  // ================= HELPER GLOBAL =================
  export const isAccountFeatureEnabled = () => {
    try {
      return localStorage.getItem(STORAGE_KEY_ENABLED) === 'true';
    } catch {
      return false;
    }
  };

  export const getStoredAccounts = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ACCOUNTS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };

  export const getActiveAccounts = () => {
    if (!isAccountFeatureEnabled()) return [];
    return getStoredAccounts().filter((acc) => acc.active !== false);
  };

  export const getAccountById = (id) => {
    if (!id) return null;
    return getStoredAccounts().find((acc) => acc.id === id) || null;
  };

  // Auto-create table di Turso + auto-migrate kolom owner_name (aman dipanggil berulang)
  export const ensureAccountsTable = async () => {
    if (!turso) return;
    try {
      await turso.execute(`
        CREATE TABLE IF NOT EXISTS wgen_accounts (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          logo_id TEXT,
          color TEXT,
          country TEXT,
          type TEXT,
          name TEXT,
          owner_name TEXT DEFAULT '',
          number TEXT,
          balance REAL DEFAULT 0,
          currency TEXT DEFAULT 'IDR',
          admin_fee REAL DEFAULT 0,
          admin_fee_day INTEGER DEFAULT 0,
          last_admin_fee_month TEXT DEFAULT '',
          active INTEGER DEFAULT 1,
          created_at TEXT,
          updated_at TEXT
        )
      `);
      // Migrasi aman untuk tabel yang sudah terlanjur dibuat tanpa kolom owner_name & guard
      try {
        await turso.execute(`ALTER TABLE wgen_accounts ADD COLUMN owner_name TEXT DEFAULT ''`);
      } catch {
        // Abaikan jika kolom sudah ada
      }
      try {
        await turso.execute(`ALTER TABLE wgen_accounts ADD COLUMN pending_admin_fee REAL DEFAULT 0`);
      } catch {
        // Abaikan jika kolom sudah ada
      }
            try {
        await turso.execute(`ALTER TABLE wgen_accounts ADD COLUMN include_held_in_display INTEGER DEFAULT 0`);
      } catch {
        // Abaikan jika kolom sudah ada
      }
      await ensureGuardColumns(turso);
    } catch (err) {
      console.warn('Turso ensureAccountsTable skipped:', err?.message || err);
    }
  };

  // Update saldo otomatis saat add/edit/hapus transaksi (auto-konversi mata uang!)
  export const adjustAccountBalance = async (
    accountId,
    deltaAmount,
    userId = null,
    txCurrency = null,
    liveRates = null
  ) => {
    if (!accountId || !isAccountFeatureEnabled()) return 0;

    // 1. Ambil rates: prioritas parameter -> localStorage cache -> fetch live
    let activeRates =
      liveRates && Object.keys(liveRates).length > 0 ? liveRates : null;

    if (!activeRates) {
      try {
        const cached = localStorage.getItem('wgen_cached_rates');
        if (cached) activeRates = JSON.parse(cached);
      } catch {}
    }

    if (!activeRates || !activeRates.IDR || !activeRates.JPY) {
      activeRates = await fetchLiveExchangeRates().catch(() => activeRates);
    }

    const accounts = getStoredAccounts();
    let updatedAcc = null;
    let appliedDelta = 0;

    const next = accounts.map((acc) => {
      if (acc.id !== accountId) return acc;

      const rawDelta = Number(deltaAmount || 0);
      const accCurr = (acc.currency || 'IDR').toUpperCase();
      const srcCurr = String(txCurrency || accCurr).trim().toUpperCase();

      let convertedDelta = rawDelta;
      if (srcCurr !== accCurr) {
        const sign = rawDelta < 0 ? -1 : 1;
        convertedDelta =
          sign * convertCurrencyDynamic(Math.abs(rawDelta), srcCurr, accCurr, activeRates);
        if (['IDR', 'JPY', 'KRW'].includes(accCurr)) {
          convertedDelta = Math.round(convertedDelta * 100) / 100;
        }
      }

      appliedDelta = convertedDelta;
      // Jika ada transaksi pemasukan masuk ke bank ini, hentikan masa tunggu 3 menit
      if (convertedDelta > 0) {
        clearAdminFeeGrace(acc.id);
      }
      const currentBal = Number(acc.balance || 0);
      let pendingFee = Number(acc.pending_admin_fee || 0);
      let rawNext = currentBal + convertedDelta;

      let paidPendingFee = 0;
      if (convertedDelta > 0 && pendingFee > 0 && rawNext > 0) {
        paidPendingFee = Math.min(rawNext, pendingFee);
        rawNext -= paidPendingFee;
        pendingFee -= paidPendingFee;
      }

      const newBalance = rawNext < 0 ? 0 : rawNext;
      updatedAcc = {
        ...acc,
        balance: newBalance,
        pending_admin_fee: pendingFee,
        updated_at: new Date().toISOString(),
      };

      if (paidPendingFee > 0) {
        pushAdminTxToRecent({
          logId: `pending_${acc.id}_${Date.now()}`,
          accountName: acc.name,
          amount: paidPendingFee,
          currency: accCurr,
          date: getTodayDate(),
          note: `Pelunasan Admin Bank - ${acc.name}`,
          createdAt: new Date().toISOString(),
          userId,
          encryptFn: null,
        });

        // Hapus teks "Tertunda" di adminLogs jika sudah lunas
        if (pendingFee <= 0) {
          try {
            const rawLogs = localStorage.getItem(STORAGE_KEY_ADMIN_LOGS);
            const parsedLogs = rawLogs ? JSON.parse(rawLogs) : [];
            const cleaned = parsedLogs.map((l) => {
              if (l.accountId !== acc.id) return l;
              return {
                ...l,
                pendingAmount: 0,
                paidAmount: l.amount,
                note: String(l.note || '')
                  .replace(/\s*\+?\s*(Tertunda|Pending|保留中|معلق|待扣):\s*[\d.,]+/gi, '')
                  .trim(),
              };
            });
            localStorage.setItem(STORAGE_KEY_ADMIN_LOGS, JSON.stringify(cleaned));
          } catch {}
        }
      }
      return updatedAcc;
    });

    localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(next));
    window.dispatchEvent(new Event('accounts-updated'));

    if (updatedAcc && turso && userId) {
      try {
        await ensureAccountsTable();
        await turso.execute({
          sql: `UPDATE wgen_accounts SET balance = ?, pending_admin_fee = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
          args: [
            updatedAcc.balance,
            updatedAcc.pending_admin_fee || 0,
            updatedAcc.updated_at,
            updatedAcc.id,
            userId,
          ],
        });
      } catch (err) {
        console.warn('Turso adjustAccountBalance failed:', err?.message || err);
      }
    }

    return appliedDelta;
  };
  const pushAdminTxToRecent = async ({
    logId,
    accountName,
    amount,
    currency,
    date,
    note,
    createdAt,
    userId,
    encryptFn,
  }) => {
    if (!amount || amount <= 0) return;
    const txId = `tx_${logId}`;
    const txObj = {
      id: txId,
      user_id: userId || '',
      type: 'expense',
      amount: Number(amount),
      currency: currency || 'IDR',
      payment_method: accountName,
      category: 'Admin Bank',
      note: note || `Biaya Admin Bulanan - ${accountName}`,
      date: date || getTodayDate(),
      created_at: createdAt || new Date().toISOString(),
    };

    try {
      const db = await initDB();
      const existingTx = await db.get('transactions', txId).catch(() => null);
      if (!existingTx) {
        await db.put('transactions', txObj).catch(() => {});
      }
    } catch {}

    if (turso && userId) {
      const safeEnc = (v) => (encryptFn ? encryptFn(String(v)) : String(v));
      await turso
        .execute({
          sql: `INSERT OR IGNORE INTO transactions (
            id, user_id, type, amount, currency, payment_method, category, note, date, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            txId,
            userId,
            safeEnc(txObj.type),
            safeEnc(txObj.amount),
            safeEnc(txObj.currency),
            safeEnc(txObj.payment_method),
            safeEnc(txObj.category),
            safeEnc(txObj.note),
            safeEnc(txObj.date),
            safeEnc(txObj.created_at),
          ],
        })
        .catch(() => {});
    }

    window.dispatchEvent(new Event('transaction-added'));
  };
  // ================= KAMUS 5 BAHASA =================
  const TRANSLATIONS = {
    id: {
      title: 'Info Akun',
      subtitle: 'Kelola rekening bank, kartu kredit, & e-wallet',
      addAccount: 'Tambah Akun',
      editAccount: 'Edit Akun',
      save: 'Simpan',
      cancel: 'Batal',
      all: 'Semua',
      bank: 'Bank',
      cc: 'Kartu Kredit',
      ewallet: 'E-Wallet',
      country: 'Negara',
      type: 'Tipe',
      selectProvider: 'Pilih Bank / Provider',
      searchBank: 'Cari bank atau e-wallet...',
      accountName: 'Nama Akun / Bank',
      ownerName: 'Nama Pemilik Rekening',
      ownerPlaceholder: '...',
      accountNumber: 'No. Rekening / Kartu / HP',
      balance: 'Nominal / Saldo Awal',
      currency: 'Mata Uang',
      adminSection: 'Biaya Admin Bulanan (khusus akun ini)',
      adminFee: 'Biaya Admin / Bulan',
      adminDay: 'Tgl Potong (1-31)',
      adminAlreadyDeducted: 'Admin bulan ini sudah terpotong di saldo',
      adminWillDeductNow: 'Jika tidak dicentang & tgl sudah lewat, admin bulan ini akan otomatis dipotong saat disimpan.',
      adminHint: 'Tiap akun bisa beda tanggal. Ketik 0 = tanpa potongan otomatis.',
      pendingLabel: 'Pending',
      statusActive: 'Aktif',
      statusInactive: 'Nonaktif',
      empty: 'Belum ada akun tersimpan.',
      totalAccounts: 'Total Akun Aktif',
      copied: 'Tersalin',
      deleteConfirm: 'Hapus akun ini?',
      fillRequired: 'Nama akun dan no. rekening wajib diisi.',
      inputDate: 'Tgl Update Saldo',
      inputTime: 'Waktu',
      adminBadge: 'Admin',
      dayPrefix: 'Tgl',
      liveCurrency: 'Live Currency',
      liveCurrencyDesc: 'Kurs otomatis real-time',
      multiCurrency: 'Multi Currency',
      multiCurrencyDesc: 'Konversi & total gabungan',
      baseCurrency: 'Mata Uang Utama',
      syncRates: 'Sinkron Kurs',
      totalBalance: 'Estimasi Total Saldo Aktif',
      summaryTotalBalance: 'Total Saldo Akun',
      summaryIncome: 'Total Pemasukan',
      summaryExpense: 'Total Pengeluaran',
      convertedEst: 'Setara',
      rateSynced: 'Kurs tersinkron',
      rateOffline: 'Pakai kurs tersimpan',
    },
    jp: {
      title: '口座情報',
      subtitle: '銀行口座・クレジットカード・電子マネー管理',
      addAccount: '口座を追加',
      editAccount: '口座を編集',
      save: '保存',
      cancel: 'キャンセル',
      all: 'すべて',
      bank: '銀行',
      cc: 'クレジットカード',
      ewallet: '電子マネー',
      country: '国',
      type: '種類',
      selectProvider: '銀行・サービスを選択',
      searchBank: '銀行・決済を検索...',
      accountName: '口座名 / 銀行名',
      ownerName: '口座名義人',
      ownerPlaceholder: '...',
      accountNumber: '口座番号 / カード番号 / 電話',
      balance: '初期残高',
      currency: '通貨',
      adminSection: '月額手数料設定（この口座のみ）',
      adminFee: '月額手数料',
      adminDay: '引落日 (1-31)',
      adminAlreadyDeducted: '今月分の手数料は残高から引落済み',
      adminWillDeductNow: 'チェックを外し引落日を過ぎている場合、保存時に今月分が自動引落されます。',
      adminHint: '口座ごとに設定可能。0を入力 = 自動引落なし',
      pendingLabel: '保留中',
      statusActive: '有効',
      statusInactive: '無効',
      empty: '登録された口座はありません。',
      totalAccounts: '有効な口座数',
      copied: 'コピーしました',
      deleteConfirm: 'この口座を削除しますか？',
      fillRequired: '口座名と番号を入力してください。',
      inputDate: '残高更新日',
      inputTime: '時間',
      adminBadge: '手数料',
      dayPrefix: '日',
      liveCurrency: 'ライブ為替',
      liveCurrencyDesc: 'リアルタイム為替レート',
      multiCurrency: 'マルチ通貨',
      multiCurrencyDesc: '通貨換算・合計残高表示',
      baseCurrency: '基準通貨',
      syncRates: 'レート更新',
      totalBalance: '有効口座の合計残高（換算）',
      summaryTotalBalance: '口座合計残高',
      summaryIncome: '総収入',
      summaryExpense: '総支出',
      convertedEst: '換算額',
      rateSynced: '同期済み',
      rateOffline: '保存済みレート使用',
    },
    en: {
      title: 'Account Info',
      subtitle: 'Manage bank accounts, credit cards & e-wallets',
      addAccount: 'Add Account',
      editAccount: 'Edit Account',
      save: 'Save',
      cancel: 'Cancel',
      all: 'All',
      bank: 'Bank',
      cc: 'Credit Card',
      ewallet: 'E-Wallet',
      country: 'Country',
      type: 'Type',
      selectProvider: 'Select Bank / Provider',
      searchBank: 'Search bank or e-wallet...',
      accountName: 'Account / Bank Name',
      ownerName: 'Account Holder Name',
      ownerPlaceholder: '....',
      accountNumber: 'Account / Card / Phone No.',
      balance: 'Initial Balance',
      currency: 'Currency',
      adminSection: 'Monthly Admin Fee (for this account)',
      adminFee: 'Monthly Fee',
      adminDay: 'Deduction Day (1-31)',
      adminAlreadyDeducted: 'This month\'s fee is already deducted from balance',
      adminWillDeductNow: 'If unchecked and deduction day has passed, this month\'s fee will be deducted upon saving.',
      adminHint: 'Each account can have a different day. Type 0 = no auto deduction.',
      pendingLabel: 'Pending',
      statusActive: 'Active',
      statusInactive: 'Inactive',
      empty: 'No accounts saved yet.',
      totalAccounts: 'Active Accounts',
      copied: 'Copied',
      deleteConfirm: 'Delete this account?',
      fillRequired: 'Account name and number are required.',
      inputDate: 'Balance Date',
      inputTime: 'Time',
      adminBadge: 'Fee',
      dayPrefix: 'Day',
      liveCurrency: 'Live Currency',
      liveCurrencyDesc: 'Real-time exchange rates',
      multiCurrency: 'Multi Currency',
      multiCurrencyDesc: 'Convert & combined total',
      baseCurrency: 'Base Currency',
      syncRates: 'Sync Rates',
      totalBalance: 'Estimated Active Total',
      summaryTotalBalance: 'Total Account Balance',
      summaryIncome: 'Total Income',
      summaryExpense: 'Total Expense',
      convertedEst: 'Approx.',
      rateSynced: 'Rates synced',
      rateOffline: 'Using cached rates',
    },
    ar: {
      title: 'معلومات الحساب',
      subtitle: 'إدارة الحسابات البنكية وبطاقات الائتمان والمحافظ الإلكترونية',
      addAccount: 'إضافة حساب',
      editAccount: 'تعديل الحساب',
      save: 'حفظ',
      cancel: 'إلغاء',
      all: 'الكل',
      bank: 'بنك',
      cc: 'بطاقة ائتمان',
      ewallet: 'محفظة إلكترونية',
      country: 'الدولة',
      type: 'النوع',
      selectProvider: 'اختر البنك / المزود',
      searchBank: 'ابحث عن بنك أو محفظة...',
      accountName: 'اسم الحساب / البنك',
      ownerName: 'اسم صاحب الحساب',
      ownerPlaceholder: '...',
      accountNumber: 'رقم الحساب / البطاقة / الهاتف',
      balance: 'الرصيد الأولي',
      currency: 'العملة',
      adminSection: 'الرسوم الشهرية (لهذا الحساب فقط)',
      adminFee: 'الرسوم الشهرية',
      adminDay: 'يوم الخصم (1-31)',
      adminAlreadyDeducted: 'تم خصم رسوم هذا الشهر من الرصيد بالفعل',
      adminWillDeductNow: 'إذا لم يتم التحديد ومضى يوم الخصم، سيتم خصم رسوم هذا الشهر تلقائيًا عند الحفظ.',
      adminHint: 'يمكن تحديد يوم مختلف لكل حساب. 0 = بدون خصم تلقائي.',
      pendingLabel: 'معلق',
      statusActive: 'نشط',
      statusInactive: 'غير نشط',
      empty: 'لا توجد حسابات محفوظة بعد.',
      totalAccounts: 'الحسابات النشطة',
      copied: 'تم النسخ',
      deleteConfirm: 'هل تريد حذف هذا الحساب؟',
      fillRequired: 'اسم الحساب والرقم مطلوبان.',
      inputDate: 'تاريخ الرصيد',
      inputTime: 'الوقت',
      adminBadge: 'رسوم',
      dayPrefix: 'يوم',
      liveCurrency: 'أسعار الصرف المباشرة',
      liveCurrencyDesc: 'تحديث تلقائي للعملات',
      multiCurrency: 'متعدد العملات',
      multiCurrencyDesc: 'تحويل وعرض الإجمالي',
      baseCurrency: 'العملة الأساسية',
      syncRates: 'تحديث الأسعار',
      totalBalance: 'إجمالي الرصيد النشط التقديري',
      summaryTotalBalance: 'إجمالي رصيد الحسابات',
      summaryIncome: 'إجمالي الدخل',
      summaryExpense: 'إجمالي المصروفات',
      convertedEst: 'يعادل',
      rateSynced: 'تم التحديث',
      rateOffline: 'استخدام الأسعار المحفوظة',
    },
    cn: {
      title: '账户信息',
      subtitle: '管理银行账户、信用卡和电子钱包',
      addAccount: '添加账户',
      editAccount: '编辑账户',
      save: '保存',
      cancel: '取消',
      all: '全部',
      bank: '银行',
      cc: '信用卡',
      ewallet: '电子钱包',
      country: '国家',
      type: '类型',
      selectProvider: '选择银行 / 服务商',
      searchBank: '搜索银行或钱包...',
      accountName: '账户 / 银行名称',
      ownerName: '账户持有人姓名',
      ownerPlaceholder: '...',
      accountNumber: '账号 / 卡号 / 手机号',
      balance: '初始余额',
      currency: '货币',
      adminSection: '月管理费（仅限此账户）',
      adminFee: '月管理费',
      adminDay: '扣款日 (1-31)',
      adminAlreadyDeducted: '本月管理费已从余额中扣除',
      adminWillDeductNow: '若未勾选且已过扣款日，保存时将自动扣除本月管理费。',
      adminHint: '每个账户可设置不同日期，输入 0 = 不自动扣款。',
      pendingLabel: '待扣',
      statusActive: '启用',
      statusInactive: '停用',
      empty: '暂无保存的账户。',
      totalAccounts: '启用账户数',
      copied: '已复制',
      deleteConfirm: '确定删除此账户吗？',
      fillRequired: '请填写账户名称和号码。',
      inputDate: '余额日期',
      inputTime: '时间',
      adminBadge: '管理费',
      dayPrefix: '日',
      liveCurrency: '实时汇率',
      liveCurrencyDesc: '自动同步实时汇率',
      multiCurrency: '多币种',
      multiCurrencyDesc: '换算与合并总余额',
      baseCurrency: '基础货币',
      syncRates: '同步汇率',
      totalBalance: '有效账户预计总余额',
      summaryTotalBalance: '账户总余额',
      summaryIncome: '总收入',
      summaryExpense: '总支出',
      convertedEst: '约合',
      rateSynced: '汇率已同步',
      rateOffline: '使用缓存汇率',
    },
  };

  export default function AccountInfo({
    lang = 'id',
    language,
    userId = null,
    currentTheme,
    encryptFn = null,
    decryptFn = null,
    onAccountsChange,
    transactions = null,
  }) {
    const isDark =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark');

    const theme =
      currentTheme && typeof currentTheme === 'object' && currentTheme.btn
        ? currentTheme
        : getThemeStyles(
            (typeof currentTheme === 'string' && currentTheme !== 'dark' && currentTheme !== 'light'
              ? currentTheme
              : localStorage.getItem('wgen_theme')) || 'emerald'
          );
    const activeLang = language || lang || 'id';
    const safeLang = TRANSLATIONS[activeLang] ? activeLang : 'id';
    const t = TRANSLATIONS[safeLang];
    const isRTL = safeLang === 'ar';

    const [accounts, setAccounts] = useState(getStoredAccounts);
    const [showCards, setShowCards] = useState(true);

    // <-- taruh di sini
    const [hideAccountBalance, setHideAccountBalance] = useState(() => {
      try {
        return localStorage.getItem('wgen_hide_account_balance') === 'true';
      } catch {
        return false;
      }
    });

    const toggleHideAccount = () => {
      setHideAccountBalance((prev) => {
        const next = !prev;
        try {
          localStorage.setItem('wgen_hide_account_balance', String(next));
        } catch {}
        return next;
      });
    };

    const maskMoney = (text) => (hideAccountBalance ? '••••••' : text);
    const [adminLogs, setAdminLogs] = useState(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_ADMIN_LOGS);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    });

    useEffect(() => {
      try {
        localStorage.setItem(STORAGE_KEY_ADMIN_LOGS, JSON.stringify(adminLogs));
      } catch {}
    }, [adminLogs]);

    // Hapus 1 log potongan admin & kembalikan saldonya ke akun terkait
    const deleteAdminLog = async (logId) => {
      const target = adminLogs.find((l) => l.id === logId);
      if (!target) return;
      setAdminLogs((prev) => prev.filter((l) => l.id !== logId));
      await adjustAccountBalance(target.accountId, Number(target.amount || 0), userId, target.currency);
      if (turso && userId) {
        await turso
          .execute({
            sql: `DELETE FROM wgen_admin_fee_logs WHERE id = ? AND user_id = ?`,
            args: [logId, userId],
          })
          .catch(() => {});
      }
    };
    const [dbTransactions, setDbTransactions] = useState([]);
    const [filterType, setFilterType] = useState('all');
    const [showModal, setShowModal] = useState(false);
    const [showTransferModal, setShowTransferModal] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [copiedId, setCopiedId] = useState(null);

    // Toggle Live Currency & Multi Currency
    const [liveCurrencyEnabled, setLiveCurrencyEnabled] = useState(() => {
      try {
        return localStorage.getItem(STORAGE_KEY_LIVE_CURRENCY) === 'true';
      } catch {
        return false;
      }
    });
    const [multiCurrencyEnabled, setMultiCurrencyEnabled] = useState(() => {
      try {
        return localStorage.getItem(STORAGE_KEY_MULTI_CURRENCY) === 'true';
      } catch {
        return false;
      }
    });
  const [baseCurrency, setBaseCurrency] = useState(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY_BASE_CURRENCY);
        return CURRENCY_OPTIONS.includes(saved) ? saved : 'IDR';
      } catch {
        return 'IDR';
      }
    });

    const [liveRates, setLiveRates] = useState(() => {
      try {
        const raw = localStorage.getItem('wgen_cached_rates');
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    });
    const [syncingRates, setSyncingRates] = useState(false);
    const [rateStatus, setRateStatus] = useState('');

    // Form state
    const [country, setCountry] = useState('ID');
    const [bankSearch, setBankSearch] = useState('');
    const [selectedLogoId, setSelectedLogoId] = useState('');
    const [formType, setFormType] = useState('bank');
    const [name, setName] = useState('');
    const [ownerName, setOwnerName] = useState('');
    const [number, setNumber] = useState('');
    const [balance, setBalance] = useState('');
    const [currency, setCurrency] = useState('IDR');
    const [adminFee, setAdminFee] = useState('0');
    const [adminFeeDay, setAdminFeeDay] = useState('0');
    const [adminFeeDeductedThisMonth, setAdminFeeDeductedThisMonth] = useState(false);
    const [skipPenaltyThisMonth, setSkipPenaltyThisMonth] = useState(false);
    const [guardMode, setGuardMode] = useState('off'); // 'off' | 'warn_only' | 'active'
    const [minBalance, setMinBalance] = useState('0');
    const [penaltyFee, setPenaltyFee] = useState('0');
    const [failedAdminPenalty, setFailedAdminPenalty] = useState('0');
    const [includeHeldInDisplay, setIncludeHeldInDisplay] = useState(false); // false = gaya BCA, true = gaya BRI
    const [inputDate, setInputDate] = useState(getTodayDate());
    const [inputTime, setInputTime] = useState(getCurrentTime());
    const [errorMsg, setErrorMsg] = useState('');
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [toast, setToast] = useState(null); // { msg, type: 'success' | 'error' }

    const showToast = useCallback((msg, type = 'success') => {
      setToast({ msg, type });
      setTimeout(() => setToast(null), 2600);
    }, []);

    useEffect(() => {
    let mounted = true;

    const loadTx = async () => {
      let rows = [];

      // 1. Coba ambil langsung dari Turso dulu
      if (turso && userId) {
        try {
          const res = await turso.execute({
            sql: `SELECT * FROM transactions WHERE user_id = ?`,
            args: [userId],
          })
          if (res?.rows?.length) {
            rows = res.rows;
          }
        } catch (err) {
          console.warn('AccountInfo Turso tx failed:', err?.message || err);
        }
      }

      // 2. Fallback ke IndexedDB kalau offline / Turso kosong
      if (rows.length === 0) {
        try {
          const db = await initDB();
          const all = await db.getAll('transactions');
          if (Array.isArray(all)) {
            rows = userId ? all.filter((tx) => !tx.user_id || tx.user_id === userId) : all;
          }
        } catch (err) {
          console.warn('AccountInfo IndexedDB tx failed:', err?.message || err);
        }
      }

      // 3. Decrypt jika terenkripsi E2EE (Enc:V1:...)
      const decoded = rows.map((tx) => {
        const safeDec = (v) => {
          if (typeof v === 'string' && v.startsWith('Enc:V1:') && decryptFn) {
            try { return decryptFn(v); } catch { return v; }
          }
          return v;
        };
        return {
          ...tx,
          id: tx.id,
          type: safeDec(tx.type),
          amount: Number(String(safeDec(tx.amount) ?? 0).replace(/[^\d.-]/g, '')) || 0,
          currency: safeDec(tx.currency) || 'IDR',
          payment_method: safeDec(tx.payment_method) || '',
          category: safeDec(tx.category) || '',
          note: safeDec(tx.note) || '',
          date: safeDec(tx.date || tx.created_at || tx.createdAt || ''),
          created_at: safeDec(tx.created_at || tx.createdAt || ''),
        }; 
      });

    
      if (mounted) setDbTransactions(decoded);
    };

    loadTx();
    window.addEventListener('transaction-added', loadTx);
    window.addEventListener('wgen-data-synced', loadTx);
    window.addEventListener('accounts-updated', loadTx);
    return () => {
      mounted = false;
      window.removeEventListener('transaction-added', loadTx);
      window.removeEventListener('wgen-data-synced', loadTx);
      window.removeEventListener('accounts-updated', loadTx);
    };
  }, [userId, decryptFn]);
    // Sinkronisasi kurs live dari currencyService.js
    const syncLiveRates = useCallback(async () => {
      setSyncingRates(true);
      try {
        const fetched = await fetchLiveExchangeRates();
        if (fetched && Object.keys(fetched).length > 0) {
          setLiveRates(fetched);
          setRateStatus('synced');
        } else {
          setRateStatus('offline');
        }
      } catch {
        setRateStatus('offline');
      } finally {
        setSyncingRates(false);
      }
    }, []);


    // Simpan preferensi Live Currency / Multi Currency & auto-sync
    useEffect(() => {
      try {
        localStorage.setItem(STORAGE_KEY_LIVE_CURRENCY, String(liveCurrencyEnabled));
      } catch {}
      if (liveCurrencyEnabled) {
        syncLiveRates();
      }
    }, [liveCurrencyEnabled, syncLiveRates]);

    useEffect(() => {
      try {
        localStorage.setItem(STORAGE_KEY_MULTI_CURRENCY, String(multiCurrencyEnabled));
      } catch {}
      if (multiCurrencyEnabled && !liveRates) {
        syncLiveRates();
      }
    }, [multiCurrencyEnabled, liveRates, syncLiveRates]);

    useEffect(() => {
      try {
        localStorage.setItem(STORAGE_KEY_BASE_CURRENCY, baseCurrency);
      } catch {}
    }, [baseCurrency]);

    // Auto-potong biaya admin bank bulanan (1x per bulan per akun sesuai tanggal masing-masing)
    // + Backfill log otomatis jika saldo sudah terpotong sebelumnya tapi belum masuk adminLogs
    const applyMonthlyAdminFees = useCallback(async (list) => {
      const now = new Date();
      const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      let changed = false;
      const newLogs = [];
      const updated = list.map((acc) => {
        const fee = Number(acc.admin_fee || 0);
        const day = Number(acc.admin_fee_day || 0);
        if (acc.active === false || fee <= 0 || day < 1 || day > 31) return acc;

        // Pengaman jadwal universal: hanya potong pada tgl `day` jam 09:00:00 - 23:59:59 waktu lokal
        const timeGuard = canDeductAdminFeeNow({
          feeDay: day,
          lastDeductedMonth: acc.last_admin_fee_month,
          startHour: 9,
          endHour: 23,
          now,
        });

        if (!timeGuard.allowed) return acc;

        // Cek apakah sudah ada transaksi pemasukan ke akun ini
        const accNameLower = String(acc.name || '').trim().toLowerCase();
        const hasIncomeToAcc = (Array.isArray(transactions) && transactions.length > 0
          ? transactions
          : dbTransactions
        ).some((tx) => {
          if (!tx) return false;
          const typeStr = String(tx.type || '').toLowerCase().trim();
          const isInc = typeStr === 'income' || typeStr === 'pemasukan';
          const pm = String(tx.payment_method || tx.paymentMethod || '').toLowerCase();
          return isInc && accNameLower && pm.includes(accNameLower);
        });

       // Masa tunggu maksimal 3 menit sebelum sistem memotong otomatis
        const grace = checkAdminFeeGrace(acc.id, hasIncomeToAcc);
        if (!grace.canDeduct) {
          // Tetap tampilkan di Account History sebagai Pending (saldo BELUM dipotong)
          const pendingDateStr = `${currentMonth}-${String(day).padStart(2, '0')}`;
          const waitMins = Math.ceil((grace.remainingMs || 0) / 60000);
          newLogs.push({
            id: `fee_${acc.id}_${currentMonth}`,
            accountId: acc.id,
            accountName: acc.name,
            amount: fee,
            paidAmount: 0,
            pendingAmount: fee,
            currency: acc.currency || 'IDR',
            date: pendingDateStr,
            note: `${t.pendingLabel}: ${formatNumberWithSeparator(fee)} (${waitMins}m)`,
            createdAt: now.toISOString(),
          });
          return acc; // Saldo & last_admin_fee_month belum diubah
        }

        const bal = Number(acc.balance || 0);
        const existingPending = Number(acc.pending_admin_fee || 0);
        const guard = evaluateBalanceGuard(acc);
        changed = true;

        // Kasus 1: Bulan ini belum dipotong & tanggal sudah sampai/lewat -> potong saldo + catat log
        const dateStr = timeGuard.dateKey;
        const accCurr = acc.currency || 'IDR';
        let remainingBal = Math.max(0, bal);
        let nextPending = existingPending;

        // 1. Potong & catat Biaya Admin Bank (TERPISAH)
        const paidAdmin = Math.min(remainingBal, fee);
        const pendingAdmin = fee - paidAdmin;
        remainingBal -= paidAdmin;
        nextPending += pendingAdmin;

        newLogs.push({
          id: `fee_${acc.id}_${currentMonth}`,
          accountId: acc.id,
          accountName: acc.name,
          amount: fee,
          paidAmount: paidAdmin,
          pendingAmount: pendingAdmin,
          currency: accCurr,
          date: dateStr,
          note:
            pendingAdmin > 0
              ? `${t.pendingLabel}: ${formatNumberWithSeparator(pendingAdmin)}`
              : '',
          createdAt: now.toISOString(),
        });

        if (paidAdmin > 0) {
          pushAdminTxToRecent({
            logId: `fee_${acc.id}_${currentMonth}`,
            accountName: acc.name,
            amount: paidAdmin,
            currency: accCurr,
            date: dateStr,
            note: `Biaya Admin Bulanan - ${acc.name}`,
            createdAt: now.toISOString(),
            userId,
            encryptFn,
          });
        }

       const skipPenalty = acc.skip_penalty_month === currentMonth;

        // 2. Potong & catat Penalti < Min (TERPISAH)
        if (!skipPenalty && acc.guard_mode && acc.guard_mode !== 'off' && guard.isBelowMin && Number(acc.penalty_fee) > 0) {          const penAmt = Number(acc.penalty_fee);
          const paidPen = Math.min(remainingBal, penAmt);
          const pendingPen = penAmt - paidPen;
          remainingBal -= paidPen;
          nextPending += pendingPen;

          newLogs.push({
            id: `pen_min_${acc.id}_${currentMonth}`,
            accountId: acc.id,
            accountName: acc.name,
            title: safeLang === 'id' ? 'Penalti Saldo < Minimum' : safeLang === 'jp' ? '最低残高未満手数料' : safeLang === 'ar' ? 'غرامة انخفاض الرصيد' : safeLang === 'cn' ? '低于最低余额罚金' : 'Fall-Below Penalty Fee',
            feeType: 'penalty',
            amount: penAmt,
            paidAmount: paidPen,
            pendingAmount: pendingPen,
            currency: accCurr,
            date: dateStr,
            note:
              pendingPen > 0
                ? `${t.pendingLabel}: ${formatNumberWithSeparator(pendingPen)}`
                : '',
            createdAt: now.toISOString(),
          });

          if (paidPen > 0) {
            pushAdminTxToRecent({
              logId: `pen_min_${acc.id}_${currentMonth}`,
              accountName: acc.name,
              amount: paidPen,
              currency: accCurr,
              date: dateStr,
              note: `Penalti Saldo < Minimum - ${acc.name}`,
              createdAt: now.toISOString(),
              userId,
              encryptFn,
            });
          }
        }

        // 3. Potong & catat Denda Gagal Admin (TERPISAH)
        if (!skipPenalty && acc.guard_mode && acc.guard_mode !== 'off' && guard.cannotCoverAdmin && Number(acc.failed_admin_penalty) > 0) {
          const failAmt = Number(acc.failed_admin_penalty);
          const paidFail = Math.min(remainingBal, failAmt);
          const pendingFail = failAmt - paidFail;
          remainingBal -= paidFail;
          nextPending += pendingFail;

          newLogs.push({
            id: `pen_fail_${acc.id}_${currentMonth}`,
            accountId: acc.id,
            accountName: acc.name,
            title: safeLang === 'id' ? 'Denda Gagal Potong Admin' : safeLang === 'jp' ? '引落失敗違約金' : safeLang === 'ar' ? 'غرامة فشل خصم الرسوم' : safeLang === 'cn' ? '扣费失败滞纳金' : 'Failed Admin Late Fee',
            feeType: 'penalty',
            amount: failAmt,
            paidAmount: paidFail,
            pendingAmount: pendingFail,
            currency: accCurr,
            date: dateStr,
            note:
              pendingFail > 0
                ? `${t.pendingLabel}: ${formatNumberWithSeparator(pendingFail)}`
                : '',
            createdAt: now.toISOString(),
          });

          if (paidFail > 0) {
            pushAdminTxToRecent({
              logId: `pen_fail_${acc.id}_${currentMonth}`,
              accountName: acc.name,
              amount: paidFail,
              currency: accCurr,
              date: dateStr,
              note: `Denda Gagal Potong Admin - ${acc.name}`,
              createdAt: now.toISOString(),
              userId,
              encryptFn,
            });
          }
        }

        return {
          ...acc,
          balance: Math.max(0, remainingBal),
          pending_admin_fee: nextPending,
          last_admin_fee_month: currentMonth,
          updated_at: now.toISOString(),
        };
      
      });

     if (newLogs.length > 0) {
        setAdminLogs((prev) => {
          const map = new Map();
          prev.forEach((item) => {
            if (item?.id) map.set(item.id, item);
          });
          newLogs.forEach((item) => {
            if (item?.id) map.set(item.id, item); // timpa log lama (misal yg masih Pending 3m)
          });
          return Array.from(map.values()).sort((a, b) =>
            String(b.date || '').localeCompare(String(a.date || ''))
          );
        });
      }
      if (changed) {
        localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(updated));
        setAccounts(updated);
        if (turso && userId) {
          await ensureAccountsTable();
          for (const acc of updated) {
            if (acc.last_admin_fee_month === currentMonth) {
              await turso
                .execute({
                  sql: `UPDATE wgen_accounts SET balance = ?, pending_admin_fee = ?, last_admin_fee_month = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
                  args: [
                    acc.balance,
                    acc.pending_admin_fee || 0,
                    acc.last_admin_fee_month,
                    acc.updated_at,
                    acc.id,
                    userId,
                  ],
                })
                .catch(() => {});
            }
          }
        }
      }
     return updated;
    }, [userId, encryptFn, transactions, dbTransactions, safeLang, t.pendingLabel]);
    
    // Sync awal dari Turso
    useEffect(() => {
      let mounted = true;
      const syncFromTurso = async () => {
        const localList = getStoredAccounts();
        await applyMonthlyAdminFees(localList);

        if (!turso || !userId) return;
        try {
          await ensureAccountsTable();
          const res = await turso.execute({
            sql: `SELECT * FROM wgen_accounts WHERE user_id = ? ORDER BY created_at DESC`,
            args: [userId],
          });
          if (!mounted || !res?.rows) return;
          if (res.rows.length > 0) {
            const decoded = res.rows.map((r) => {
              const rawName = r.name || '';
              const rawOwner = r.owner_name || '';
              const rawNumber = r.number || '';
              const logoObj = BANK_LOGOS.find((b) => b.id === r.logo_id);
              return {
                id: r.id,
                logoId: r.logo_id || null,
                logo: logoObj ? logoObj.logo : null,
                color: r.color || '#10b981',
                country: r.country || 'ID',
                type: r.type || 'bank',
                name: decryptFn ? decryptFn(rawName) : rawName,
                ownerName: decryptFn ? decryptFn(rawOwner) : rawOwner,
                number: decryptFn ? decryptFn(rawNumber) : rawNumber,
                balance: Number(r.balance || 0),
                currency: r.currency || 'IDR',
                admin_fee: Number(r.admin_fee || 0),
                admin_fee_day: Number(r.admin_fee_day || 0),
                pending_admin_fee: Number(r.pending_admin_fee || 0),
               ...parseGuardFromRow(r),
               include_held_in_display: Number(r.include_held_in_display) === 1,
                skip_penalty_month: r.skip_penalty_month || '',
                last_admin_fee_month: r.last_admin_fee_month || '',
                active: Number(r.active) !== 0,
                created_at: r.created_at || new Date().toISOString(),
                updated_at: r.updated_at || new Date().toISOString(),
              };
            });
            localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(decoded));
            setAccounts(decoded);
            await applyMonthlyAdminFees(decoded);
          }
        } catch (err) {
          console.warn('Turso syncFromTurso skipped:', err?.message || err);
        }
      };
      syncFromTurso();
      return () => {
        mounted = false;
      };
    }, [userId, decryptFn, applyMonthlyAdminFees]);

    useEffect(() => {
      const onUpdated = () => setAccounts(getStoredAccounts());
      window.addEventListener('accounts-updated', onUpdated);
      return () => window.removeEventListener('accounts-updated', onUpdated);
    }, []);

    useEffect(() => {
      localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(accounts));
      if (onAccountsChange) onAccountsChange(accounts);
    }, [accounts, onAccountsChange]);

    const filteredBanks = useMemo(() => {
      return BANK_LOGOS.filter((b) => {
        const matchCountry = b.country === country;
        const matchQuery =
          !bankSearch.trim() ||
          b.name.toLowerCase().includes(bankSearch.toLowerCase()) ||
          b.code.toLowerCase().includes(bankSearch.toLowerCase());
        return matchCountry && matchQuery;
      });
    }, [country, bankSearch]);

    const visibleAccounts = useMemo(() => {
      if (filterType === 'all') return accounts;
      return accounts.filter((a) => a.type === filterType);
    }, [accounts, filterType]);

    // Hitung total saldo gabungan (aktif) saat Multi Currency nyala
    const totalConvertedBalance = useMemo(() => {
      if (!multiCurrencyEnabled) return 0;
      return accounts
        .filter((a) => a.active !== false)
        .reduce((sum, acc) => {
          const amt = Number(acc.balance || 0);
          const converted = convertCurrencyDynamic(amt, acc.currency || 'IDR', baseCurrency, liveRates);
          return sum + (Number.isFinite(converted) ? converted : 0);
        }, 0);
    }, [accounts, multiCurrencyEnabled, baseCurrency, liveRates]);
    // Ambil data transaksi dari prop atau fallback localStorage
  const sourceTransactions = useMemo(() => {
    if (Array.isArray(transactions) && transactions.length > 0) return transactions;
    return dbTransactions;
  }, [transactions, dbTransactions]); // Hitung Total Saldo Semua Akun Aktif, Total Pemasukan, dan Total Pengeluaran
    const accountSummary = useMemo(() => {
      const activeAccounts = accounts.filter((a) => a.active !== false);
      const activeIds = new Set(activeAccounts.map((a) => a.id));

      const totalBalance = activeAccounts.reduce((sum, acc) => {
        const amt = Number(acc.balance || 0);
        const accCurr = (acc.currency || 'IDR').toUpperCase();
        const targetCurr = (baseCurrency || 'IDR').toUpperCase();
        if (accCurr !== targetCurr) {
          const converted = convertCurrencyDynamic(amt, accCurr, targetCurr, liveRates);
          return sum + (Number.isFinite(converted) ? converted : 0);
        }
        return sum + amt;
      }, 0);

      let totalIncome = 0;
      let totalExpense = 0;

    const activeNames = activeAccounts
        .map((a) => String(a.name || '').trim().toLowerCase())
        .filter(Boolean);
  console.log('ACTIVE ACCOUNTS:', activeNames);
  console.log('TX PAYMENT METHODS:', sourceTransactions.map((x) => ({
    type: x.type,
    amount: x.amount,
    pm: x.payment_method || x.paymentMethod
  })));
      sourceTransactions.forEach((item) => {
        if (!item) return;

        const pm = String(item.payment_method || item.paymentMethod || '')
          .trim()
          .toLowerCase();

        // Lewati transaksi Cash murni (bukan Cash - WD dari akun bank)
        if (!pm || pm === 'cash') return;

        // Cocokkan hanya jika payment_method terhubung dengan salah satu akun aktif
        const isLinkedToActive = activeNames.some(
          (accName) =>
            pm === accName ||
            pm === `cash - wd: ${accName}` ||
            pm.includes(accName) ||
            accName.includes(pm)
        );

        if (!isLinkedToActive) return;

        const rawAmt = parseFloat(item.amount || item.nominal || item.total) || 0;
        if (!Number.isFinite(rawAmt) || rawAmt === 0) return;

        const amt = convertCurrencyDynamic(
          Math.abs(rawAmt),
          item.currency || baseCurrency,
          baseCurrency,
          liveRates
        );

        const typeStr = String(item.type || '').toLowerCase().trim();
        const isIncome = typeStr === 'income' || typeStr === 'pemasukan';
        if (isIncome) totalIncome += amt;
        else totalExpense += amt;
      });
        return { totalBalance, totalIncome, totalExpense };
    }, [accounts, sourceTransactions, multiCurrencyEnabled, baseCurrency, liveRates]);

    const summaryDecimals = useMemo(() => {
      try {
        const opts = new Intl.NumberFormat('en', {
          style: 'currency',
          currency: baseCurrency,
        }).resolvedOptions();
        return Math.max(2, opts.maximumFractionDigits ?? 2);
      } catch {
        return 2;
      }
    }, [baseCurrency]);

    const openAddModal = () => {   
      setEditingId(null);
      setCountry('ID');
      setBankSearch('');
      setSelectedLogoId('');
      setFormType('bank');
      setName('');
      setOwnerName('');
      setNumber('');
      setBalance('');
      setCurrency(baseCurrency || 'IDR');
      setAdminFee('0');
      setAdminFeeDay('0');
     setAdminFeeDeductedThisMonth(false);
      setSkipPenaltyThisMonth(false);
      setGuardMode('off');
      setMinBalance('0');
      setIncludeHeldInDisplay(false);
      setPenaltyFee('0');
      setFailedAdminPenalty('0');
      setInputDate(getTodayDate());
      setInputTime(getCurrentTime());
      setErrorMsg('');
      setShowModal(true);
    };

      const openEditModal = (acc) => {
      setEditingId(acc.id);
      setCountry(acc.country || 'ID');
      setBankSearch('');
      setSelectedLogoId(acc.logoId || '');
      setFormType(acc.type || 'bank');
      setName(acc.name || '');
      setOwnerName(acc.ownerName || '');
      setNumber(acc.number || '');
      const rawBal = Number(acc.balance ?? 0);
      const safeBal = Math.round(rawBal * 100) / 100;
      setBalance(String(safeBal).replace('.', ','));
      setCurrency(acc.currency || 'IDR');
      const rawFee = Number(acc.admin_fee ?? 0);
      setAdminFee(String(Math.round(rawFee * 100) / 100).replace('.', ','));
      setAdminFeeDay(String(acc.admin_fee_day ?? '0'));
      setIncludeHeldInDisplay(Boolean(acc.include_held_in_display));
      setGuardMode(acc.guard_mode || 'off');
      const thisMonth = new Date().toISOString().slice(0, 7);
      setSkipPenaltyThisMonth(acc.skip_penalty_month === thisMonth);
      setMinBalance(String(acc.min_balance ?? '0'));
      setPenaltyFee(String(acc.penalty_fee ?? '0'));
      setFailedAdminPenalty(String(acc.failed_admin_penalty ?? '0'));

      // Cek apakah bulan ini sudah ditandai terpotong
      const now = new Date();
      const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      setAdminFeeDeductedThisMonth(acc.last_admin_fee_month === currentMonth);

      if (acc.created_at) {
        const d = new Date(acc.created_at);
        if (!isNaN(d.getTime())) {
          setInputDate(d.toISOString().split('T')[0]);
          setInputTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
        } else {
          setInputDate(getTodayDate());
          setInputTime(getCurrentTime());
        }
      } else {
        setInputDate(getTodayDate());
        setInputTime(getCurrentTime());
      }

      setErrorMsg('');
      setShowModal(true);
    };
    const handleSelectBank = (bank) => {
      setSelectedLogoId(bank.id);
      if (bank.type) setFormType(bank.type);
      setName(bank.name);
      if (bank.currency) setCurrency(bank.currency);
    };
    const handleSave = async (e) => {
      e.preventDefault();
      if (!name.trim() || !number.trim()) {
        setErrorMsg(t.fillRequired);
        const targetId = !name.trim() ? 'wgen-acc-name-input' : 'wgen-acc-number-input';
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
        return;
      }
      const cleanMinBalance = Number(String(minBalance).replace(/\D/g, '')) || 0;
      const cleanPenaltyFee = Number(String(penaltyFee).replace(/\D/g, '')) || 0;
      const cleanFailPenalty = Number(String(failedAdminPenalty).replace(/\D/g, '')) || 0;
      const nowIso = new Date().toISOString();
      const chosenDateObj = new Date(`${inputDate || getTodayDate()}T${inputTime || '00:00'}:00`);
      const createdAtIso = !isNaN(chosenDateObj.getTime()) ? chosenDateObj.toISOString() : nowIso;

      const chosenBank = BANK_LOGOS.find((b) => b.id === selectedLogoId);
      const existing = editingId ? accounts.find((a) => a.id === editingId) : null;

      const cleanBalance = parseDecimalInput(balance);
      const cleanAdminFee = parseDecimalInput(adminFee);
      const cleanAdminDay = Math.min(31, Math.max(0, Number(String(adminFeeDay).replace(/\D/g, '')) || 0));

      const now = new Date();
      const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  // Jika checkbox dicentang -> kunci bulan ini (potong mulai bulan depan)
      // Jika TIDAK dicentang -> pertahankan status lama jika memang sudah pernah terpotong bulan ini (biar tidak kepotong 2x),
      // kecuali memang belum pernah terpotong bulan ini.
      const alreadyDeductedInDb = existing && existing.last_admin_fee_month === currentMonth;
      const lastAdminMonth = adminFeeDeductedThisMonth
        ? currentMonth
        : alreadyDeductedInDb
          ? currentMonth
          : '';
      const payload = {
        id: editingId || `acc_${Date.now()}`,
        logoId: selectedLogoId || null,
        logo: chosenBank ? chosenBank.logo : null,
        color: chosenBank ? chosenBank.color : '#10b981',
        country,
        type: formType,
        name: name.trim(),
        ownerName: ownerName.trim(),
        number: number.trim(),
        balance: cleanBalance,
        currency,
        admin_fee: cleanAdminFee,
        admin_fee_day: cleanAdminDay,
        pending_admin_fee: existing ? Number(existing.pending_admin_fee || 0) : 0,
        guard_mode: guardMode,
        min_balance: guardMode === 'off' ? 0 : cleanMinBalance,
        include_held_in_display: includeHeldInDisplay ? 1 : 0,
        penalty_fee: guardMode === 'off' ? 0 : cleanPenaltyFee,
        skip_penalty_month: skipPenaltyThisMonth ? new Date().toISOString().slice(0, 7) : '',
        failed_admin_penalty: guardMode === 'off' ? 0 : cleanFailPenalty,
        last_admin_fee_month: lastAdminMonth,
        active: existing ? existing.active !== false : true,
        created_at: createdAtIso,
        updated_at: nowIso,
      };

      // Jika checkbox "Jangan potong penalti / denda bulan ini" dicentang saat edit,
      // otomatis batalkan log penalti bulan ini yang terlanjur tercatat & refund saldonya.
      if (editingId && skipPenaltyThisMonth) {
        const penIds = [
          `pen_min_${payload.id}_${currentMonth}`,
          `pen_fail_${payload.id}_${currentMonth}`,
        ];
        const toRefund = adminLogs.filter((l) => penIds.includes(l.id));
        if (toRefund.length > 0) {
          const totalPaidRefund = toRefund.reduce(
            (s, l) => s + Number(l.paidAmount ?? l.amount ?? 0),
            0
          );
          const totalPendingRefund = toRefund.reduce(
            (s, l) => s + Number(l.pendingAmount || 0),
            0
          );

          payload.balance = Number(payload.balance || 0) + totalPaidRefund;
          payload.pending_admin_fee = Math.max(
            0,
            Number(payload.pending_admin_fee || 0) - totalPendingRefund
          );

          setAdminLogs((prev) => prev.filter((l) => !penIds.includes(l.id)));

          if (turso && userId) {
            for (const pid of penIds) {
              turso
                .execute({
                  sql: `DELETE FROM wgen_admin_fee_logs WHERE id = ? AND user_id = ?`,
                  args: [pid, userId],
                })
                .catch(() => {});
              turso
                .execute({
                  sql: `DELETE FROM transactions WHERE id = ? AND user_id = ?`,
                  args: [`tx_${pid}`, userId],
                })
                .catch(() => {});
            }
          }

          try {
            const db = await initDB();
            for (const pid of penIds) {
              await db.delete('transactions', `tx_${pid}`).catch(() => {});
            }
          } catch {}

          window.dispatchEvent(new Event('transaction-added'));
        }
      }

      const nextList = editingId
        ? accounts.map((a) => (a.id === editingId ? payload : a))
        : [payload, ...accounts];
      setAccounts(nextList);
      setShowModal(false);

      // Catat / update baris Saldo Awal di Account History (pakai prefix fee_init_ biar aman dari router Turso)
      const initLogId = `fee_init_${payload.id}`;
      const initDateStr = inputDate || getTodayDate();
      const initLog = {
        id: initLogId,
        accountId: payload.id,
        accountName: payload.name,
        feeType: 'initial_balance',
        title:
          safeLang === 'id'
            ? 'Saldo Awal'
            : safeLang === 'jp'
              ? '初期残高'
              : safeLang === 'ar'
                ? 'الرصيد الافتتاحي'
                : safeLang === 'cn'
                  ? '初始余额'
                  : 'Initial Balance',
        amount: cleanBalance,
        currency: payload.currency,
        date: initDateStr,
        note: '',
        createdAt: payload.created_at,
      };
      setAdminLogs((prev) => {
        const exists = prev.some((l) => l.id === initLogId);
        if (exists) {
          return prev.map((l) => (l.id === initLogId ? { ...l, ...initLog } : l));
        }
        return [initLog, ...prev];
      });
      if (turso && userId) {
        try {
          await ensureAccountsTable();
          const storedName = encryptFn ? encryptFn(payload.name) : payload.name;
          const storedOwner = encryptFn ? encryptFn(payload.ownerName) : payload.ownerName;
          const storedNumber = encryptFn ? encryptFn(payload.number) : payload.number;
         await turso.execute({
            sql: `INSERT OR REPLACE INTO wgen_accounts (
              id, user_id, logo_id, color, country, type, name, owner_name, number, balance, currency,
              admin_fee, admin_fee_day, pending_admin_fee, guard_mode, min_balance, include_held_in_display, penalty_fee, failed_admin_penalty,
              skip_penalty_month, last_admin_fee_month, active, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
              payload.id,
              userId,
              payload.logoId,
              payload.color,
              payload.country,
              payload.type,
              storedName,
              storedOwner,
              storedNumber,
              payload.balance,
              payload.currency,
              payload.admin_fee,
              payload.admin_fee_day,
              payload.pending_admin_fee,
              payload.guard_mode,
              payload.min_balance,
              payload.include_held_in_display,
              payload.penalty_fee,
              payload.failed_admin_penalty,
              payload.skip_penalty_month,
              payload.last_admin_fee_month,
              payload.active ? 1 : 0,
              payload.created_at,
              payload.updated_at,
            ],
          });
        } catch (err) {
          console.warn('Turso save account failed:', err?.message || err);
        }
      }

    // Langsung cek & potong admin bulan ini HANYA jika belum pernah terpotong bulan ini
      if (!adminFeeDeductedThisMonth && !alreadyDeductedInDb && cleanAdminFee > 0 && cleanAdminDay > 0) {
        await applyMonthlyAdminFees(nextList);
      }
    };
    const toggleAccountActive = async (id) => {
      const next = accounts.map((a) =>
        a.id === id ? { ...a, active: a.active === false, updated_at: new Date().toISOString() } : a
      );
      setAccounts(next);
      const target = next.find((a) => a.id === id);
      if (turso && userId && target) {
        await ensureAccountsTable();
        await turso
          .execute({
            sql: `UPDATE wgen_accounts SET active = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
            args: [target.active ? 1 : 0, target.updated_at, id, userId],
          })
          .catch(() => {});
      }
    };

    const deleteAccount = (id) => {
      setConfirmDeleteId(id);
    };

    const confirmDeleteAccount = async () => {
      const id = confirmDeleteId;
      if (!id) return;
      setConfirmDeleteId(null);
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      if (turso && userId) {
        await turso
          .execute({ sql: `DELETE FROM wgen_accounts WHERE id = ? AND user_id = ?`, args: [id, userId] })
          .catch(() => {});
      }
      showToast(t.deleteConfirm.replace('?', '') + ' ✓', 'success');
    };

    const handleCopy = (id, num) => {
      navigator.clipboard?.writeText(num);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    };

    const formatDateTime = (iso) => {
      if (!iso) return '-';
      const d = new Date(iso);
      return d.toLocaleString(safeLang === 'jp' ? 'ja-JP' : safeLang === 'cn' ? 'zh-CN' : safeLang, {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    };

    const activeCount = accounts.filter((a) => a.active !== false).length;

    const getTypeIcon = (type) => {
      if (type === 'cc') return <CreditCard className={`w-4 h-4 ${theme.icon}`} />;
      if (type === 'ewallet') return <Wallet className={`w-4 h-4 ${theme.icon}`} />;
      return <Building2 className={`w-4 h-4 ${theme.icon}`} />;
    };

    const inputClass = `w-full border rounded-xl px-3 py-2 text-xs transition-colors outline-none ${
      isDark
        ? 'bg-slate-950 border-slate-700 text-white focus:border-emerald-500'
        : 'bg-gray-50 border-gray-300 text-gray-900 focus:border-emerald-600'
    }`;

    const labelClass = `text-xs block mb-1 ${isDark ? 'text-slate-400' : 'text-gray-500'}`;

    return (
      <div dir={isRTL ? 'rtl' : 'ltr'} className={`w-full max-w-4xl mx-auto p-3 space-y-4 transition-colors ${isDark ? 'text-slate-100' : 'text-gray-900'}`}>
        {/* Header */}
        <div className={`border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-colors ${isDark ? 'bg-slate-900 border-emerald-900/60' : 'bg-white border-gray-200 shadow-sm'}`}>
          <div>
            <h2 className={`text-lg font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-gray-900'}`}>
              <Building2 className={`w-5 h-5 ${theme.icon}`} />
              <span className={`bg-gradient-to-r ${theme.gradText} bg-clip-text text-transparent`}>
                {t.title}
              </span>
            </h2>
            <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>{t.subtitle}</p>
          </div>

        <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTransferModal(true)}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-emerald-400 hover:bg-slate-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4" />
              {safeLang === 'id' ? 'Transfer' : safeLang === 'jp' ? '振替' : 'Transfer'}
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className={`flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r ${theme.btn} text-white transition cursor-pointer shadow-sm`}
            >
              <Plus className="w-4 h-4" />
              {t.addAccount}
            </button>
          </div>
        </div>
      {/* Ringkasan Total Saldo, Pemasukan & Pengeluaran (Compact) */}
  <div
    className={`border rounded-2xl p-3 transition-colors flex flex-col gap-2 ${
      isDark
        ? 'bg-slate-900 border-emerald-900/60'
        : 'bg-white border-emerald-200 shadow-sm'
    }`}
  >
  {/* Baris Atas: Total Saldo */}
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <span className={`text-[10px] font-semibold uppercase tracking-wide ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
          {t.summaryTotalBalance}
        </span>
        {(() => {
          const heroText = `${getCurrencySymbolDynamic(baseCurrency)} ${formatNumberWithSeparator(
           accountSummary.totalBalance,
            summaryDecimals
          )}`;
          const shownHero = maskMoney(heroText);
          return (
            <div className={`${getAmountSizeClass(shownHero, 'hero')} font-bold font-mono truncate ${isDark ? 'text-cyan-300' : 'text-cyan-700'}`}>
              {shownHero}
            </div>
          );
        })()}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={toggleHideAccount}
          className={`p-2 rounded-xl transition cursor-pointer ${
            isDark
              ? 'bg-slate-800 text-slate-300 hover:text-white'
              : 'bg-gray-100 text-gray-500 hover:text-gray-900'
          }`}
          title={hideAccountBalance ? 'Tampilkan Saldo' : 'Sembunyikan Saldo'}
        >
          {hideAccountBalance ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
        <div className={`p-2 rounded-xl ${isDark ? 'bg-emerald-950/60' : 'bg-emerald-50'}`}>
          <Landmark className={`w-4 h-4 ${theme.icon}`} />
        </div>
      </div>
    </div>
    {/* Baris Bawah: Income & Expense berdampingan */}
    <div className={`grid grid-cols-2 gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-emerald-100'}`}>
      <div className="flex items-center gap-1.5 min-w-0">
        <TrendingUp className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
        <div className="min-w-0">
        {/* Income */}
          {(() => {
            const incText = `+${getCurrencySymbolDynamic(baseCurrency)} ${formatNumberWithSeparator(
              accountSummary.totalIncome,
              summaryDecimals
            )}`;
            const shownInc = maskMoney(incText);
            return (
              <span className={`${getAmountSizeClass(shownInc, 'sub')} font-bold font-mono truncate block mt-0.5 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`}>
                {shownInc}
              </span>
            );
          })()}
        </div>
      </div>

      <div className="flex items-center gap-1.5 min-w-0">
        <TrendingDown className="w-3.5 h-3.5 text-rose-500 shrink-0" />
        <div className="min-w-0">
          {/* Expense */}
          {(() => {
            const expText = `-${getCurrencySymbolDynamic(baseCurrency)} ${formatNumberWithSeparator(
              accountSummary.totalExpense,
              summaryDecimals
            )}`;
            const shownExp = maskMoney(expText);
            return (
              <span className={`${getAmountSizeClass(shownExp, 'sub')} font-bold font-mono truncate block mt-0.5 ${isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                {shownExp}
              </span>
            );
          })()}
        </div>
      </div>
    </div>
  </div>
      <MultiTotalBalance
          accounts={accounts}
          transactions={sourceTransactions}
          mainCurrency={baseCurrency}
          lang={safeLang}
          isDark={isDark}
          theme={theme}
          convertAmount={(amount, fromCurr, toCurr) =>
            convertCurrencyDynamic(amount, fromCurr, toCurr, liveRates)
          }
        />
        {/* Panel Toggle Live Currency & Multi Currency */}
        <div className={`border rounded-2xl p-3.5 space-y-3 transition-colors ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-gray-200 shadow-sm'}`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Toggle Live Currency */}
            <div className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center gap-2 min-w-0">
                <Globe className={`w-4 h-4 shrink-0 ${theme.icon}`} />
                <div className="min-w-0">
                  <div className={`text-xs font-semibold truncate ${isDark ? 'text-white' : 'text-gray-900'}`}>{t.liveCurrency}</div>
                  <div className={`text-[10px] truncate ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>{t.liveCurrencyDesc}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveCurrencyEnabled((v) => !v)}
                className={`w-10 h-5 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                  liveCurrencyEnabled ? 'bg-emerald-500' : isDark ? 'bg-slate-700' : 'bg-gray-300'
                }`}
                aria-label={t.liveCurrency}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    liveCurrencyEnabled ? (isRTL ? 'left-0.5' : 'right-0.5') : isRTL ? 'right-0.5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Toggle Multi Currency */}
            <div className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-gray-50 border-gray-200'}`}>
              <div className="flex items-center gap-2 min-w-0">
                <Coins className={`w-4 h-4 shrink-0 ${theme.icon}`} />
                <div className="min-w-0">
                  <div className={`text-xs font-semibold truncate ${isDark ? 'text-white' : 'text-gray-900'}`}>{t.multiCurrency}</div>
                  <div className={`text-[10px] truncate ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>{t.multiCurrencyDesc}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMultiCurrencyEnabled((v) => !v)}
                className={`w-10 h-5 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                  multiCurrencyEnabled ? 'bg-emerald-500' : isDark ? 'bg-slate-700' : 'bg-gray-300'
                }`}
                aria-label={t.multiCurrency}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                    multiCurrencyEnabled ? (isRTL ? 'left-0.5' : 'right-0.5') : isRTL ? 'right-0.5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Bar Konversi & Sync Kurs saat salah satu toggle aktif */}
          {(liveCurrencyEnabled || multiCurrencyEnabled) && (
            <div className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-gray-100'}`}>
              <div className="flex items-center gap-2">
                <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>{t.baseCurrency}:</span>
                <select
                  value={baseCurrency}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBaseCurrency(val);
                    try {
                      localStorage.setItem(STORAGE_KEY_BASE_CURRENCY, val);
                    } catch {}
                  }}
                  className={`text-xs border rounded-lg px-2 py-1 outline-none ${
                    isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-gray-50 border-gray-300 text-gray-900'
                  }`}
                > 
                  {CURRENCY_OPTIONS.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={syncLiveRates}
                  disabled={syncingRates}
                  className={`inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg border cursor-pointer transition ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-emerald-400 hover:bg-slate-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  <RefreshCw className={`w-3 h-3 ${syncingRates ? 'animate-spin' : ''}`} />
                  {t.syncRates}
                </button>
                {rateStatus && (
                  <span className={`text-[10px] ${rateStatus === 'synced' ? 'text-emerald-500' : 'text-amber-500'}`}>
                    {rateStatus === 'synced' ? t.rateSynced : t.rateOffline}
                  </span>
                )}
              </div>

              {multiCurrencyEnabled && (
                <div className="text-right min-w-0">
                  <span className={`text-[10px] block ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                    {t.totalBalance}
                  </span>
                  {(() => {
                    const totalText = `${getCurrencySymbolDynamic(baseCurrency)} ${formatNumberWithSeparator(
                      totalConvertedBalance,
                      baseCurrency === 'IDR' || baseCurrency === 'JPY' || baseCurrency === 'KRW' ? 0 : 2
                    )}`;
                    const shown = maskMoney(totalText);
                    return (
                      <span
                        className={`${getAmountSizeClass(shown, 'card')} font-bold font-mono whitespace-nowrap ${
                          isDark ? 'text-emerald-400' : 'text-emerald-700'
                        }`}
                      >
                        {shown}
                      </span>
                    );
                  })()}
                </div>
              )}        
            </div>
          )}
        </div>
        <AccountHistory
          accounts={accounts}
          transactions={sourceTransactions}
          adminLogs={adminLogs}
          onAdminLogsSynced={setAdminLogs}
          userId={userId}
          encryptFn={encryptFn}
          decryptFn={decryptFn}
          multiCurrencyEnabled={multiCurrencyEnabled}
          baseCurrency={baseCurrency}
          liveRates={liveRates}
          lang={safeLang}
          isDark={isDark}
          theme={theme}
        />
        {/* Filter Tabs */}
  <div className="flex flex-wrap items-center justify-between gap-2">
    <div className="flex flex-wrap gap-1.5">
      {[
        { key: 'all', label: t.all },
        { key: 'bank', label: t.bank },
        { key: 'cc', label: t.cc },
        { key: 'ewallet', label: t.ewallet },
      ].map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={() => setFilterType(tab.key)}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
            filterType === tab.key
              ? `bg-gradient-to-r ${theme.btn} border-transparent text-white shadow-sm`
              : isDark
                ? 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                : 'bg-white border-gray-200 text-gray-600 hover:text-gray-900'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>

    <button
      type="button"
      onClick={() => setShowCards((v) => !v)}
      className={`inline-flex items-center gap-1 text-xs cursor-pointer ${
        isDark ? 'text-slate-400 hover:text-white' : 'text-gray-500 hover:text-gray-900'
      }`}
    >
      {t.totalAccounts}: <strong className={theme.icon}>{activeCount}</strong>
      {showCards ? (
        <ChevronUp className="w-3.5 h-3.5" />
      ) : (
        <ChevronDown className="w-3.5 h-3.5" />
      )}
    </button>
  </div>
        {/* List Akun */}
        {showCards && (
          visibleAccounts.length === 0 ? (
            <div className={`border rounded-2xl p-8 text-center text-sm ${isDark ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-gray-200 text-gray-500'}`}>
              {t.empty}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visibleAccounts.map((acc) => {
                const isActive = acc.active !== false;
                const showConverted =
                  multiCurrencyEnabled &&
                  acc.currency &&
                  acc.currency !== baseCurrency &&
                  Number(acc.balance || 0) > 0;
                const convertedVal = showConverted
                  ? convertCurrencyDynamic(Number(acc.balance || 0), acc.currency, baseCurrency, liveRates)
                  : 0;

                return (
                <div
                  key={acc.id}
                  className={`border rounded-2xl p-4 flex flex-col gap-3 transition ${
                    isDark ? 'bg-slate-900' : 'bg-white shadow-sm'
                  } ${
                    isActive
                      ? theme.activeRing
                      : isDark ? 'border-slate-800 opacity-60' : 'border-gray-200 opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {acc.logo ? (
                        <img src={acc.logo} alt={acc.name} className="w-11 h-11 rounded-xl shrink-0" />
                      ) : (
                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${isDark ? 'bg-slate-800' : 'bg-gray-100'}`}>
                          {getTypeIcon(acc.type)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className={`font-semibold text-sm truncate ${isDark ? 'text-white' : 'text-gray-900'}`}>{acc.name}</h3>
                        {acc.ownerName && (
                          <div className={`flex items-center gap-1 text-[11px] truncate ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                            <User className="w-3 h-3 shrink-0" />
                            <span className="truncate">{acc.ownerName}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className={`text-[11px] font-mono truncate ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>{acc.number}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(acc.id, acc.number)}
                            className={`cursor-pointer ${isDark ? 'text-slate-500 hover:text-cyan-400' : 'text-gray-400 hover:text-cyan-600'}`}
                            title={t.copied}
                          >
                            {copiedId === acc.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                        isActive
                          ? `${theme.activeRing} ${theme.icon}`
                          : isDark
                            ? 'bg-slate-800 border-slate-700 text-slate-400'
                            : 'bg-gray-100 border-gray-200 text-gray-500'
                      }`}
                    >
                      {isActive ? t.statusActive : t.statusInactive}
                    </span>
                  </div>
                        
                {/* Tanggal Update Saldo, Info Admin & Guard (per akun) */}
                  <div className={`flex flex-col gap-1.5 text-[10px] ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className={`w-3 h-3 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
                        {t.inputDate}: {formatDateTime(acc.created_at)}
                      </span>
                      {Number(acc.admin_fee) > 0 && Number(acc.admin_fee_day) > 0 && (
                        <span className={`px-1.5 py-0.5 rounded border ${isDark ? 'bg-cyan-950/70 border-cyan-800 text-cyan-300' : 'bg-cyan-50 border-cyan-200 text-cyan-700'}`}>
                         {t.adminBadge}: {acc.currency} {formatNumberWithSeparator(acc.admin_fee, 2)} ({t.dayPrefix} {acc.admin_fee_day})
                        </span>
                      )}
                    </div>

                    {/* Status Minimum Balance Guard */}
                    {acc.guard_mode && acc.guard_mode !== 'off' && (() => {
                      const g = evaluateBalanceGuard(acc);
                      const isDanger = g?.status === 'below_min' || g?.status === 'cannot_pay_admin';
                      return (
                        <div
                          className={`flex flex-wrap items-center justify-between gap-1.5 px-2 py-1 rounded-lg border text-[10px] font-medium ${
                            isDanger
                              ? isDark
                                ? 'bg-rose-950/50 border-rose-800/80 text-rose-300'
                                : 'bg-rose-50 border-rose-200 text-rose-700'
                              : isDark
                                ? 'bg-amber-950/40 border-amber-800/70 text-amber-300'
                                : 'bg-amber-50 border-amber-200 text-amber-700'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            {safeLang === 'id' ? 'Min Saldo' : safeLang === 'jp' ? '最低残高' : 'Min Balance'}:{' '}
                            <strong className="font-mono">
                              {acc.currency} {formatNumberWithSeparator(acc.min_balance || 0)}
                            </strong>
                          </span>

                          {Number(acc.penalty_fee) > 0 && (
                            <span className="font-mono">
                              {safeLang === 'id' ? 'Denda' : safeLang === 'jp' ? '違約金' : 'Penalty'}:{' '}
                              {acc.currency} {formatNumberWithSeparator(acc.penalty_fee)}
                            </span>
                          )}

                          {Number(acc.failed_admin_penalty) > 0 && (
                            <span className="font-mono">
                              {safeLang === 'id' ? 'Gagal Admin' : safeLang === 'jp' ? '手数料失敗' : 'Fail Admin'}:{' '}
                              {acc.currency} {formatNumberWithSeparator(acc.failed_admin_penalty)}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className={`flex items-center justify-between gap-2 pt-2 border-t ${isDark ? 'border-slate-800' : 'border-gray-100'}`}>
                    <div className="min-w-0 flex-1">
                      <span className={`text-[10px] uppercase tracking-wider block ${isDark ? 'text-slate-500' : 'text-gray-400'}`}>
                        {t.balance}
                      </span>
                      {(() => {
                        const rawBal = Number(acc.balance || 0);
                        const minBal = acc.guard_mode !== 'off' ? Number(acc.min_balance || 0) : 0;
                        const isBriMode = Boolean(acc.include_held_in_display) && minBal > 0;
                        const availableBal = isBriMode ? Math.max(0, rawBal - minBal) : rawBal;

                        const balText = `${acc.currency} ${formatNumberWithSeparator(rawBal, 2)}`;
                        const shownBal = maskMoney(balText);
                        const convText = `${getCurrencySymbolDynamic(baseCurrency)} ${formatNumberWithSeparator(
                          convertedVal,
                          baseCurrency === 'IDR' || baseCurrency === 'JPY' || baseCurrency === 'KRW' ? 0 : 2
                        )}`;
                        const shownConv = maskMoney(`≈ ${t.convertedEst} ${convText}`);
                        return (
                          <>
                            <span
                              className={`${getAmountSizeClass(shownBal, 'card')} font-bold font-mono block leading-tight break-all sm:break-normal ${
                                isDark ? 'text-cyan-300' : 'text-cyan-700'
                              }`}
                            >
                              {shownBal}
                            </span>
                            {isBriMode && (
                              <span
                                className={`text-[10px] font-mono block ${
                                  isDark ? 'text-slate-400' : 'text-gray-500'
                                }`}
                              >
                                {maskMoney(
                                  `${safeLang === 'id' ? 'Bisa dipakai' : safeLang === 'jp' ? '利用可能' : 'Available'}: ${acc.currency} ${formatNumberWithSeparator(availableBal)}`
                                )}
                              </span>
                            )}
                            {showConverted && (
                              <span
                                className={`${getAmountSizeClass(shownConv, 'sub')} font-mono block truncate ${
                                  isDark ? 'text-emerald-400/90' : 'text-emerald-600'
                                }`}
                              >
                                {shownConv}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => toggleAccountActive(acc.id)}
                        className={`p-2 rounded-lg cursor-pointer ${isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-gray-100 hover:bg-gray-200 text-gray-600'}`}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(acc)}
                        className={`p-2 rounded-lg cursor-pointer ${isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-300' : 'bg-gray-100 hover:bg-gray-200 text-gray-600'}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAccount(acc.id)}
                        className={`p-2 rounded-lg cursor-pointer ${isDark ? 'bg-slate-800 hover:bg-red-950 text-red-400' : 'bg-rose-50 hover:bg-rose-100 text-rose-500'}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
          })}
            </div>
          )
        )}
        {/* Modal Tambah / Edit */}
        {showModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 pb-24 sm:pb-4">
            <form
              onSubmit={handleSave}
              className={`w-full max-w-lg border rounded-2xl p-5 space-y-4 max-h-[82vh] overflow-y-auto shadow-xl ${
                isDark ? 'bg-slate-900 border-emerald-900/70 text-slate-100' : 'bg-white border-gray-200 text-gray-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>
                  {editingId ? t.editAccount : t.addAccount}
                </h3>
              </div>
              {errorMsg && (
                <div className={`text-xs border rounded-lg px-3 py-2 ${isDark ? 'text-red-300 bg-red-950/60 border-red-800' : 'text-red-700 bg-red-50 border-red-200'}`}>
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>{t.country}</label>
                  <select value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass}>
                    {Object.keys(COUNTRY_LABELS).map((code) => (
                      <option key={code} value={code}>
                        {COUNTRY_LABELS[code][safeLang]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>{t.type}</label>
                  <select value={formType} onChange={(e) => setFormType(e.target.value)} className={inputClass}>
                    <option value="bank">{t.bank}</option>
                    <option value="cc">{t.cc}</option>
                    <option value="ewallet">{t.ewallet}</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className={labelClass}>{t.selectProvider}</label>
                <div className="relative">
                  <Search className={`w-3.5 h-3.5 absolute top-2.5 left-3 ${isDark ? 'text-slate-500' : 'text-gray-400'}`} />
                  <input
                    type="text"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder={t.searchBank}
                    className={`${inputClass} pl-8`}
                  />
                </div>
                <div className={`grid grid-cols-4 gap-2 max-h-36 overflow-y-auto p-1.5 border rounded-xl ${isDark ? 'bg-slate-950 border-slate-800' : 'bg-gray-100 border-gray-200'}`}>
                  {filteredBanks.map((bank) => (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => handleSelectBank(bank)}
                      className={`flex flex-col items-center gap-1 p-1.5 rounded-lg border text-center transition cursor-pointer ${
                        selectedLogoId === bank.id
                          ? `${theme.activeRing} ring-1`
                          : isDark ? 'bg-slate-900 border-slate-800 hover:border-slate-600' : 'bg-white border-gray-200 hover:border-emerald-400'
                      }`}
                    >
                      <img src={bank.logo} alt={bank.name} className="w-8 h-8 rounded-lg" />
                      <span className={`text-[10px] line-clamp-1 ${isDark ? 'text-slate-200' : 'text-gray-700'}`}>{bank.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelClass}>
                  {t.accountName} <span className="text-rose-500 font-bold">*</span>
                </label>
                <input
                  id="wgen-acc-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  className={`${inputClass} text-sm ${
                    errorMsg && !name.trim() ? '!border-rose-500 ring-2 ring-rose-500/30' : ''
                  }`}
                />
              </div>

              <div>
                <label className={labelClass}>{t.ownerName}</label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder={t.ownerPlaceholder}
                  className={`${inputClass} text-sm`}
                />
              </div>

            <div>
                <label className={labelClass}>
                  {t.accountNumber} <span className="text-rose-500 font-bold">*</span>
                </label>
                <input
                  id="wgen-acc-number-input"
                  type="text"
                  value={number}
                  onChange={(e) => {
                    setNumber(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  className={`${inputClass} text-sm font-mono ${
                    errorMsg && !number.trim() ? '!border-rose-500 ring-2 ring-rose-500/30' : ''
                  }`}
                />
              </div>

              {/* Tanggal & Waktu Update Saldo Awal */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>{t.inputDate}</label>
                  <input type="date" value={inputDate} onChange={(e) => setInputDate(e.target.value)} className={`${inputClass} cursor-pointer`} />
                </div>
                <div>
                  <label className={labelClass}>{t.inputTime}</label>
                  <input type="time" value={inputTime} onChange={(e) => setInputTime(e.target.value)} className={`${inputClass} cursor-pointer`} />
                </div>
              </div>

              {/* Saldo dengan bantuan titik ribuan */}
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className={labelClass}>{t.balance}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formatDecimalInputDisplay(balance)}
                    onChange={(e) => setBalance(sanitizeDecimalInput(e.target.value))}
                    placeholder="0"
                    className={`${inputClass} text-sm font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>{t.currency}</label>
                  <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={`${inputClass} text-sm`}>
                    {CURRENCY_OPTIONS.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Biaya Admin Bulanan khusus untuk akun ini saja */}
              <div className={`border rounded-xl p-3 space-y-2 ${isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-gray-50 border-gray-200'}`}>
                <span className={`text-[11px] font-semibold block ${theme.icon}`}>
                  {t.adminSection}
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>{t.adminFee}</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={formatDecimalInputDisplay(adminFee)}
                      onChange={(e) => setAdminFee(sanitizeDecimalInput(e.target.value))}
                      placeholder="0"
                      className={`${inputClass} text-sm font-mono`}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>{t.adminDay}</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={2}
                      value={adminFeeDay}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '');
                        if (!digits) {
                          setAdminFeeDay('');
                          return;
                        }
                        setAdminFeeDay(String(Math.min(31, Number(digits))));
                      }}
                      placeholder="0"
                      className={`${inputClass} text-sm font-mono`}
                    />
                  </div>
                </div>

              {/* Checkbox Pengaman: Sudah terpotong bulan ini atau belum */}
                <label
                  className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                    isDark
                      ? 'bg-slate-900 border-slate-700 hover:border-emerald-600'
                      : 'bg-white border-gray-200 hover:border-emerald-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={adminFeeDeductedThisMonth}
                    onChange={(e) => setAdminFeeDeductedThisMonth(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                  />
                  <div className="min-w-0">
                    <span className={`text-[11px] font-semibold block ${isDark ? 'text-slate-100' : 'text-gray-800'}`}>
                      {t.adminAlreadyDeducted}
                    </span>
                    <span className={`text-[10px] block leading-snug ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                      {t.adminWillDeductNow}
                    </span>
                  </div>
                </label>

                <span className={`text-[10px] block ${isDark ? 'text-slate-500' : 'text-gray-400'}`}>{t.adminHint}</span>
              </div>

              {/* Pindahkan ke sini: di luar kotak Biaya Admin Bulanan */}
              <MinimumBalanceGuard
                guardMode={guardMode}
                setGuardMode={setGuardMode}
                minBalance={minBalance}
                setMinBalance={setMinBalance}
                includeHeldInDisplay={includeHeldInDisplay}
                setIncludeHeldInDisplay={setIncludeHeldInDisplay}
                penaltyFee={penaltyFee}
                setPenaltyFee={setPenaltyFee}
                failedAdminPenalty={failedAdminPenalty}
                setFailedAdminPenalty={setFailedAdminPenalty}
                skipInitialAdmin={skipPenaltyThisMonth}
                setSkipInitialAdmin={setSkipPenaltyThisMonth}
                currentBalance={balance}
                adminFee={adminFee}
                currency={currency}
                lang={safeLang}
                isDark={isDark}
                theme={theme}
              />
            <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    isDark ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r ${theme.btn} text-white cursor-pointer shadow-sm`}
                >
                  {t.save}
                </button>
              </div>
            </form>
          </div>
          
        )}
        {/* Custom Confirm Delete Modal (sesuai desain App.jsx) */}
        {confirmDeleteId && (
          <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-5">
            <div
              className={`w-full max-w-[310px] rounded-[28px] px-6 py-7 text-center shadow-2xl transition-colors ${
                isDark
                  ? 'bg-slate-900 border border-slate-800 text-slate-100'
                  : 'bg-white text-gray-900'
              }`}
            >
              {/* Ikon (!) tengah */}
              <div
                className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center mb-4 ${
                  isDark ? 'bg-rose-500/15 text-rose-400' : 'bg-rose-50 text-rose-500'
                }`}
              >
                <AlertCircle className="w-7 h-7 stroke-[2.2]" />
              </div>

              {/* Judul */}
              <h4 className={`text-base font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-gray-900'}`}>
                WGen Note
              </h4>

              {/* Pesan */}
              <p className={`text-xs mt-1.5 leading-relaxed ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                {t.deleteConfirm}
              </p>

              {/* Tombol 2 kolom 50:50 */}
              <div className="grid grid-cols-2 gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className={`py-3 rounded-2xl text-xs font-bold transition cursor-pointer ${
                    isDark
                      ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteAccount}
                  className="py-3 rounded-2xl text-xs font-bold bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-400 hover:to-red-500 text-white shadow-md shadow-rose-500/25 transition cursor-pointer"
                >
                  {safeLang === 'id' ? 'Oke' : 'OK'}
                </button>
              </div>
            </div>
          </div>
        )}

        <BankTransferModal
          isOpen={showTransferModal}
          onClose={() => setShowTransferModal(false)}
          accounts={accounts}
          userId={userId}
          liveRates={liveRates}
          encryptFn={encryptFn}
          lang={safeLang}
          isDark={isDark}
          theme={theme}
          onTransferComplete={({ accounts: nextAcc, newFeeLog }) => {
            setAccounts(nextAcc);
            if (newFeeLog) setAdminLogs((prev) => [newFeeLog, ...prev]);
          }}
        />
      </div>
    );
  }
