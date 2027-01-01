// src/utils/qrCrypto.js

export function generateQrLinkKey() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function importKey(hexKey) {
  const cleanHex = String(hexKey || '').trim();
  if (!cleanHex || cleanHex.length !== 32) {
    throw new Error('Format link_key tidak valid (harus 32 karakter hex).');
  }
  const raw = new Uint8Array(cleanHex.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

// Enkripsi teks -> "enc:qr:ivHex:cipherBase64"
export async function encryptQrField(plainText, hexKey) {
  if (plainText === null || plainText === undefined || plainText === '') return plainText;
  if (!hexKey) return plainText;
  const str = String(plainText);
  if (str.startsWith('enc:qr:')) return str; // Hindari double-encrypt

  const key = await importKey(hexKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(str);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  const ivHex = Array.from(iv, (b) => b.toString(16).padStart(2, '0')).join('');
  const cipherBytes = new Uint8Array(cipher);
  let binary = '';
  for (let i = 0; i < cipherBytes.length; i++) {
    binary += String.fromCharCode(cipherBytes[i]);
  }
  return `enc:qr:${ivHex}:${btoa(binary)}`;
}

// Dekripsi "enc:qr:..." -> teks asli
export async function decryptQrField(cipherText, hexKey) {
  if (typeof cipherText !== 'string' || !cipherText.startsWith('enc:qr:')) return cipherText;
  if (!hexKey) return cipherText;

  try {
    const parts = cipherText.split(':');
    if (parts.length < 4) return cipherText;
    const ivHex = parts[2];
    const cipherB64 = parts.slice(3).join(':');

    const key = await importKey(hexKey);
    const iv = new Uint8Array(ivHex.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
    const binary = atob(cipherB64);
    const cipherBytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      cipherBytes[i] = binary.charCodeAt(i);
    }

    const plainBuffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
    return new TextDecoder().decode(plainBuffer);
  } catch (err) {
    console.warn('Gagal dekripsi field QR:', err);
    return cipherText;
  }
}