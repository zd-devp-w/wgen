// src/components/BankTransferModal.jsx
import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeftRight,
  X,
  AlertCircle,
  Zap,
  Globe,
} from 'lucide-react';
import { turso } from '../lib/turso';
import { initDB } from '../lib/db';
import {
  convertCurrencyDynamic,
  getCurrencySymbolDynamic,
} from '../lib/currencyService';

// ================= ATURAN TRANSFER PER NEGARA (5 BAHASA) =================
const TRANSFER_METHODS = {
  ID: [
    {
      id: 'bifast',
      label: 'BI-Fast',
      fee: 2500,
      desc: {
        id: 'Real-time 24/7',
        jp: 'リアルタイム 24時間',
        en: 'Real-time 24/7',
        ar: 'فوري 24/7',
        cn: '实时到账 24/7',
      },
    },
    {
      id: 'online',
      label: 'Online Transfer',
      fee: 6500,
      desc: {
        id: 'Real-time',
        jp: 'リアルタイム',
        en: 'Real-time',
        ar: 'فوري',
        cn: '实时到账',
      },
    },
    {
      id: 'skn',
      label: 'SKN / LLG',
      fee: 2900,
      desc: {
        id: '1 Hari Kerja',
        jp: '1営業日',
        en: '1 Business Day',
        ar: 'يوم عمل واحد',
        cn: '1个工作日',
      },
    },
    {
      id: 'rtgs',
      label: 'RTGS',
      fee: 25000,
      desc: {
        id: 'Nominal Besar',
        jp: '大口送金',
        en: 'High Value',
        ar: 'مبالغ كبيرة',
        cn: '大额转账',
      },
    },
  ],
  JP: [
    {
      id: 'zengin_same',
      label: 'Furikomi (Sesama/Net)',
      fee: 0,
      desc: {
        id: 'Gratis / Instan',
        jp: '無料 / 即時',
        en: 'Free / Instant',
        ar: 'مجاني / فوري',
        cn: '免费 / 即时',
      },
    },
    {
      id: 'zengin_std',
      label: 'Zengin System (振込)',
      fee: 220,
      desc: {
        id: 'Instan (Antar Bank)',
        jp: '即時（他行宛）',
        en: 'Instant (Interbank)',
        ar: 'فوري (بين البنوك)',
        cn: '即时（跨行）',
      },
    },
  ],
  US: [
    {
      id: 'ach',
      label: 'ACH / Zelle',
      fee: 0,
      desc: {
        id: 'Gratis (1-3 Hari / Instan)',
        jp: '無料（1〜3日 / 即時）',
        en: 'Free (1-3 Days / Instant)',
        ar: 'مجاني (1-3 أيام / فوري)',
        cn: '免费（1-3天 / 即时）',
      },
    },
    {
      id: 'fedwire',
      label: 'Wire Transfer (Fedwire)',
      fee: 25,
      desc: {
        id: 'Hari yang Sama',
        jp: '当日中',
        en: 'Same Day',
        ar: 'في نفس اليوم',
        cn: '当日到账',
      },
    },
  ],
  CN: [
    {
      id: 'cnaps',
      label: 'CNAPS / Super Net',
      fee: 0,
      desc: {
        id: 'Real-time',
        jp: 'リアルタイム',
        en: 'Real-time',
        ar: 'فوري',
        cn: '实时到账',
      },
    },
    {
      id: 'wallet_cn',
      label: 'Alipay / WeChat Pay',
      fee: 0,
      desc: {
        id: 'Instan',
        jp: '即時',
        en: 'Instant',
        ar: 'فوري',
        cn: '即时到账',
      },
    },
  ],
  KR: [
    {
      id: 'kftc',
      label: 'Open Banking / KFTC',
      fee: 500,
      desc: {
        id: 'Real-time',
        jp: 'リアルタイム',
        en: 'Real-time',
        ar: 'فوري',
        cn: '实时到账',
      },
    },
    {
      id: 'kr_free',
      label: 'Free Transfer (Internet Bank)',
      fee: 0,
      desc: {
        id: 'Gratis',
        jp: '無料',
        en: 'Free',
        ar: 'مجاني',
        cn: '免费',
      },
    },
  ],
  SG: [
    {
      id: 'fast',
      label: 'FAST / PayNow',
      fee: 0,
      desc: {
        id: 'Real-time 24/7',
        jp: 'リアルタイム 24時間',
        en: 'Real-time 24/7',
        ar: 'فوري 24/7',
        cn: '实时到账 24/7',
      },
    },
    {
      id: 'meps',
      label: 'MEPS',
      fee: 20,
      desc: {
        id: 'Nominal Besar',
        jp: '大口送金',
        en: 'High Value',
        ar: 'مبالغ كبيرة',
        cn: '大额转账',
      },
    },
  ],
  MY: [
    {
      id: 'duitnow',
      label: 'DuitNow Instant',
      fee: 0,
      desc: {
        id: 'Real-time 24/7',
        jp: 'リアルタイム 24時間',
        en: 'Real-time 24/7',
        ar: 'فوري 24/7',
        cn: '实时到账 24/7',
      },
    },
    {
      id: 'ibg',
      label: 'IBG (Interbank GIRO)',
      fee: 0.1,
      desc: {
        id: 'Hari Kerja Berikutnya',
        jp: '翌営業日',
        en: 'Next Business Day',
        ar: 'يوم العمل التالي',
        cn: '次日工作日',
      },
    },
    {
      id: 'rentas',
      label: 'RENTAS',
      fee: 5,
      desc: {
        id: 'Nominal Besar',
        jp: '大口送金',
        en: 'High Value',
        ar: 'مبالغ كبيرة',
        cn: '大额转账',
      },
    },
  ],
  INTL: [
    {
      id: 'swift',
      label: 'SWIFT / International Wire',
      fee: 0,
      desc: {
        id: 'Lintas Negara / Beda Kurs',
        jp: '海外送金 / 通貨換算',
        en: 'Cross-Border / FX',
        ar: 'عبر الحدود / فرق العملة',
        cn: '跨境汇款 / 跨币种',
      },
    },
  ],
};

