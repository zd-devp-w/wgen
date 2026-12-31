// src/components/AccountInfoDisclaimerModal.jsx
import React, { useState, useEffect } from 'react';
import { ShieldAlert, Lock, FileText } from 'lucide-react';

const DISCLAIMER_TEXT = {
  id: {
    title: 'Disclaimer Fitur Info Akun',
    subtitle: 'Harap baca & setujui sebelum mengaktifkan',
    point1Title: 'Tanpa Koneksi API Bank',
    point1Desc:
      'WGen Note tidak terhubung dengan API Key bank, e-wallet, atau lembaga keuangan mana pun. Tidak ada penarikan mutasi otomatis maupun akses ke rekening asli Anda.',
    point2Title: 'Input Manual, Perhitungan Otomatis & E2EE',
    point2Desc:
      'Seluruh pencatatan akun dan transaksi dilakukan secara manual oleh pengguna, sementara perhitungan saldo, konversi kurs, dan simulasi biaya admin diproses otomatis oleh aplikasi. Semua data sensitif dilindungi enkripsi end-to-end (E2EE).',
    point3Title: 'Tanggung Jawab Pribadi',
    point3Desc:
      'Akurasi pencatatan manual dan seluruh data transaksi sepenuhnya menjadi tanggung jawab pribadi pengguna serta tidak berafiliasi dengan pihak ketiga mana pun.',
    checkLabel: 'Saya memahami dan menyetujui bahwa seluruh pencatatan manual dan data transaksi ini sepenuhnya tanggung jawab pribadi saya.',
    cancel: 'Batal',
    confirm: 'Setuju & Aktifkan',
  },
  en: {
    title: 'Account Info Disclaimer',
    subtitle: 'Please read & agree before enabling',
    point1Title: 'No Bank API Connection',
    point1Desc:
      'WGen Note does not connect to any bank, e-wallet, or financial institution API key. There is no automatic syncing or access to your actual accounts.',
    point2Title: 'Manual Input, Automated Calculation & E2EE',
    point2Desc:
      'All account records and transactions are entered manually, while balance calculations, currency conversions, and admin fee tracking are processed automatically by the app. Sensitive data is protected with end-to-end encryption (E2EE).',
    point3Title: 'Personal Responsibility',
    point3Desc:
      'The accuracy of manual records and all transaction data is solely your personal responsibility and has no affiliation with any third party.',
    checkLabel: 'I understand and agree that all manual records and transaction data are solely my personal responsibility.',
    cancel: 'Cancel',
    confirm: 'Agree & Enable',
  },
  jp: {
    title: '口座情報機能の免責事項',
    subtitle: '有効化する前に内容をご確認・同意してください',
    point1Title: '銀行API連携なし',
    point1Desc:
      'WGen Noteは銀行・電子マネー・金融機関のAPIキーに一切接続せず、実際の口座への自動アクセスや明細取得は行いません。',
    point2Title: '手動入力・自動計算・E2EE保護',
    point2Desc:
      '口座情報や取引の記録はすべて手動で行われますが、残高計算・為替換算・手数料処理はアプリが自動で行います。機密データはエンドツーエンド暗号化（E2EE）で保護されます。',
    point3Title: '個人の責任',
    point3Desc:
      '手動記録の正確性およびすべての取引データは利用者の自己責任であり、第三者機関とは一切関係ありません。',
    checkLabel: 'すべての手動記録および取引データが自身の責任であることを理解し、同意します。',
    cancel: 'キャンセル',
    confirm: '同意して有効化',
  },
  ar: {
    title: 'إخلاء مسؤولية معلومات الحساب',
    subtitle: 'يرجى القراءة والموافقة قبل التفعيل',
    point1Title: 'بدون اتصال API بنكي',
    point1Desc:
      'لا يتصل WGen Note بأي مفتاح API للبنوك أو المحافظ الإلكترونية، ولا يوجد أي وصول تلقائي أو سحب بيانات من حساباتك الفعلية.',
    point2Title: 'إدخال يدوي وحساب تلقائي وتشفير E2EE',
    point2Desc:
      'يتم إدخال جميع الحسابات والمعاملات يدويًا، بينما تتم معالجة حسابات الرصيد وتحويل العملات والرسوم تلقائيًا داخل التطبيق مع حماية البيانات بتشفير من طرف إلى طرف (E2EE).',
    point3Title: 'مسؤولية شخصية',
    point3Desc:
      'دقة السجلات اليدوية وجميع بيانات المعاملات هي مسؤوليتك الشخصية بالكامل ولا ترتبط بأي طرف ثالث.',
    checkLabel: 'أفهم وأوافق على أن جميع السجلات اليدوية وبيانات المعاملات هي مسؤوليتي الشخصية بالكامل.',
    cancel: 'إلغاء',
    confirm: 'موافقة وتفعيل',
  },
  cn: {
    title: '账户信息免责声明',
    subtitle: '启用前请阅读并同意以下内容',
    point1Title: '无银行 API 连接',
    point1Desc:
      'WGen Note 不连接任何银行、电子钱包或金融机构的 API Key，也不会自动访问或同步您的真实账户。',
    point2Title: '手动录入、自动计算与 E2EE 保护',
    point2Desc:
      '所有账户与交易记录均由用户手动录入，余额计算、汇率换算及管理费扣减则由应用自动处理。敏感数据受端到端加密（E2EE）保护。',
    point3Title: '个人责任',
    point3Desc:
      '手动记录的准确性及所有交易数据均完全由用户自行负责，与任何第三方机构无关。',
    checkLabel: '我理解并同意所有手动记录及交易数据完全由我个人负责。',
    cancel: '取消',
    confirm: '同意并启用',
  },
};
export default function AccountInfoDisclaimerModal({
  isOpen,
  onClose,
  onAccept,
  lang = 'id',
  isDark = false,
  theme,
}) {
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    if (isOpen) setAccepted(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const safeLang = DISCLAIMER_TEXT[lang] ? lang : 'id';
  const t = DISCLAIMER_TEXT[safeLang];
  const isRTL = safeLang === 'ar';

  const handleClose = () => {
    setAccepted(false);
    onClose?.(); // toggle otomatis tetap OFF / tertutup
  };

  const handleConfirm = () => {
    if (!accepted) {
      handleClose();
      return;
    }
    onAccept?.();
    setAccepted(false);
  };

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      onClick={handleClose}
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl space-y-4 transition-colors ${
          isDark
            ? 'bg-slate-900 border-amber-800/60 text-slate-100'
            : 'bg-white border-gray-200 text-gray-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-center gap-2.5">
          <div
            className={`p-2 rounded-xl shrink-0 ${
              isDark ? 'bg-amber-950/60 text-amber-400' : 'bg-amber-50 text-amber-600'
            }`}
          >
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-gray-900'}`}>
              {t.title}
            </h3>
            <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
              {t.subtitle}
            </p>
          </div>
        </div>
        
        {/* Poin Disclaimer */}
        <div className="space-y-2.5">
          <div
            className={`flex items-start gap-2.5 p-2.5 rounded-xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-gray-50 border-gray-200'
            }`}
          >
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold">{t.point1Title}</div>
              <p className={`text-[11px] leading-snug mt-0.5 ${isDark ? 'text-slate-400' : 'text-gray-600'}`}>
                {t.point1Desc}
              </p>
            </div>
          </div>

          <div
            className={`flex items-start gap-2.5 p-2.5 rounded-xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-gray-50 border-gray-200'
            }`}
          >
            <Lock className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold">{t.point2Title}</div>
              <p className={`text-[11px] leading-snug mt-0.5 ${isDark ? 'text-slate-400' : 'text-gray-600'}`}>
                {t.point2Desc}
              </p>
            </div>
          </div>

          <div
            className={`flex items-start gap-2.5 p-2.5 rounded-xl border ${
              isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-gray-50 border-gray-200'
            }`}
          >
            <FileText className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold">{t.point3Title}</div>
              <p className={`text-[11px] leading-snug mt-0.5 ${isDark ? 'text-slate-400' : 'text-gray-600'}`}>
                {t.point3Desc}
              </p>
            </div>
          </div>
        </div>

        {/* Checkbox Persetujuan */}
        <label
          className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
            accepted
              ? isDark
                ? 'bg-emerald-950/30 border-emerald-700'
                : 'bg-emerald-50 border-emerald-300'
              : isDark
                ? 'bg-slate-950/60 border-slate-700 hover:border-slate-600'
                : 'bg-white border-gray-300 hover:border-gray-400'
          }`}
        >
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded accent-emerald-600 cursor-pointer shrink-0"
          />
          <span className={`text-[11px] font-medium leading-snug ${isDark ? 'text-slate-200' : 'text-gray-800'}`}>
            {t.checkLabel}
          </span>
        </label>

        {/* Tombol */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleClose}
            className={`py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition ${
              isDark
                ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!accepted}
            className={`py-2.5 rounded-xl text-xs font-semibold text-white transition ${
              accepted
                ? `bg-gradient-to-r ${theme?.btn || 'from-emerald-500 to-teal-600'} cursor-pointer shadow-sm`
                : 'bg-slate-400/50 text-slate-200 cursor-not-allowed'
            }`}
          >
            {t.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}