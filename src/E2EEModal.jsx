import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, Lock, KeyRound, Download, Copy, Check, AlertCircle } from 'lucide-react';
import { useE2EE } from './context/E2EEContext';
import { downloadRecoveryKeyFile } from './utils/e2ee';

export const TRANSLATIONS = {
  id: {
    // Recovery after setup
    saveRecoveryTitle: 'Simpan Recovery Key',
    saveRecoveryDesc: 'Kode ini bisa dipakai berkali-kali kalau kamu lupa PIN. Kami tidak menyimpannya di server.',
    copy: 'Salin',
    copied: 'Tersalin',
    download: 'Download',
    savedBtn: 'Saya Sudah Simpan',
    // Setup
    setupTitle: 'Aktifkan Kunci E2EE',
    setupDesc: 'Buat PIN rahasia supaya hanya kamu yang bisa membaca isi catatan di Turso.',
    createPinPlaceholder: 'Buat PIN (min. 4 karakter)',
    confirmPinPlaceholder: 'Ulangi PIN',
    setupBtn: 'Buat PIN & Recovery Key',
    settingUp: 'Mengamankan...',
    // Recover
    recoverTitle: 'Pulihkan dengan Recovery Key',
    recoverDesc: 'Masukkan kode WGEN-XXXX-XXXX-XXXX dan buat PIN baru.',
    newPinPlaceholder: 'PIN Baru (min. 4 karakter)',
    recoverBtn: 'Reset PIN & Buka Data',
    recovering: 'Memulihkan...',
    backToPin: 'Kembali ke masuk PIN',
    // Unlock
    unlockTitle: 'Buka Kunci Data (E2EE)',
    unlockDesc: 'Masukkan PIN E2EE untuk mendekripsi data kamu.',
    enterPinPlaceholder: 'Masukkan PIN',
    unlockBtn: 'Buka Kunci',
    unlocking: 'Membuka...',
    forgotPin: 'Lupa PIN? Pakai Recovery Key',
    // Errors
    errPinMin: 'PIN minimal 4 karakter/angka.',
    errPinMismatch: 'Konfirmasi PIN tidak cocok.',
    errSetupFailed: 'Gagal membuat enkripsi: ',
    errPinRequired: 'Masukkan PIN terlebih dahulu.',
    errPinWrong: 'PIN salah. Coba lagi atau gunakan Recovery Key.',
    errRecoveryRequired: 'Masukkan Recovery Key.',
    errNewPinMin: 'PIN baru minimal 4 karakter/angka.',
    errRecoveryInvalid: 'Recovery Key tidak valid.',
    // E2EE Info
    e2eeBadge: 'End-to-End Encrypted (AES-256-GCM)',
    e2eeNote: 'Data dienkripsi di perangkat kamu sebelum dikirim ke server. Admin maupun pihak ketiga tidak dapat membaca isi catatan kamu.',
  },
  en: {
    // Recovery after setup
    saveRecoveryTitle: 'Save Recovery Key',
    saveRecoveryDesc: 'This code can be used repeatedly if you forget your PIN. We never store it on our servers.',
    copy: 'Copy',
    copied: 'Copied',
    download: 'Download',
    savedBtn: 'I Have Saved It',
    // Setup
    setupTitle: 'Enable E2EE Lock',
    setupDesc: 'Create a secret PIN so only you can read your notes stored in Turso.',
    createPinPlaceholder: 'Create PIN (min. 4 chars)',
    confirmPinPlaceholder: 'Confirm PIN',
    setupBtn: 'Create PIN & Recovery Key',
    settingUp: 'Securing...',
    // Recover
    recoverTitle: 'Recover with Recovery Key',
    recoverDesc: 'Enter your WGEN-XXXX-XXXX-XXXX code and set a new PIN.',
    newPinPlaceholder: 'New PIN (min. 4 chars)',
    recoverBtn: 'Reset PIN & Unlock Data',
    recovering: 'Recovering...',
    backToPin: 'Back to PIN login',
    // Unlock
    unlockTitle: 'Unlock Data (E2EE)',
    unlockDesc: 'Enter your E2EE PIN to decrypt your data.',
    enterPinPlaceholder: 'Enter PIN',
    unlockBtn: 'Unlock',
    unlocking: 'Unlocking...',
    forgotPin: 'Forgot PIN? Use Recovery Key',
    // Errors
    errPinMin: 'PIN must be at least 4 characters/digits.',
    errPinMismatch: 'PIN confirmation does not match.',
    errSetupFailed: 'Failed to create encryption: ',
    errPinRequired: 'Please enter your PIN first.',
    errPinWrong: 'Wrong PIN. Try again or use your Recovery Key.',
    errRecoveryRequired: 'Please enter your Recovery Key.',
    errNewPinMin: 'New PIN must be at least 4 characters/digits.',
    errRecoveryInvalid: 'Invalid Recovery Key.',
    // E2EE Info
    e2eeBadge: 'End-to-End Encrypted (AES-256-GCM)',
    e2eeNote: 'Data is encrypted on your device before reaching the server. Neither admins nor third parties can read your records.',
  },
  jp: {
    // Recovery after setup
    saveRecoveryTitle: 'リカバリーキーを保存',
    saveRecoveryDesc: 'PINを忘れた場合、このコードは何度でも使えます。サーバーには保存されません。',
    copy: 'コピー',
    copied: 'コピー済み',
    download: 'ダウンロード',
    savedBtn: '保存しました',
    // Setup
    setupTitle: 'E2EEロックを有効化',
    setupDesc: 'Turso上のメモをあなただけが読めるよう、秘密のPINを設定してください。',
    createPinPlaceholder: 'PINを作成（4文字以上）',
    confirmPinPlaceholder: 'PINを再入力',
    setupBtn: 'PINとリカバリーキーを作成',
    settingUp: '設定中...',
    // Recover
    recoverTitle: 'リカバリーキーで復元',
    recoverDesc: 'WGEN-XXXX-XXXX-XXXX を入力し、新しいPINを設定してください。',
    newPinPlaceholder: '新しいPIN（4文字以上）',
    recoverBtn: 'PINをリセットして開く',
    recovering: '復元中...',
    backToPin: 'PIN入力に戻る',
    // Unlock
    unlockTitle: 'データのロック解除 (E2EE)',
    unlockDesc: 'データを復号するためE2EE PINを入力してください。',
    enterPinPlaceholder: 'PINを入力',
    unlockBtn: 'ロック解除',
    unlocking: '解除中...',
    forgotPin: 'PINを忘れた場合はこちら',
    // Errors
    errPinMin: 'PINは4文字/桁以上で入力してください。',
    errPinMismatch: '確認用PINが一致しません。',
    errSetupFailed: '暗号化の作成に失敗しました: ',
    errPinRequired: '先にPINを入力してください。',
    errPinWrong: 'PINが違います。再入力するかリカバリーキーを使用してください。',
    errRecoveryRequired: 'リカバリーキーを入力してください。',
    errNewPinMin: '新しいPINは4文字/桁以上で入力してください。',
    errRecoveryInvalid: 'リカバリーキーが無効です。',
    // E2EE Info
    e2eeBadge: 'エンドツーエンド暗号化 (AES-256-GCM)',
    e2eeNote: 'データはサーバー送信前に端末内で暗号化されます。管理者や第三者が内容を読むことはできません。',
  },
  ar: {
    // Recovery after setup
    saveRecoveryTitle: 'احفظ مفتاح الاسترداد',
    saveRecoveryDesc: 'يمكن استخدام هذا الرمز عدة مرات إذا نسيت رمز PIN. نحن لا نحفظه على الخادم.',
    copy: 'نسخ',
    copied: 'تم النسخ',
    download: 'تنزيل',
    savedBtn: 'لقد قمت بحفظه',
    // Setup
    setupTitle: 'تفعيل قفل E2EE',
    setupDesc: 'أنشئ رمز PIN سرياً حتى تتمكن أنت فقط من قراءة ملاحظاتك في Turso.',
    createPinPlaceholder: 'إنشاء PIN (4 أحرف على الأقل)',
    confirmPinPlaceholder: 'تأكيد رمز PIN',
    setupBtn: 'إنشاء PIN ومفتاح الاسترداد',
    settingUp: 'جاري التأمين...',
    // Recover
    recoverTitle: 'الاسترداد بمفتاح الاسترداد',
    recoverDesc: 'أدخل رمز WGEN-XXXX-XXXX-XXXX وأنشئ رمز PIN جديداً.',
    newPinPlaceholder: 'رمز PIN جديد (4 أحرف على الأقل)',
    recoverBtn: 'إعادة تعيين PIN وفتح البيانات',
    recovering: 'جاري الاسترداد...',
    backToPin: 'العودة إلى إدخال PIN',
    // Unlock
    unlockTitle: 'فتح قفل البيانات (E2EE)',
    unlockDesc: 'أدخل رمز PIN الخاص بـ E2EE لفك تشفير بياناتك.',
    enterPinPlaceholder: 'أدخل رمز PIN',
    unlockBtn: 'فتح القفل',
    unlocking: 'جاري الفتح...',
    forgotPin: 'نسيت PIN؟ استخدم مفتاح الاسترداد',
    // Errors
    errPinMin: 'يجب أن يكون PIN مكوناً من 4 أحرف/أرقام على الأقل.',
    errPinMismatch: 'تأكيد رمز PIN غير متطابق.',
    errSetupFailed: 'فشل إنشاء التشفير: ',
    errPinRequired: 'يرجى إدخال رمز PIN أولاً.',
    errPinWrong: 'رمز PIN خاطئ. حاول مرة أخرى أو استخدم مفتاح الاسترداد.',
    errRecoveryRequired: 'يرجى إدخال مفتاح الاسترداد.',
    errNewPinMin: 'يجب أن يكون رمز PIN الجديد 4 أحرف/أرقام على الأقل.',
    errRecoveryInvalid: 'مفتاح الاسترداد غير صالح.',
    // E2EE Info
    e2eeBadge: 'تشفير تام بين الطرفين (AES-256-GCM)',
    e2eeNote: 'يتم تشفير البيانات على جهازك قبل إرسالها إلى الخادم. لا يمكن للمشرفين أو أي طرف ثالث قراءة سجلاتك.',
  },
  cn: {
    // Recovery after setup
    saveRecoveryTitle: '保存恢复密钥',
    saveRecoveryDesc: '如果忘记 PIN 码，此密钥可重复使用。我们不会将其保存在服务器上。',
    copy: '复制',
    copied: '已复制',
    download: '下载',
    savedBtn: '我已保存',
    // Setup
    setupTitle: '启用 E2EE 锁',
    setupDesc: '创建一个私密 PIN 码，确保只有您可以读取存储在 Turso 中的记录。',
    createPinPlaceholder: '创建 PIN 码（至少4位）',
    confirmPinPlaceholder: '再次输入 PIN 码',
    setupBtn: '创建 PIN 与恢复密钥',
    settingUp: '正在加密...',
    // Recover
    recoverTitle: '使用恢复密钥找回',
    recoverDesc: '输入 WGEN-XXXX-XXXX-XXXX 密钥并设置新的 PIN 码。',
    newPinPlaceholder: '新 PIN 码（至少4位）',
    recoverBtn: '重置 PIN 并解锁数据',
    recovering: '正在恢复...',
    backToPin: '返回 PIN 登录',
    // Unlock
    unlockTitle: '解锁数据 (E2EE)',
    unlockDesc: '输入 E2EE PIN 码以解密您的数据。',
    enterPinPlaceholder: '输入 PIN 码',
    unlockBtn: '解锁',
    unlocking: '正在解锁...',
    forgotPin: '忘记 PIN？使用恢复密钥',
    // Errors
    errPinMin: 'PIN 码至少需要 4 位字符或数字。',
    errPinMismatch: '两次输入的 PIN 码不一致。',
    errSetupFailed: '创建加密失败：',
    errPinRequired: '请先输入 PIN 码。',
    errPinWrong: 'PIN 码错误，请重试或使用恢复密钥。',
    errRecoveryRequired: '请输入恢复密钥。',
    errNewPinMin: '新 PIN 码至少需要 4 位字符或数字。',
    errRecoveryInvalid: '恢复密钥无效。',
    // E2EE Info
    e2eeBadge: '端到端加密 (AES-256-GCM)',
    e2eeNote: '数据在发送到服务器前已在您的设备上加密。管理员及任何第三方均无法查看您的记录。',
  },
};
export default function E2EEModal({ user, currentTheme }) {
  const { status, setupE2EE, unlockWithPin, recoverWithKey } = useE2EE();

  const lang = (typeof window !== 'undefined' && localStorage.getItem('wgen_lang')) || 'id';
  const t = TRANSLATIONS[lang] || TRANSLATIONS.id;

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [generatedRecovery, setGeneratedRecovery] = useState('');
  const [mode, setMode] = useState('pin'); // 'pin' | 'recover'
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Jangan tampilkan modal kalau belum login / sudah unlocked / masih loading
  const isVisible =
    user?.uid &&
    (status === 'needs_setup' || status === 'locked' || Boolean(generatedRecovery));

  if (!isVisible) return null;

  const handleSetup = async (e) => {
    e.preventDefault();
    setError('');
    if (pin.length < 4) return setError(t.errPinMin);
    if (pin !== confirmPin) return setError(t.errPinMismatch);

    setLoading(true);
    try {
      const code = await setupE2EE(pin);
      setGeneratedRecovery(code);
      setPin('');
      setConfirmPin('');
    } catch (err) {
      setError(t.errSetupFailed + (err?.message || 'Error'));
    } finally {
      setLoading(false);
    }
  };

  const handleUnlock = async (e) => {
    e.preventDefault();
    setError('');
    if (!pin) return setError(t.errPinRequired);

    setLoading(true);
    try {
      await unlockWithPin(pin);
      setPin('');
    } catch {
      setError(t.errPinWrong);
    } finally {
      setLoading(false);
    }
  };

  const handleRecover = async (e) => {
    e.preventDefault();
    setError('');
    if (!recoveryInput.trim()) return setError(t.errRecoveryRequired);
    if (pin.length < 4) return setError(t.errNewPinMin);

    setLoading(true);
    try {
      await recoverWithKey(recoveryInput.trim().toUpperCase(), pin);
      setRecoveryInput('');
      setPin('');
      setMode('pin');
    } catch {
      setError(t.errRecoveryInvalid);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(generatedRecovery);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const btnClass = currentTheme?.btn || 'from-emerald-500 to-teal-600';
  const iconClass = currentTheme?.icon || 'text-emerald-400';

  return (
    <AnimatePresence>
      <div
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="fixed inset-0 z-[9995] bg-black/80 backdrop-blur-md flex items-center justify-center p-5"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 12 }}
          className="w-full max-w-xs bg-white dark:bg-gray-900 border border-gray-200 dark:border-emerald-500/20 rounded-3xl p-6 shadow-2xl flex flex-col gap-4"
        >
          {/* MODE 1: TAMPILKAN RECOVERY KEY SETELAH SETUP */}
          {generatedRecovery ? (
            <>
              <div className="flex flex-col items-center text-center gap-2">
                <div className={`p-3 rounded-2xl bg-emerald-500/10 ${iconClass}`}>
                  <ShieldCheck className="w-8 h-8" />
                </div>
                <h3 className="text-sm font-black text-gray-900 dark:text-white">
                  {t.saveRecoveryTitle}
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  {t.saveRecoveryDesc}
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-gray-100 dark:bg-gray-950 border border-emerald-500/30 text-center">
                <code className="text-xs font-mono font-bold tracking-wider text-emerald-600 dark:text-emerald-400 select-all">
                  {generatedRecovery}
                </code>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex-1 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? t.copied : t.copy}
                </button>
                <button
                  type="button"
                  onClick={() => downloadRecoveryKeyFile(generatedRecovery, user?.uid)}
                  className="flex-1 py-2.5 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.download}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setGeneratedRecovery('')}
                className={`w-full py-3 rounded-2xl bg-gradient-to-r ${btnClass} text-white text-xs font-bold shadow-lg cursor-pointer`}
              >
                {t.savedBtn}
              </button>
            </>
          ) : status === 'needs_setup' ? (
            /* MODE 2: USER BARU -> BIKIN PIN E2EE */
            <form onSubmit={handleSetup} className="flex flex-col gap-3">
              <div className="flex flex-col items-center text-center gap-1.5">
                <div className={`p-3 rounded-2xl bg-emerald-500/10 ${iconClass}`}>
                  <Lock className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-black text-gray-900 dark:text-white">
                  {t.setupTitle}
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  {t.setupDesc}
                </p>
              </div>

              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={t.createPinPlaceholder}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-xs text-gray-900 dark:text-white outline-none focus:border-emerald-500"
              />
              <input
                type="password"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                placeholder={t.confirmPinPlaceholder}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-xs text-gray-900 dark:text-white outline-none focus:border-emerald-500"
              />

              {error && (
                <p className="text-[11px] text-rose-500 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`w-full py-3 rounded-2xl bg-gradient-to-r ${btnClass} text-white text-xs font-bold shadow-lg cursor-pointer disabled:opacity-50`}
              >
                {loading ? t.settingUp : t.setupBtn}
              </button>
            </form>
          ) : mode === 'recover' ? (
            /* MODE 3: LUPA PIN -> RECOVERY KEY */
            <form onSubmit={handleRecover} className="flex flex-col gap-3">
              <div className="flex flex-col items-center text-center gap-1.5">
                <div className={`p-3 rounded-2xl bg-emerald-500/10 ${iconClass}`}>
                  <KeyRound className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-black text-gray-900 dark:text-white">
                  {t.recoverTitle}
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {t.recoverDesc}
                </p>
              </div>

              <input
                type="text"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value)}
                placeholder="WGEN-XXXX-XXXX-XXXX"
                dir="ltr"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-xs font-mono text-gray-900 dark:text-white outline-none focus:border-emerald-500 uppercase"
              />
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={t.newPinPlaceholder}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-xs text-gray-900 dark:text-white outline-none focus:border-emerald-500"
              />

              {error && (
                <p className="text-[11px] text-rose-500 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`w-full py-3 rounded-2xl bg-gradient-to-r ${btnClass} text-white text-xs font-bold shadow-lg cursor-pointer disabled:opacity-50`}
              >
                {loading ? t.recovering : t.recoverBtn}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('pin');
                  setError('');
                }}
                className="text-[11px] font-semibold text-gray-500 hover:text-gray-300 cursor-pointer"
              >
                {t.backToPin}
              </button>
            </form>
          ) : (
            /* MODE 4: UNLOCK NORMAL DENGAN PIN */
            <form onSubmit={handleUnlock} className="flex flex-col gap-3">
              <div className="flex flex-col items-center text-center gap-1.5">
                <div className={`p-3 rounded-2xl bg-emerald-500/10 ${iconClass}`}>
                  <Lock className="w-7 h-7" />
                </div>
                <h3 className="text-sm font-black text-gray-900 dark:text-white">
                  {t.unlockTitle}
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  {t.unlockDesc}
                </p>
              </div>

              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={t.enterPinPlaceholder}
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-xs text-gray-900 dark:text-white outline-none focus:border-emerald-500"
              />

              {error && (
                <p className="text-[11px] text-rose-500 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`w-full py-3 rounded-2xl bg-gradient-to-r ${btnClass} text-white text-xs font-bold shadow-lg cursor-pointer disabled:opacity-50`}
              >
                {loading ? t.unlocking : t.unlockBtn}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('recover');
                  setError('');
                }}
                className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {t.forgotPin}
              </button>
            </form>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}