const LABELS = {
  id: {
    title: 'Transfer Antar Akun',
    editTitle: 'Edit Transfer Antar Akun',
    from: 'Dari Rekening',
    to: 'Ke Rekening',
    method: 'Jalur Transfer',
    sameBankFree: 'Sesama bank (Otomatis Gratis)',
    internalTransfer: 'Transfer Internal',
    bankTransfer: 'Transfer Bank',
    amount: 'Nominal Transfer',
    adminFee: 'Biaya Transfer (Admin)',
    customFeeHint: 'Bisa diubah sesuai tarif bank kamu',
    receivedEst: 'Diterima di Rekening Tujuan',
    totalDeduct: 'Total Terpotong dari Pengirim',
    note: 'Catatan (Opsional)',
    notePlaceholder: 'Contoh: Pindah dana / Gaji / Tabungan',
    date: 'Tanggal',
    submit: 'Konfirmasi Transfer',
    saveEdit: 'Simpan Perubahan',
    submitting: 'Memproses...',
    cancel: 'Batal',
    close: 'Tutup',
    errSelect: 'Pilih rekening pengirim dan tujuan yang berbeda.',
    errAmount: 'Masukkan nominal transfer yang valid.',
    errBalance: 'Saldo rekening pengirim tidak cukup.',
    errFailed: 'Transfer gagal. Silakan coba lagi.',
    errNoAccounts: 'Minimal butuh 2 rekening aktif untuk melakukan transfer.',
    success: 'Transfer berhasil dicatat!',
  },
  jp: {
    title: '口座間振替',
    editTitle: '口座間振替を編集',
    from: '出金元口座',
    to: '振込先口座',
    method: '振込方法',
    sameBankFree: '同行宛（手数料無料）',
    internalTransfer: '同行振替',
    bankTransfer: '銀行振込',
    amount: '振込金額',
    adminFee: '振込手数料',
    customFeeHint: '銀行の手数料に合わせて変更可能',
    receivedEst: '受取金額（換算後）',
    totalDeduct: '合計出金額',
    note: 'メモ（任意）',
    notePlaceholder: '例：資金移動 / 貯金',
    date: '日付',
    submit: '振込を確定',
    saveEdit: '変更を保存',
    submitting: '処理中...',
    cancel: 'キャンセル',
    close: '閉じる',
    errSelect: '異なる出金元・振込先口座を選択してください。',
    errAmount: '有効な金額を入力してください。',
    errBalance: '出金元口座の残高が不足しています。',
    errFailed: '振込に失敗しました。もう一度お試しください。',
    errNoAccounts: '振替を行うには有効な口座が2つ以上必要です。',
    success: '振替を記録しました！',
  },
  en: {
    title: 'Inter-Account Transfer',
    editTitle: 'Edit Inter-Account Transfer',
    from: 'From Account',
    to: 'To Account',
    method: 'Transfer Network',
    sameBankFree: 'Same bank (Automatically Free)',
    internalTransfer: 'Internal Transfer',
    bankTransfer: 'Bank Transfer',
    amount: 'Transfer Amount',
    adminFee: 'Transfer Fee (Admin)',
    customFeeHint: 'Editable based on your bank tariff',
    receivedEst: 'Received by Destination',
    totalDeduct: 'Total Deducted from Sender',
    note: 'Note (Optional)',
    notePlaceholder: 'e.g. Savings / Moving funds',
    date: 'Date',
    submit: 'Confirm Transfer',
    saveEdit: 'Save Changes',
    submitting: 'Processing...',
    cancel: 'Cancel',
    close: 'Close',
    errSelect: 'Select different source and destination accounts.',
    errAmount: 'Enter a valid transfer amount.',
    errBalance: 'Insufficient balance in source account.',
    errFailed: 'Transfer failed. Please try again.',
    errNoAccounts: 'At least 2 active accounts are required to transfer.',
    success: 'Transfer recorded successfully!',
  },
  ar: {
    title: 'تحويل بين الحسابات',
    editTitle: 'تعديل التحويل بين الحسابات',
    from: 'من حساب',
    to: 'إلى حساب',
    method: 'طريقة التحويل',
    sameBankFree: 'نفس البنك (مجاني تلقائيًا)',
    internalTransfer: 'تحويل داخلي',
    bankTransfer: 'تحويل بنكي',
    amount: 'مبلغ التحويل',
    adminFee: 'رسوم التحويل',
    customFeeHint: 'يمكن تعديلها حسب رسوم البنك',
    receivedEst: 'المبلغ المستلم',
    totalDeduct: 'إجمالي المخصوم من المرسل',
    note: 'ملاحظة (اختياري)',
    notePlaceholder: 'مثال: تحويل مدخرات',
    date: 'التاريخ',
    submit: 'تأكيد التحويل',
    saveEdit: 'حفظ التغييرات',
    submitting: 'جارٍ المعالجة...',
    cancel: 'إلغاء',
    close: 'إغلاق',
    errSelect: 'اختر حسابين مختلفين للمرسل والمستلم.',
    errAmount: 'أدخل مبلغ تحويل صحيح.',
    errBalance: 'رصيد الحساب المرسل غير كافٍ.',
    errFailed: 'فشل التحويل. يرجى المحاولة مرة أخرى.',
    errNoAccounts: 'مطلوب حسابان نشطان على الأقل لإجراء التحويل.',
    success: 'تم تسجيل التحويل بنجاح!',
  },
  cn: {
    title: '账户间转账',
    editTitle: '编辑账户间转账',
    from: '转出账户',
    to: '转入账户',
    method: '转账通道',
    sameBankFree: '同行转账（自动免费）',
    internalTransfer: '同行转账',
    bankTransfer: '银行转账',
    amount: '转账金额',
    adminFee: '转账手续费',
    customFeeHint: '可根据银行实际费率修改',
    receivedEst: '预计到账金额',
    totalDeduct: '转出账户合计扣款',
    note: '备注（选填）',
    notePlaceholder: '例如：资金划转 / 储蓄',
    date: '日期',
    submit: '确认转账',
    saveEdit: '保存修改',
    submitting: '处理中...',
    cancel: '取消',
    close: '关闭',
    errSelect: '请选择不同的转出和转入账户。',
    errAmount: '请输入有效的转账金额。',
    errBalance: '转出账户余额不足。',
    errFailed: '转账失败，请重试。',
    errNoAccounts: '至少需要 2 个有效账户才能进行转账。',
    success: '转账记录成功！',
  },
};

