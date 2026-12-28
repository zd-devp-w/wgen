import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  generateSalt,
  generateMasterKey,
  generateRecoveryKey,
  wrapMasterKey,
  unwrapMasterKey,
} from '../utils/e2ee';
import {
  getUserSecurityRow,
  saveUserSecurityRow,
  updateUserWrappedPin,
  setTursoMasterKey,
} from '../lib/turso';

const E2EEContext = createContext(null);

export function E2EEProvider({ user, children }) {
  const [masterKey, setMasterKey] = useState(null);
  const [securityRow, setSecurityRow] = useState(null);
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'needs_setup' | 'locked' | 'unlocked'
    useEffect(() => {
    setTursoMasterKey(masterKey);
    }, [masterKey]);
  // Cek status E2EE user setiap kali login Firebase berubah
  useEffect(() => {
    if (!user?.uid) {
      setMasterKey(null);
      setSecurityRow(null);
      setStatus('idle');
      return;
    }

    let cancelled = false;
    (async () => {
      setStatus('loading');
      try {
        const row = await getUserSecurityRow(user.uid);
        if (cancelled) return;
        setSecurityRow(row);
        setStatus(row ? 'locked' : 'needs_setup');
      } catch (err) {
        console.error('[E2EE] Gagal cek user_security:', err);
        if (!cancelled) setStatus('idle');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  // 1. Setup E2EE untuk User Baru -> return recoveryKey buat ditampilkan/di-download
  const setupE2EE = async (pin) => {
    if (!user?.uid) throw new Error('User belum login.');
    const kdfSalt = generateSalt();
    const newMasterKey = await generateMasterKey();
    const recoveryKey = generateRecoveryKey();

    const wrappedKeyPin = await wrapMasterKey(newMasterKey, pin, kdfSalt);
    const wrappedKeyRecovery = await wrapMasterKey(newMasterKey, recoveryKey, kdfSalt);

    await saveUserSecurityRow({
      uid: user.uid,
      kdfSalt,
      wrappedKeyPin,
      wrappedKeyRecovery,
    });

    setSecurityRow({
      user_id: user.uid,
      kdf_salt: kdfSalt,
      wrapped_key_pin: wrappedKeyPin,
      wrapped_key_recovery: wrappedKeyRecovery,
    });
    setMasterKey(newMasterKey);
    setStatus('unlocked');

    return recoveryKey;
  };

  // 2. Unlock dengan PIN (Login Normal)
  const unlockWithPin = async (pin) => {
    if (!securityRow) throw new Error('Data keamanan belum dimuat.');
    const key = await unwrapMasterKey(securityRow.wrapped_key_pin, pin, securityRow.kdf_salt);
    setMasterKey(key);
    setStatus('unlocked');
    return key;
  };

  // 3. Recovery pakai Recovery Key + langsung set PIN baru (Recovery Key tetap bisa dipakai terus)
  const recoverWithKey = async (recoveryKey, newPin) => {
    if (!user?.uid || !securityRow) throw new Error('Data keamanan belum dimuat.');
    const normalized = recoveryKey.trim().toUpperCase();
    const key = await unwrapMasterKey(
      securityRow.wrapped_key_recovery,
      normalized,
      securityRow.kdf_salt
    );

    const newWrappedKeyPin = await wrapMasterKey(key, newPin, securityRow.kdf_salt);
    await updateUserWrappedPin({ uid: user.uid, wrappedKeyPin: newWrappedKeyPin });

    setSecurityRow((prev) => ({ ...prev, wrapped_key_pin: newWrappedKeyPin }));
    setMasterKey(key);
    setStatus('unlocked');
    return key;
  };

  // Kunci ulang manual (opsional, hapus key dari RAM)
  const lockVault = () => {
    setMasterKey(null);
    if (securityRow) setStatus('locked');
  };

  return (
    <E2EEContext.Provider
      value={{
        masterKey,
        status, // 'needs_setup' | 'locked' | 'unlocked' | 'loading' | 'idle'
        setupE2EE,
        unlockWithPin,
        recoverWithKey,
        lockVault,
      }}
    >
      {children}
    </E2EEContext.Provider>
  );
}

export const useE2EE = () => useContext(E2EEContext);