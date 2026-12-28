const enc = new TextEncoder();
const dec = new TextDecoder();

const toB64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};
const fromB64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

export const generateSalt = () => toB64(crypto.getRandomValues(new Uint8Array(16)));

// 1. Ubah PIN atau Recovery Key jadi Key Pembungkus (AES-256-GCM)
async function deriveWrappingKey(secret, saltB64) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: fromB64(saltB64),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

// 2. Generate Master Key (DEK) acak 256-bit
export async function generateMasterKey() {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', true, ['encrypt', 'decrypt']);
}

// 3. Generate Recovery Key otomatis yang gampang dibaca
export function generateRecoveryKey() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = crypto.getRandomValues(new Uint8Array(12));
  const code = Array.from(rand, (b) => chars[b % chars.length]).join('');
  return `WGEN-${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}

// 4. Bungkus (encrypt) Master Key pakai PIN atau Recovery Key
export async function wrapMasterKey(masterKey, secret, saltB64) {
  const wrappingKey = await deriveWrappingKey(secret, saltB64);
  const rawMaster = await crypto.subtle.exportKey('raw', masterKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrappingKey, rawMaster);

  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  return toB64(combined);
}

// 5. Buka (decrypt) Master Key pakai PIN atau Recovery Key
export async function unwrapMasterKey(wrappedB64, secret, saltB64) {
  const wrappingKey = await deriveWrappingKey(secret, saltB64);
  const combined = fromB64(wrappedB64);
  const iv = combined.slice(0, 12);
  const cipher = combined.slice(12);

  const rawMaster = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, wrappingKey, cipher);
  return crypto.subtle.importKey('raw', rawMaster, 'AES-GCM', true, ['encrypt', 'decrypt']);
}

// 6. Enkripsi isi kolom sebelum masuk Turso
export async function encryptField(plainText, masterKey) {
  if (!masterKey || plainText === null || plainText === undefined || plainText === '') {
    return plainText;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    masterKey,
    enc.encode(String(plainText))
  );
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  return `enc:v1:${toB64(combined)}`;
}

// 7. Dekripsi isi kolom setelah dari Turso (aman buat data lama yang belum terenkripsi)
export async function decryptField(value, masterKey) {
  if (!masterKey || typeof value !== 'string' || !value.startsWith('enc:v1:')) {
    return value;
  }
  const combined = fromB64(value.slice(7));
  const iv = combined.slice(0, 12);
  const cipher = combined.slice(12);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, masterKey, cipher);
  return dec.decode(plain);
}

// 8. Helper download Recovery Key ke file .txt
export function downloadRecoveryKeyFile(recoveryKey, uid) {
  const content = [
    '=== WGen Note - Recovery Key E2EE ===',
    `UID: ${uid || '-'}`,
    `Recovery Key: ${recoveryKey}`,
    '',
    'Simpan file ini di tempat aman.',
    'Gunakan kode ini jika Anda lupa PIN untuk membuka data terenkripsi.',
    'Recovery Key ini dapat digunakan berkali-kali.',
  ].join('\n');

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'WGen-Recovery-Key.txt';
  a.click();
  URL.revokeObjectURL(url);
}