const LOCALE_MAP = {
  id: 'id-ID',
  jp: 'ja-JP',
  en: 'en-US',
  ar: 'ar-SA',
  cn: 'zh-CN',
};

const formatNum = (val, decimals = 0, lang = 'id') => {
  const n = Number(val || 0);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString(LOCALE_MAP[lang] || 'id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
};

// Format input string dengan pemisah ribuan (titik) sambil tetap mendukung desimal (.)
const formatInputThousands = (raw) => {
  const str = String(raw ?? '').replace(/[^\d.]/g, '');
  if (!str) return '';
  const parts = str.split('.');
  const intPart = parts[0].replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (parts.length > 1) {
    return `${intPart || '0'},${parts[1].slice(0, 2)}`;
  }
  return intPart;
};

// Ubah input terformat kembali ke angka mentah string (titik ribuan dihapus, koma jadi titik desimal)
const parseInputRaw = (val) => {
  const cleaned = String(val ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length > 2) {
    return `${parts[0]}.${parts.slice(1).join('')}`;
  }
  return cleaned;
};
// Format teks opsi dropdown rekening
const formatAccOption = (acc, lang) => {
  if (!acc) return '';
  const numPart = acc.number ? ` • ${acc.number}` : '';
  const ownerPart = acc.ownerName ? ` (${acc.ownerName})` : '';
  return `${acc.name}${numPart}${ownerPart} — ${acc.currency} ${formatNum(acc.balance, 2, lang)}`;
};

// Otomatis perkecil font dropdown jika panjang karakter > 20 (termasuk simbol)
const getSelectFontSize = (text) => {
  const len = String(text || '').length;
  if (len > 45) return '9.5px';
  if (len > 36) return '10px';
  if (len > 28) return '10.5px';
  if (len > 20) return '11px';
  return '12px';
};

export default function BankTransferModal({
  isOpen,
  onClose,
  accounts = [],
  userId = null,
  liveRates = null,
  encryptFn = null,
  lang = 'id',
  isDark = false,
  theme,
  onTransferComplete,
  editTransfer = null, // Opsional: { txOutId, txInId, feeLogId, fromId, toId, amount, receivedAmount, fee, note, date, methodId }
}) {
  const safeLang = LABELS[lang] ? lang : 'id';
  const t = LABELS[safeLang];
  const isRTL = safeLang === 'ar';
  const isEditing = Boolean(editTransfer);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => a.active !== false),
    [accounts]
  );

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [methodId, setMethodId] = useState('bifast');
  const [amount, setAmount] = useState('');
  const [fee, setFee] = useState('0');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Set default akun / isi ulang data saat modal dibuka (support mode Edit)
  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');

    if (editTransfer) {
      setFromId(editTransfer.fromId || '');
      setToId(editTransfer.toId || '');
      setAmount(String(editTransfer.amount ?? ''));
      setFee(String(editTransfer.fee ?? '0'));
      setNote(editTransfer.note || '');
      setDate(editTransfer.date || new Date().toISOString().split('T')[0]);
      if (editTransfer.methodId) setMethodId(editTransfer.methodId);
    } else if (activeAccounts.length >= 2) {
      setFromId((prev) => prev || activeAccounts[0].id);
      setToId((prev) => prev || activeAccounts[1].id);
    }
  }, [isOpen, editTransfer, activeAccounts]);

  const fromAcc = useMemo(
    () => activeAccounts.find((a) => a.id === fromId) || null,
    [activeAccounts, fromId]
  );
  const toAcc = useMemo(
    () => activeAccounts.find((a) => a.id === toId) || null,
    [activeAccounts, toId]
  );

  const isSameBank = Boolean(
    fromAcc &&
      toAcc &&
      fromAcc.logoId &&
      toAcc.logoId &&
      fromAcc.logoId === toAcc.logoId
  );

  const isInternational = Boolean(
    fromAcc &&
      toAcc &&
      (fromAcc.country !== toAcc.country || fromAcc.currency !== toAcc.currency)
  );

  const availableMethods = useMemo(() => {
    if (!fromAcc) return TRANSFER_METHODS.ID;
    if (isInternational) return TRANSFER_METHODS.INTL;
    return TRANSFER_METHODS[fromAcc.country] || TRANSFER_METHODS.ID;
  }, [fromAcc, isInternational]);

  // Auto-pilih jalur & biaya admin sesuai negara / sesama bank (jangan timpa saat mode Edit pertama kali)
  useEffect(() => {
    if (isEditing || !fromAcc || !toAcc) return;
    if (isSameBank && !isInternational) {
      setFee('0');
      return;
    }
    const chosen = availableMethods.find((m) => m.id === methodId) || availableMethods[0];
    if (chosen) {
      setMethodId(chosen.id);
      setFee(String(chosen.fee ?? 0));
    }
  }, [isEditing, fromId, toId, fromAcc, toAcc, isSameBank, isInternational, availableMethods, methodId]);

  if (!isOpen) return null;

  const numericAmount = Number(amount) || 0;
  const numericFee = Number(fee) || 0;
  const totalDeduct = numericAmount + numericFee;

  const receivedAmount =
    fromAcc && toAcc && fromAcc.currency !== toAcc.currency
      ? convertCurrencyDynamic(numericAmount, fromAcc.currency, toAcc.currency, liveRates)
      : numericAmount;

  const fromDec =
    fromAcc?.currency === 'IDR' || fromAcc?.currency === 'JPY' || fromAcc?.currency === 'KRW'
      ? 0
      : 2;
  const toDec =
    toAcc?.currency === 'IDR' || toAcc?.currency === 'JPY' || toAcc?.currency === 'KRW'
      ? 0
      : 2;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (activeAccounts.length < 2) {
      setErrorMsg(t.errNoAccounts);
      return;
    }
    if (!fromAcc || !toAcc || fromAcc.id === toAcc.id) {
      setErrorMsg(t.errSelect);
      return;
    }
    if (numericAmount <= 0) {
      setErrorMsg(t.errAmount);
      return;
    }

    // Jika sedang Edit, hitung saldo tersedia seolah transaksi lama sudah dikembalikan
    const storedBefore = JSON.parse(localStorage.getItem('wgen_accounts_v1') || '[]');
    const simulatedFromBalance = (() => {
      const base = Number(fromAcc.balance || 0);
      if (!isEditing || !editTransfer) return base;
      const oldTotalOut = Number(editTransfer.amount || 0) + Number(editTransfer.fee || 0);
      if (editTransfer.fromId === fromAcc.id) return base + oldTotalOut;
      if (editTransfer.toId === fromAcc.id) return base - Number(editTransfer.receivedAmount || editTransfer.amount || 0);
      return base;
    })();

    if (totalDeduct > simulatedFromBalance) {
      setErrorMsg(t.errBalance);
      return;
    }

    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const methodObj = availableMethods.find((m) => m.id === methodId);
      const methodName =
        isSameBank && !isInternational
          ? t.internalTransfer
          : methodObj?.label || t.bankTransfer;

      // 1. Update saldo lokal (kembalikan efek transfer lama jika mode Edit, lalu terapkan yang baru)
      const nextAccounts = storedBefore.map((acc) => {
        let newBal = Number(acc.balance || 0);

        if (isEditing && editTransfer) {
          if (acc.id === editTransfer.fromId) {
            newBal += Number(editTransfer.amount || 0) + Number(editTransfer.fee || 0);
          }
          if (acc.id === editTransfer.toId) {
            newBal -= Number(editTransfer.receivedAmount || editTransfer.amount || 0);
          }
        }

        if (acc.id === fromAcc.id) newBal -= totalDeduct;
        if (acc.id === toAcc.id) newBal += receivedAmount;

        if (
          acc.id === fromAcc.id ||
          acc.id === toAcc.id ||
          (isEditing && (acc.id === editTransfer?.fromId || acc.id === editTransfer?.toId))
        ) {
          return { ...acc, balance: newBal, updated_at: nowIso };
        }
        return acc;
      });
      localStorage.setItem('wgen_accounts_v1', JSON.stringify(nextAccounts));

      // 2. Sinkron saldo akun yang berubah ke Turso
      if (turso && userId) {
        const affectedIds = new Set([fromAcc.id, toAcc.id]);
        if (isEditing && editTransfer) {
          if (editTransfer.fromId) affectedIds.add(editTransfer.fromId);
          if (editTransfer.toId) affectedIds.add(editTransfer.toId);
        }
        for (const id of affectedIds) {
          const target = nextAccounts.find((a) => a.id === id);
          if (target) {
            await turso.execute({
              sql: `UPDATE wgen_accounts SET balance = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
              args: [target.balance, nowIso, target.id, userId],
            });
          }
        }
      }

      // 3. Siapkan mutasi agar muncul di Recent / TransactionList (IndexedDB + Turso)
      const safeEnc = (v) => (encryptFn ? encryptFn(String(v ?? '')) : String(v ?? ''));
      const txOutId = isEditing && editTransfer.txOutId ? editTransfer.txOutId : `trf_out_${Date.now()}`;
      const txInId = isEditing && editTransfer.txInId ? editTransfer.txInId : `trf_in_${Date.now() + 1}`;
      const noteText = note.trim()
        ? `${methodName} • ${note.trim()}`
        : `${methodName}: ${fromAcc.name} → ${toAcc.name}`;

      const txOutObj = {
        id: txOutId,
        user_id: userId || 'local',
        type: 'expense',
        amount: numericAmount,
        currency: fromAcc.currency || 'IDR',
        category: 'Transfer Out',
        payment_method: fromAcc.name,
        note: noteText,
        date,
        created_at: nowIso,
      };

      const txInObj = {
        id: txInId,
        user_id: userId || 'local',
        type: 'income',
        amount: receivedAmount,
        currency: toAcc.currency || 'IDR',
        category: 'Transfer In',
        payment_method: toAcc.name,
        note: noteText,
        date,
        created_at: nowIso,
      };

      // Simpan ke IndexedDB supaya langsung muncul di Recent / TransactionList (offline & online)
      try {
        const db = await initDB();
        await db.put('transactions', {
          ...txOutObj,
          type: safeEnc(txOutObj.type),
          amount: safeEnc(String(txOutObj.amount)),
          currency: safeEnc(txOutObj.currency),
          category: safeEnc(txOutObj.category),
          payment_method: safeEnc(txOutObj.payment_method),
          note: safeEnc(txOutObj.note),
          date: safeEnc(txOutObj.date),
        });
        await db.put('transactions', {
          ...txInObj,
          type: safeEnc(txInObj.type),
          amount: safeEnc(String(txInObj.amount)),
          currency: safeEnc(txInObj.currency),
          category: safeEnc(txInObj.category),
          payment_method: safeEnc(txInObj.payment_method),
          note: safeEnc(txInObj.note),
          date: safeEnc(txInObj.date),
        });
      } catch (idbErr) {
        console.warn('IndexedDB save transfer tx failed:', idbErr?.message || idbErr);
      }

      // Simpan / Replace ke Turso
      if (turso && userId) {
        await turso.execute({
          sql: `INSERT OR REPLACE INTO transactions (id, user_id, type, amount, currency, category, payment_method, note, date, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            txOutId,
            userId,
            safeEnc('expense'),
            safeEnc(String(numericAmount)),
            safeEnc(fromAcc.currency || 'IDR'),
            safeEnc('Transfer Out'),
            safeEnc(fromAcc.name),
            safeEnc(noteText),
            safeEnc(date),
            nowIso,
          ],
        });
        await turso.execute({
          sql: `INSERT OR REPLACE INTO transactions (id, user_id, type, amount, currency, category, payment_method, note, date, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            txInId,
            userId,
            safeEnc('income'),
            safeEnc(String(receivedAmount)),
            safeEnc(toAcc.currency || 'IDR'),
            safeEnc('Transfer In'),
            safeEnc(toAcc.name),
            safeEnc(noteText),
            safeEnc(date),
            nowIso,
          ],
        });
      }
      // 3b. Simpan Biaya Transfer (Admin Fee) ke transactions agar muncul di RECENT
const txFeeId =
  isEditing && editTransfer.feeTxId
    ? editTransfer.feeTxId
    : `trf_fee_${Date.now() + 2}`;

let txFeeObj = null;
if (numericFee > 0) {
  const feeNoteText = `${methodName} • ${t.adminFee}: ${fromAcc.name} → ${toAcc.name}`;
  txFeeObj = {
    id: txFeeId,
    user_id: userId || 'local',
    type: 'expense',
    amount: numericFee,
    currency: fromAcc.currency || 'IDR',
    category: 'Admin Bank', // sama dengan kategori admin bank kamu di RECENT
    payment_method: fromAcc.name,
    note: feeNoteText,
    date,
    created_at: nowIso,
  };

  try {
    const db = await initDB();
    await db.put('transactions', {
      ...txFeeObj,
      type: safeEnc(txFeeObj.type),
      amount: safeEnc(String(txFeeObj.amount)),
      currency: safeEnc(txFeeObj.currency),
      category: safeEnc(txFeeObj.category),
      payment_method: safeEnc(txFeeObj.payment_method),
      note: safeEnc(txFeeObj.note),
      date: safeEnc(txFeeObj.date),
    });
  } catch (idbErr) {
    console.warn('IndexedDB save transfer fee tx failed:', idbErr?.message || idbErr);
  }

  if (turso && userId) {
    await turso.execute({
      sql: `INSERT OR REPLACE INTO transactions (id, user_id, type, amount, currency, category, payment_method, note, date, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        txFeeId,
        userId,
        safeEnc('expense'),
        safeEnc(String(numericFee)),
        safeEnc(fromAcc.currency || 'IDR'),
        safeEnc('Admin Bank'),
        safeEnc(fromAcc.name),
        safeEnc(feeNoteText),
        safeEnc(date),
        nowIso,
      ],
    });
  }
}

      // 4. Kelola log biaya admin transfer (update/hapus jika mode Edit)
      let newFeeLog = null;
      const existingLogs = JSON.parse(localStorage.getItem('wgen_admin_fee_logs_v1') || '[]');
      const filteredLogs =
        isEditing && editTransfer.feeLogId
          ? existingLogs.filter((l) => l.id !== editTransfer.feeLogId)
          : existingLogs;

      if (numericFee > 0) {
        const feeTitle = `${methodName} • ${t.adminFee}`;
        const fromLabel = fromAcc.number ? `${fromAcc.name} (${fromAcc.number.slice(-4)})` : fromAcc.name;
        const toLabel = toAcc.number ? `${toAcc.name} (${toAcc.number.slice(-4)})` : toAcc.name;
        const feeSubtitle = `${fromLabel} → ${toLabel}`;
        newFeeLog = {
          id: isEditing && editTransfer.feeLogId ? editTransfer.feeLogId : `trf_fee_${Date.now()}`,
          accountId: fromAcc.id,
          accountName: feeSubtitle,
          feeType: 'transfer_fee',
          methodName,
          title: feeTitle,
          amount: numericFee,
          currency: fromAcc.currency || 'IDR',
          date,
          createdAt: nowIso,
        };
        localStorage.setItem('wgen_admin_fee_logs_v1', JSON.stringify([newFeeLog, ...filteredLogs]));
      }

      window.dispatchEvent(new Event('accounts-updated'));
      window.dispatchEvent(new Event('transaction-added'));
      window.dispatchEvent(new Event('wgen-data-synced'));

      if (onTransferComplete) {
        onTransferComplete({ accounts: nextAccounts, newFeeLog, txOut: txOutObj, txIn: txInObj });
      }
      setAmount('');
      setNote('');
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || t.errFailed);
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = `w-full border rounded-xl px-3 py-2 text-xs outline-none transition ${
    isDark
      ? 'bg-slate-950 border-slate-700 text-white focus:border-emerald-500'
      : 'bg-gray-50 border-gray-300 text-gray-900 focus:border-emerald-600'
  }`;

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 pb-24 sm:pb-4"
    >
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-md border rounded-2xl p-5 space-y-3.5 max-h-[84vh] overflow-y-auto shadow-2xl ${
          isDark
            ? 'bg-slate-900 border-emerald-900/70 text-slate-100'
            : 'bg-white border-gray-200 text-gray-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold flex items-center gap-2">
            <ArrowLeftRight className={`w-4 h-4 ${theme?.icon || 'text-emerald-500'}`} />
            {isEditing ? t.editTitle : t.title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            title={t.close}
            className="p-1.5 rounded-lg hover:bg-gray-200/40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 text-xs p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Dari Akun */}
        <div>
          <label className="text-[11px] font-semibold block mb-1 opacity-75">{t.from}</label>
          <select
            value={fromId}
            onChange={(e) => setFromId(e.target.value)}
            className={inputClass}
            style={{ fontSize: getSelectFontSize(formatAccOption(fromAcc, safeLang)) }}
          >
            {activeAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {formatAccOption(acc, safeLang)}
              </option>
            ))}
          </select>
        </div>

        {/* Ke Akun */}
        <div>
          <label className="text-[11px] font-semibold block mb-1 opacity-75">{t.to}</label>
          <select
            value={toId}
            onChange={(e) => setToId(e.target.value)}
            className={inputClass}
            style={{ fontSize: getSelectFontSize(formatAccOption(toAcc, safeLang)) }}
          >
            {activeAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {formatAccOption(acc, safeLang)}
              </option>
            ))}
          </select>
        </div>
        {/* Jalur Transfer (otomatis ikut negara) */}
        <div
          className={`p-3 rounded-xl border space-y-2 ${
            isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-gray-50 border-gray-200'
          }`}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold flex items-center gap-1">
              {isInternational ? (
                <Globe className="w-3.5 h-3.5 text-cyan-500" />
              ) : (
                <Zap className="w-3.5 h-3.5 text-emerald-500" />
              )}
              {t.method}
            </span>
            {isSameBank && !isInternational && (
              <span className="text-[10px] font-semibold text-emerald-500">{t.sameBankFree}</span>
            )}
          </div>

          {!isSameBank || isInternational ? (
            <div className="grid grid-cols-2 gap-1.5">
              {availableMethods.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMethodId(m.id);
                    setFee(String(m.fee));
                  }}
                  className={`p-2 rounded-lg border text-start transition cursor-pointer ${
                    methodId === m.id
                      ? `border-emerald-500 ${isDark ? 'bg-emerald-950/40' : 'bg-emerald-50'}`
                      : isDark
                        ? 'border-slate-800 bg-slate-900'
                        : 'border-gray-200 bg-white'
                  }`}
                >
                  <div className="text-[11px] font-bold">{m.label}</div>
                  <div className="text-[9px] opacity-70">
                    {typeof m.desc === 'object' ? m.desc[safeLang] || m.desc.en : m.desc}
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Nominal (dengan bantuan titik ribuan) & Tanggal */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[11px] font-semibold block mb-1 opacity-75">
              {t.amount} ({fromAcc?.currency || 'IDR'})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={formatInputThousands(amount)}
              onChange={(e) => setAmount(parseInputRaw(e.target.value))}
              placeholder="0"
              className={`${inputClass} font-mono font-bold`}
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold block mb-1 opacity-75">{t.date}</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {/* Biaya Transfer (dengan bantuan titik ribuan, bisa diedit) */}
        <div>
          <label className="text-[11px] font-semibold block mb-1 opacity-75">
            {t.adminFee} ({fromAcc?.currency || 'IDR'})
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={formatInputThousands(fee)}
            onChange={(e) => setFee(parseInputRaw(e.target.value))}
            className={`${inputClass} font-mono`}
          />
          <span className="text-[10px] opacity-60">{t.customFeeHint}</span>
        </div>

        {/* Ringkasan Konversi / Total */}
        {numericAmount > 0 && fromAcc && toAcc && (
          <div
            className={`p-3 rounded-xl border text-xs space-y-1 ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-emerald-50/60 border-emerald-200'
            }`}
          >
            <div className="flex justify-between">
              <span className="opacity-75">{t.totalDeduct}</span>
              <span className="font-mono font-bold text-rose-500">
                -{getCurrencySymbolDynamic(fromAcc.currency)} {formatNum(totalDeduct, fromDec, safeLang)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="opacity-75">{t.receivedEst}</span>
              <span className="font-mono font-bold text-emerald-500">
                +{getCurrencySymbolDynamic(toAcc.currency)} {formatNum(receivedAmount, toDec, safeLang)}
              </span>
            </div>
          </div>
        )}

        {/* Catatan */}
        <div>
          <label className="text-[11px] font-semibold block mb-1 opacity-75">{t.note}</label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t.notePlaceholder}
            className={inputClass}
          />
        </div>

        {/* Tombol */}
        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              isDark ? 'bg-slate-800 text-slate-300' : 'bg-gray-100 text-gray-700'
            }`}
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r ${theme?.btn || 'from-emerald-500 to-teal-500'} text-white cursor-pointer shadow-sm disabled:opacity-50`}
          >
            {submitting ? t.submitting : isEditing ? t.saveEdit : t.submit}
          </button>
        </div>
      </form>
    </div>
  );
}