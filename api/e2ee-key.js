import crypto from 'crypto';

export default function handler(req, res) {
  // 1. Izinkan CORS untuk Android Emulator / Capacitor
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // 2. Jawab preflight request (OPTIONS) dari WebView Android
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { uid } = req.body || {};
  if (!uid || typeof uid !== 'string') {
    return res.status(400).json({ error: 'UID wajib diisi' });
  }

  const pepper = process.env.E2EE_PEPPER;
  if (!pepper) {
    return res.status(500).json({ error: 'E2EE_PEPPER belum diset di server' });
  }

  // Hasilkan secret unik & konsisten per user tanpa membocorkan E2EE_PEPPER ke browser
  const derivedSecret = crypto
    .createHmac('sha256', pepper)
    .update(`wgen_auto_n2n_${uid}`)
    .digest('hex');

  return res.status(200).json({ secret: derivedSecret });
}