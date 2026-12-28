import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, Lock, KeyRound, Download, Copy, Check, AlertCircle } from 'lucide-react';
import { useE2EE } from './context/E2EEContext';
import { downloadRecoveryKeyFile } from './utils/e2ee';

export default function E2EEModal({ user, currentTheme }) {
  const { status, setupE2EE, unlockWithPin, recoverWithKey } = useE2EE();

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
    if (pin.length < 4) return setError('PIN minimal 4 karakter/angka.');
    if (pin !== confirmPin) return setError('Konfirmasi PIN tidak cocok.');

    setLoading(true);
    try {
      const code = await setupE2EE(pin);
      setGeneratedRecovery(code);
      setPin('');
      setConfirmPin('');
    } catch (err) {
      setError('Gagal membuat enkripsi: ' + (err?.message || 'Error'));
    } finally {
      setLoading(false);
    }
  };

  const handleUnlock = async (e) => {
    e.preventDefault();
    setError('');
    if (!pin) return setError('Masukkan PIN terlebih dahulu.');

    setLoading(true);
    try {
      await unlockWithPin(pin);
      setPin('');
    } catch {
      setError('PIN salah. Coba lagi atau gunakan Recovery Key.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecover = async (e) => {
    e.preventDefault();
    setError('');
    if (!recoveryInput.trim()) return setError('Masukkan Recovery Key.');
    if (pin.length < 4) return setError('PIN baru minimal 4 karakter/angka.');

    setLoading(true);
    try {
      await recoverWithKey(recoveryInput.trim().toUpperCase(), pin);
      setRecoveryInput('');
      setPin('');
      setMode('pin');
    } catch {
      setError('Recovery Key tidak valid.');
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
      <div className="fixed inset-0 z-[9995] bg-black/80 backdrop-blur-md flex items-center justify-center p-5">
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
                  Simpan Recovery Key
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  Kode ini bisa dipakai berkali-kali kalau kamu lupa PIN. Kami tidak menyimpannya di server.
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
                  {copied ? 'Tersalin' : 'Salin'}
                </button>
                <button
                  type="button"
                  onClick={() => downloadRecoveryKeyFile(generatedRecovery, user?.uid)}
                  className="flex-1 py-2.5 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>

              <button
                type="button"
                onClick={() => setGeneratedRecovery('')}
                className={`w-full py-3 rounded-2xl bg-gradient-to-r ${btnClass} text-white text-xs font-bold shadow-lg cursor-pointer`}
              >
                Saya Sudah Simpan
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
                  Aktifkan Kunci E2EE
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                  Buat PIN rahasia supaya hanya kamu yang bisa membaca isi catatan di Turso.
                </p>
              </div>

              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Buat PIN (min. 4 karakter)"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-xs text-gray-900 dark:text-white outline-none focus:border-emerald-500"
              />
              <input
                type="password"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                placeholder="Ulangi PIN"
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
                {loading ? 'Mengamankan...' : 'Buat PIN & Recovery Key'}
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
                  Pulihkan dengan Recovery Key
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Masukkan kode WGEN-XXXX-XXXX-XXXX dan buat PIN baru.
                </p>
              </div>

              <input
                type="text"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value)}
                placeholder="WGEN-XXXX-XXXX-XXXX"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-gray-100 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 text-xs font-mono text-gray-900 dark:text-white outline-none focus:border-emerald-500 uppercase"
              />
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="PIN Baru (min. 4 karakter)"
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
                {loading ? 'Memulihkan...' : 'Reset PIN & Buka Data'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('pin');
                  setError('');
                }}
                className="text-[11px] font-semibold text-gray-500 hover:text-gray-300 cursor-pointer"
              >
                Kembali ke masuk PIN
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
                  Buka Kunci Data (E2EE)
                </h3>
                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                  Masukkan PIN E2EE untuk mendekripsi data kamu.
                </p>
              </div>

              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Masukkan PIN"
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
                {loading ? 'Membuka...' : 'Buka Kunci'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('recover');
                  setError('');
                }}
                className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Lupa PIN? Pakai Recovery Key
              </button>
            </form>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}