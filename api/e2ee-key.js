import crypto from 'crypto';

export default function handler(req, res) {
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

  // Hasilkan secret unik & konsisten per user tanpa pernah membocorkan E2EE_PEPPER ke browser
  const derivedSecret = crypto
    .createHmac('sha256', pepper)
    .update(`wgen_auto_n2n_${uid}`)
    .digest('hex');

  return res.status(200).json({ secret: derivedSecret });
}