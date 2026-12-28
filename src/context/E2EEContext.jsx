import { Capacitor } from '@capacitor/core';
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  generateSalt,
  generateMasterKey,
  wrapMasterKey,
  unwrapMasterKey,
} from '../utils/e2ee';
import {
  getUserSecurityRow,
  saveUserSecurityRow,
  setTursoMasterKey,
  migrateLegacyDataToE2EE,
} from '../lib/turso';

const E2EEContext = createContext(null);

const getLocalKeyName = (uid) => `wgen_e2ee_mk_${uid}`;

// Gunakan URL server Vercel jika berjalan di Android (Capacitor)
const API_BASE = Capacitor.isNativePlatform()
  ? 'https://wgen-psi.vercel.app'
  : '';

const getAutoSecret = async (uid) => {
  const url = `${API_BASE}/api/e2ee-key`;
  console.log('[E2EE] Fetching key from:', url);

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid }),
  });

  const text = await res.text();
  if (!res.ok || text.trim().startsWith('<')) {
    throw new Error(`API bukan JSON (status ${res.status}): ${text.slice(0, 80)}`);
  }

  const data = JSON.parse(text);
  if (!data?.secret) {
    throw new Error('Response API tidak mengandung field secret');
  }
  return data.secret;
};

async function saveMasterKeyLocally(uid, masterKey) {
  const raw = await crypto.subtle.exportKey('raw', masterKey);
  const bytes = new Uint8Array(raw);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  localStorage.setItem(getLocalKeyName(uid), btoa(binary));
}

async function loadMasterKeyLocally(uid) {
  const b64 = localStorage.getItem(getLocalKeyName(uid));
  if (!b64) return null;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', true, ['encrypt', 'decrypt']);
}

function clearLocalMasterKey(uid) {
  if (uid) localStorage.removeItem(getLocalKeyName(uid));
}

export function E2EEProvider({ user, children }) {
  const [masterKey, setMasterKey] = useState(null);
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'unlocked'
  const lastUidRef = useRef(null);

  // Sinkronkan masterKey ke turso.js & jalankan migrasi data lama 1x
  useEffect(() => {
    setTursoMasterKey(masterKey);
    if (masterKey && user?.uid) {
      const flagKey = `wgen_e2ee_migrated_v3_${user.uid}`;
      if (!localStorage.getItem(flagKey)) {
        migrateLegacyDataToE2EE(user.uid).then(() => {
          localStorage.setItem(flagKey, 'true');
        });
      }
    }
  }, [masterKey, user?.uid]);

  // Otomatis aktifkan / muat Master Key setiap kali user login Firebase
  useEffect(() => {
    if (!user?.uid) {
      if (lastUidRef.current) {
        clearLocalMasterKey(lastUidRef.current);
        lastUidRef.current = null;
      }
      setMasterKey(null);
      setStatus('idle');
      return;
    }

    lastUidRef.current = user.uid;
    let cancelled = false;

    (async () => {
      setStatus('loading');
      try {
        // 1. Cek cache lokal dulu biar instan tanpa delay jaringan
        const cachedKey = await loadMasterKeyLocally(user.uid).catch(() => null);
        if (cachedKey && !cancelled) {
          setMasterKey(cachedKey);
          setTursoMasterKey(cachedKey);
          setStatus('unlocked');
          return;
        }

        // 2. Cek apakah sudah ada key di Turso (misal saat ganti HP / login ulang)
        const autoSecret = await getAutoSecret(user.uid);
        const row = await getUserSecurityRow(user.uid);

        if (row?.wrapped_key_pin && row?.kdf_salt) {
          try {
            const key = await unwrapMasterKey(row.wrapped_key_pin, autoSecret, row.kdf_salt);
            await saveMasterKeyLocally(user.uid, key);
            if (!cancelled) {
              setMasterKey(key);
              setTursoMasterKey(key);
              setStatus('unlocked');
            }
            return;
          } catch (unwrapErr) {
            console.warn('[E2EE] Gagal unwrap otomatis, membuat key baru:', unwrapErr);
          }
        }

        // 3. Jika user baru (belum ada baris di Turso), auto-generate key sekarang
        const kdfSalt = generateSalt();
        const newMasterKey = await generateMasterKey();
        const wrappedKey = await wrapMasterKey(newMasterKey, autoSecret, kdfSalt);

        await saveUserSecurityRow({
          uid: user.uid,
          kdfSalt,
          wrappedKeyPin: wrappedKey,
          wrappedKeyRecovery: wrappedKey,
        });

        await saveMasterKeyLocally(user.uid, newMasterKey);

        if (!cancelled) {
          setMasterKey(newMasterKey);
          setTursoMasterKey(newMasterKey);
          setStatus('unlocked');
        }
      } catch (err) {
        console.error('[E2EE] Gagal inisialisasi otomatis:', err);
        if (!cancelled) setStatus('idle');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  return (
    <E2EEContext.Provider
      value={{
        masterKey,
        status,
        isE2EEActive: status === 'unlocked' && Boolean(masterKey),
      }}
    >
      {children}
    </E2EEContext.Provider>
  );
}

export const useE2EE = () => useContext(E2EEContext);