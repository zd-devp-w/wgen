import { turso } from '../lib/turso';
import {
  generateQrLinkKey,
  encryptQrField,
  decryptQrField
} from '../utils/qrCrypto';

function generateRandomToken(prefix = 'WGN') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `${prefix}-${code}`;
}

// Format Kode Unik 12 karakter alfanumerik: "APP-13BA-1sQ22"
// Format Kode Unik 12 karakter alfanumerik: "APP-13BA-1sQ22"
// Bagian belakang (5 karakter): WAJIB ada minimal 1 angka & maksimal 2 angka
function generateAppId() {
  const digits2 = Math.floor(10 + Math.random() * 90).toString(); // 2 angka (10-99)
  const upperChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const letterChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const numChars = '0123456789';

  // Bagian tengah: 2 huruf besar
  let twoUpper = '';
  for (let i = 0; i < 2; i++) {
    twoUpper += upperChars.charAt(Math.floor(Math.random() * upperChars.length));
  }

  // Bagian belakang (5 karakter): pilih jumlah angka secara acak (1 atau 2)
  const digitCount = Math.random() < 0.5 ? 1 : 2;
  const letterCount = 5 - digitCount;

  const suffixArr = [];
  for (let i = 0; i < digitCount; i++) {
    suffixArr.push(numChars.charAt(Math.floor(Math.random() * numChars.length)));
  }
  for (let i = 0; i < letterCount; i++) {
    suffixArr.push(letterChars.charAt(Math.floor(Math.random() * letterChars.length)));
  }

  // Acak urutan posisi angka & huruf di bagian belakang (Fisher-Yates shuffle)
  for (let i = suffixArr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [suffixArr[i], suffixArr[j]] = [suffixArr[j], suffixArr[i]];
  }

  return `APP-${digits2}${twoUpper}-${suffixArr.join('')}`;
}

// 0a & 0b. Migrasi paralel (1x jalan, tidak bikin loading lama)
let columnsEnsured = false;
export async function ensureQrLinkExtraColumns() {
  return ensureApplicationExtraColumns();
}

export async function ensureApplicationExtraColumns() {
  if (columnsEnsured) return;
  const statements = [
    `ALTER TABLE lender_qr_links ADD COLUMN payment_destination TEXT DEFAULT ''`,
    `ALTER TABLE lender_qr_links ADD COLUMN hotline_enabled INTEGER DEFAULT 1`,
    `ALTER TABLE lender_qr_links ADD COLUMN hotline_label TEXT DEFAULT 'Hotline Bantuan & Konfirmasi'`,
    `ALTER TABLE lender_qr_links ADD COLUMN hotline_phone TEXT DEFAULT ''`,
    `ALTER TABLE lender_qr_links ADD COLUMN hotline_hours TEXT DEFAULT ''`,
    `ALTER TABLE lender_qr_links ADD COLUMN hotline_note TEXT DEFAULT ''`,
    `ALTER TABLE lender_qr_links ADD COLUMN link_key TEXT DEFAULT ''`,
    `ALTER TABLE loan_applications ADD COLUMN reward_percent REAL DEFAULT 12.5`,
    `ALTER TABLE loan_applications ADD COLUMN contract_type TEXT DEFAULT 'secured_collateral'`,
    `ALTER TABLE loan_applications ADD COLUMN collateral_value REAL DEFAULT 0`,
    `ALTER TABLE loan_applications ADD COLUMN counter_principal_amount REAL DEFAULT 0`,
    `ALTER TABLE loan_applications ADD COLUMN principal_add_requests INTEGER DEFAULT 0`,
    `ALTER TABLE loan_applications ADD COLUMN photo_collateral_2 TEXT`,
    `ALTER TABLE loan_applications ADD COLUMN debtor_fingerprint TEXT`,
    `ALTER TABLE loan_applications ADD COLUMN debtor_signature TEXT`,
    `ALTER TABLE loan_applications ADD COLUMN rejection_reason TEXT`,
    `ALTER TABLE loan_applications ADD COLUMN collateral_feedback TEXT`,
    `ALTER TABLE loan_applications ADD COLUMN paid_amount REAL DEFAULT 0`,
    `ALTER TABLE loan_applications ADD COLUMN paid_installments INTEGER DEFAULT 0`,
    `ALTER TABLE loan_applications ADD COLUMN installment_history TEXT DEFAULT '[]'`,
    `ALTER TABLE loan_applications ADD COLUMN payment_destination TEXT DEFAULT ''`,
    `ALTER TABLE loan_applications ADD COLUMN debtor_account_info TEXT DEFAULT ''`,
    `ALTER TABLE loan_applications ADD COLUMN updated_at TEXT`,
    `CREATE TABLE IF NOT EXISTS deleted_loan_tickets (
      id TEXT PRIMARY KEY,
      deleted_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`
  ];

  await Promise.allSettled(statements.map((sql) => turso.execute(sql)));
  columnsEnsured = true;
}

// 0c. Migrasi aman: Pastikan tabel khusus bukti drop jaminan tersedia di Turso
let dropTableEnsured = false;
export async function ensureCollateralDropTable() {
  if (dropTableEnsured) return;
  await turso.execute(`
    CREATE TABLE IF NOT EXISTS collateral_drop_proofs (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL,
      lender_uid TEXT NOT NULL,
      borrower_name TEXT,
      borrower_phone TEXT,
      collateral_desc TEXT,
      drop_note TEXT,
      proof_image TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      verified_at TEXT
    )
  `);
  dropTableEnsured = true;
}

// 1. Ambil QR Link aktif milik user, atau buat baru jika belum ada
export async function getOrCreateLenderQrLink({
  lenderUid,
  lenderName = '',
  defaultCurrency = 'IDR',
  isMicro = false,
  paymentDestination = ''
}) {
  if (!lenderUid) throw new Error('User UID tidak ditemukan.');
  await ensureQrLinkExtraColumns();

  const existing = await turso.execute({
    sql: `SELECT * FROM lender_qr_links WHERE lender_uid = ? ORDER BY created_at DESC LIMIT 1`,
    args: [lenderUid]
  });

  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    let updatedRow = { ...row };

    if (!row.link_key) {
      const freshKey = generateQrLinkKey();
      await turso.execute({
        sql: `UPDATE lender_qr_links SET link_key = ? WHERE token = ?`,
        args: [freshKey, row.token]
      });
      updatedRow.link_key = freshKey;
    }

    if (paymentDestination && !row.payment_destination) {
      await turso.execute({
        sql: `UPDATE lender_qr_links SET payment_destination = ? WHERE token = ?`,
        args: [paymentDestination.trim(), row.token]
      });
      updatedRow.payment_destination = paymentDestination.trim();
    }
    return updatedRow;
  }

  const newToken = generateRandomToken('WGN');
  const newLinkKey = generateQrLinkKey();
  const resolvedDest = (paymentDestination || '').trim();
  const prevHotline = {
    enabled: 1,
    label: 'Hotline Bantuan & Konfirmasi',
    phone: '',
    hours: '',
    note: ''
  };

  await turso.execute({
    sql: `INSERT INTO lender_qr_links (
            token, lender_uid, lender_name, default_currency, is_micro,
            payment_destination, link_key, hotline_enabled, hotline_label, hotline_phone, hotline_hours, hotline_note, is_active
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    args: [
      newToken,
      lenderUid,
      lenderName,
      defaultCurrency,
      isMicro ? 1 : 0,
      resolvedDest,
      newLinkKey,
      prevHotline.enabled,
      prevHotline.label,
      prevHotline.phone,
      prevHotline.hours,
      prevHotline.note
    ]
  });
  const created = await turso.execute({
    sql: `SELECT * FROM lender_qr_links WHERE token = ?`,
    args: [newToken]
  });
  return created.rows[0];
}

// 2. Update pengaturan QR Link
export async function updateLenderQrSettings(
  token,
  {
    lenderName,
    defaultCurrency,
    isMicro,
    isActive,
    paymentDestination,
    payment_destination,
    paymentAccountInfo,
    hotlineEnabled,
    hotlineLabel,
    hotlinePhone,
    hotlineHours,
    hotlineNote
  } = {}
) {
  await ensureApplicationExtraColumns();
  const normalizedToken = String(token || '').trim().toUpperCase();
  const rawDest =
    paymentDestination !== undefined
      ? paymentDestination
      : payment_destination !== undefined
      ? payment_destination
      : paymentAccountInfo !== undefined
      ? paymentAccountInfo
      : null;

  const destVal = rawDest !== null ? String(rawDest).trim() : null;

  const hEnabledVal =
    typeof hotlineEnabled === 'boolean'
      ? hotlineEnabled
        ? 1
        : 0
      : typeof hotlineEnabled === 'number'
      ? hotlineEnabled
      : null;

  const hLabelVal = hotlineLabel !== undefined && hotlineLabel !== null ? String(hotlineLabel).trim() : null;
  const hPhoneVal = hotlinePhone !== undefined && hotlinePhone !== null ? String(hotlinePhone).trim() : null;
  const hHoursVal = hotlineHours !== undefined && hotlineHours !== null ? String(hotlineHours).trim() : null;
  const hNoteVal = hotlineNote !== undefined && hotlineNote !== null ? String(hotlineNote).trim() : null;

  await turso.execute({
    sql: `UPDATE lender_qr_links
          SET lender_name = COALESCE(?, lender_name),
              default_currency = COALESCE(?, default_currency),
              is_micro = COALESCE(?, is_micro),
              is_active = COALESCE(?, is_active),
              payment_destination = COALESCE(?, payment_destination),
              hotline_enabled = COALESCE(?, hotline_enabled),
              hotline_label = COALESCE(?, hotline_label),
              hotline_phone = COALESCE(?, hotline_phone),
              hotline_hours = COALESCE(?, hotline_hours),
              hotline_note = COALESCE(?, hotline_note)
          WHERE UPPER(TRIM(token)) = ?`,
    args: [
      lenderName ?? null,
      defaultCurrency ?? null,
      typeof isMicro === 'boolean' ? (isMicro ? 1 : 0) : null,
      typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
      destVal,
      hEnabledVal,
      hLabelVal,
      hPhoneVal,
      hHoursVal,
      hNoteVal,
      normalizedToken
    ]
  });

  if (destVal !== null && destVal !== '') {
    await turso.execute({
      sql: `UPDATE loan_applications
            SET payment_destination = ?
            WHERE UPPER(TRIM(qr_token)) = ?`,
      args: [destVal, normalizedToken]
    });
  }
}

// 3. Buat ulang token baru
export async function regenerateLenderQrLink({
  lenderUid,
  lenderName = '',
  defaultCurrency = 'IDR',
  isMicro = false,
  paymentDestination = ''
}) {
  await ensureQrLinkExtraColumns();

  let resolvedDest = (paymentDestination || '').trim();
  let prevHotline = {
    enabled: 1,
    label: 'Hotline Bantuan & Konfirmasi',
    phone: '',
    hours: '',
    note: ''
  };

  if (lenderUid) {
    const prev = await turso.execute({
      sql: `SELECT payment_destination, hotline_enabled, hotline_label, hotline_phone, hotline_hours, hotline_note
            FROM lender_qr_links
            WHERE lender_uid = ?
            ORDER BY created_at DESC LIMIT 1`,
      args: [lenderUid]
    });
    const row = prev.rows?.[0];
    if (row) {
      if (!resolvedDest) {
        resolvedDest = (row.payment_destination || '').trim();
      }
      prevHotline = {
        enabled: row.hotline_enabled !== undefined ? Number(row.hotline_enabled) : 1,
        label: row.hotline_label || 'Hotline Bantuan & Konfirmasi',
        phone: row.hotline_phone || '',
        hours: row.hotline_hours || '',
        note: row.hotline_note || ''
      };
    }
  }

  await turso.execute({
    sql: `UPDATE lender_qr_links SET is_active = 0 WHERE lender_uid = ?`,
    args: [lenderUid]
  });

  const newToken = generateRandomToken('WGN');
  await turso.execute({
    sql: `INSERT INTO lender_qr_links (
            token, lender_uid, lender_name, default_currency, is_micro,
            payment_destination, hotline_enabled, hotline_label, hotline_phone, hotline_hours, hotline_note, is_active
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
    args: [
      newToken,
      lenderUid,
      lenderName,
      defaultCurrency,
      isMicro ? 1 : 0,
      resolvedDest,
      prevHotline.enabled,
      prevHotline.label,
      prevHotline.phone,
      prevHotline.hours,
      prevHotline.note
    ]
  });

  const created = await turso.execute({
    sql: `SELECT * FROM lender_qr_links WHERE token = ?`,
    args: [newToken]
  });
  return created.rows[0];
}

// 4. Validasi token saat calon peminjam membuka link /apply?token=...
export async function getQrLinkByToken(token) {
  if (!token) return null;
  await ensureQrLinkExtraColumns();
  const res = await turso.execute({
    sql: `SELECT token, lender_uid, lender_name, default_currency, is_micro,
                 payment_destination,link_key, hotline_enabled, hotline_label, hotline_phone, hotline_hours, hotline_note, is_active
          FROM lender_qr_links
          WHERE UPPER(TRIM(token)) = ? LIMIT 1`,
    args: [token.trim().toUpperCase()]
  });
  if (res.rows.length === 0) return null;
  return res.rows[0];
}
// 4b. Ambil QR Link aktif berdasarkan lender_uid (dipakai saat auto-switch server di LoanApplyPage)
export async function getQrLinkByLenderUid(lenderUid) {
  if (!lenderUid) return null;
  await ensureQrLinkExtraColumns();
  const res = await turso.execute({
    sql: `SELECT token, lender_uid, lender_name, default_currency, is_micro,
                 payment_destination, link_key, hotline_enabled, hotline_label, hotline_phone, hotline_hours, hotline_note, is_active
          FROM lender_qr_links
          WHERE lender_uid = ? AND is_active = 1
          ORDER BY created_at DESC LIMIT 1`,
    args: [String(lenderUid).trim()]
  });
  return res.rows?.[0] || null;
}

// 5. Kirim pengajuan pinjaman lengkap dari form publik ke akun lender terkait
export async function submitLoanApplication(payload) {
  await ensureApplicationExtraColumns();

  const qrInfo = await getQrLinkByToken(payload.qrToken);
  if (!qrInfo || Number(qrInfo.is_active) !== 1) {
    throw new Error('Link pengajuan tidak valid atau sudah dinonaktifkan oleh pemberi pinjaman.');
  }

  const id = generateAppId(); // 17 karakter: APP-12345670-ASWas2
  const nowIso = new Date().toISOString();
  const isWithCollateral =
    payload.contractType === 'secured_collateral' || Boolean(payload.hasCollateral);
  const resolvedContractType =
    payload.contractType || (isWithCollateral ? 'secured_collateral' : 'standard_unsecured');
  const defaultReward = resolvedContractType === 'standard_unsecured' ? 20 : 12.5;
  const resolvedRewardPercent =
    payload.rewardPercent !== undefined && payload.rewardPercent !== ''
      ? Number(payload.rewardPercent)
      : defaultReward;

  const resolvedPaymentDestination = (
    payload.paymentDestination ||
    payload.payment_destination ||
    qrInfo.payment_destination ||
    ''
  ).trim();

  const resolvedDebtorAccount = (
    payload.debtorAccountInfo ||
    payload.debtor_account_info ||
    payload.borrowerAccountInfo ||
    payload.borrower_account_info ||
    payload.disbursementAccount ||
    payload.disbursement_account ||
    ''
  ).trim();

  const resolvedDebtorFingerprint = payload.debtorFingerprint || payload.debtor_fingerprint || '';
  const resolvedDebtorSignature = payload.debtorSignature || payload.debtor_signature || '';

  const activeKey = payload.linkKey || qrInfo.link_key || '';
  const encBorrowerName = await encryptQrField(payload.borrowerName.trim(), activeKey);
  const encDebtorId = await encryptQrField((payload.debtorId || '').trim(), activeKey);
  const encDebtorAddress = await encryptQrField((payload.debtorAddress || '').trim(), activeKey);
  const encBorrowerPhone = await encryptQrField(payload.borrowerPhone.trim(), activeKey);
  const encEmergencyPhone = await encryptQrField((payload.emergencyPhone || '').trim(), activeKey);
  const encDebtorAccount = await encryptQrField(resolvedDebtorAccount, activeKey);
  const encNotes = await encryptQrField((payload.notes || '').trim(), activeKey);

  await turso.execute({
    sql: `INSERT INTO loan_applications (
            id, qr_token, lender_uid, borrower_name, debtor_id, debtor_address,
            borrower_phone, emergency_phone, requested_amount, currency,
            reward_percent, contract_type, tenor_months, is_installment,
            has_collateral, collateral_desc, collateral_value,
            photo_id, photo_selfie, photo_selfie_id,
            debtor_fingerprint, debtor_signature,
            photo_collateral_1, photo_collateral_2,
            notes, payment_destination, debtor_account_info, status, paid_amount, paid_installments, installment_history, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 0, '[]', ?)`,
    args: [
      id,
      qrInfo.token,
      qrInfo.lender_uid,
      encBorrowerName,
      encDebtorId,
      encDebtorAddress,
      encBorrowerPhone,
      encEmergencyPhone,
      Number(payload.requestedAmount) || 0,
      payload.currency || qrInfo.default_currency || 'IDR',
      resolvedRewardPercent,
      resolvedContractType,
      Number(payload.tenorMonths) || 1,
      payload.isInstallment ? 1 : 0,
      isWithCollateral ? 1 : 0,
      isWithCollateral ? (payload.collateralDesc || '').trim() : '',
      isWithCollateral ? Number(payload.collateralValue) || 0 : 0,
      payload.photoId || '',
      payload.photoSelfie || '',
      payload.photoSelfieId || '',
      resolvedDebtorFingerprint,
      resolvedDebtorSignature,
      isWithCollateral ? (payload.photoCollateral1 || '') : '',
      isWithCollateral ? (payload.photoCollateral2 || '') : '',
      encNotes,
      resolvedPaymentDestination,
      encDebtorAccount,
      nowIso
    ]
  });

  return {
    id,
    lenderName: qrInfo.lender_name,
    paymentDestination: resolvedPaymentDestination,
    debtorAccountInfo: resolvedDebtorAccount
  };
}

// Helper internal dekripsi
async function decryptAppFields(row, linkKey) {
  if (!row || !linkKey) return row;
  const [
    borrower_name,
    debtor_id,
    debtor_address,
    borrower_phone,
    emergency_phone,
    debtor_account_info,
    notes
  ] = await Promise.all([
    decryptQrField(row.borrower_name, linkKey),
    decryptQrField(row.debtor_id, linkKey),
    decryptQrField(row.debtor_address, linkKey),
    decryptQrField(row.borrower_phone, linkKey),
    decryptQrField(row.emergency_phone, linkKey),
    decryptQrField(row.debtor_account_info, linkKey),
    decryptQrField(row.notes, linkKey)
  ]);

  return {
    ...row,
    borrower_name,
    debtor_id,
    debtor_address,
    borrower_phone,
    emergency_phone,
    debtor_account_info,
    debtorAccountInfo: debtor_account_info,
    notes
  };
}

// Helper internal
async function hydrateApplicationRecord(row) {
  if (!row) return null;

  const resolvedDebtorAcc =
    row.debtor_account_info ||
    row.debtorAccountInfo ||
    row.borrower_account_info ||
    row.borrowerAccountInfo ||
    '';

  const enriched = {
    ...row,
    debtor_account_info: resolvedDebtorAcc,
    debtorAccountInfo: resolvedDebtorAcc,
    debtor_fingerprint: row.debtor_fingerprint || row.debtorFingerprint || '',
    debtorFingerprint: row.debtor_fingerprint || row.debtorFingerprint || '',
    debtor_signature: row.debtor_signature || row.debtorSignature || '',
    debtorSignature: row.debtor_signature || row.debtorSignature || ''
  };

  if (!enriched.qr_token && !enriched.lender_uid) return enriched;

  try {
    const qrRes = enriched.qr_token
      ? await turso.execute({
          sql: `SELECT payment_destination, link_key, hotline_enabled, hotline_label, hotline_phone, hotline_hours, hotline_note
                FROM lender_qr_links
                WHERE UPPER(TRIM(token)) = ? LIMIT 1`,
          args: [String(enriched.qr_token).trim().toUpperCase()]
        })
      : await turso.execute({
          sql: `SELECT payment_destination, link_key, hotline_enabled, hotline_label, hotline_phone, hotline_hours, hotline_note
                FROM lender_qr_links
                WHERE lender_uid = ? ORDER BY created_at DESC LIMIT 1`,
          args: [String(enriched.lender_uid).trim()]
        });

    const qrRow = qrRes.rows?.[0];
    if (!qrRow) return enriched;

    const dest =
      enriched.payment_destination && String(enriched.payment_destination).trim()
        ? enriched.payment_destination
        : qrRow.payment_destination || '';

    const merged = {
      ...enriched,
      payment_destination: dest,
      hotline_enabled: qrRow.hotline_enabled ?? 1,
      hotline_label: qrRow.hotline_label || 'Hotline Bantuan & Konfirmasi',
      hotline_phone: qrRow.hotline_phone || '',
      hotline_hours: qrRow.hotline_hours || '',
      hotline_note: qrRow.hotline_note || ''
    };

    return await decryptAppFields(merged, qrRow.link_key);
  } catch {
    return enriched;
  }
}
// 6. Ambil daftar pengajuan masuk (ringan & cepat tanpa menarik foto KTP/Selfie raksasa di awal)
export async function getIncomingApplications(lenderUid, statusFilter = 'pending') {
  if (!lenderUid) return [];
  await ensureApplicationExtraColumns();

  const lightColumns = `
    id, qr_token, lender_uid, borrower_name, debtor_id, debtor_address,
    borrower_phone, emergency_phone, requested_amount, currency,
    reward_percent, contract_type, tenor_months, is_installment,
    has_collateral, collateral_desc, collateral_value, counter_principal_amount,
    principal_add_requests, debtor_fingerprint, debtor_signature,
    rejection_reason, collateral_feedback, notes, payment_destination, debtor_account_info,
    status, paid_amount, paid_installments, installment_history,
    created_at, updated_at
  `;

  const [res, qrRes] = await Promise.all([
    statusFilter === 'all'
      ? turso.execute({
          sql: `SELECT ${lightColumns} FROM loan_applications
                WHERE lender_uid = ? AND status NOT IN ('rejected', 'settled_deleted', 'cancelled', 'deleted')
                ORDER BY created_at DESC`,
          args: [lenderUid]
        })
      : turso.execute({
          sql: `SELECT ${lightColumns} FROM loan_applications
                WHERE lender_uid = ? AND status = ?
                ORDER BY created_at DESC`,
          args: [lenderUid, statusFilter]
        }),
    turso.execute({
      sql: `SELECT token, payment_destination, link_key, hotline_enabled, hotline_label, hotline_phone, hotline_hours, hotline_note
            FROM lender_qr_links WHERE lender_uid = ? ORDER BY created_at DESC LIMIT 1`,
      args: [lenderUid]
    })
  ]);

  const qrRow = qrRes.rows?.[0] || {};
  return Promise.all(
    res.rows.map((row) => {
      const resolvedDebtorAcc = row.debtor_account_info || '';
      const merged = {
        ...row,
        debtor_account_info: resolvedDebtorAcc,
        debtorAccountInfo: resolvedDebtorAcc,
        debtor_fingerprint: row.debtor_fingerprint || '',
        debtorFingerprint: row.debtor_fingerprint || '',
        debtor_signature: row.debtor_signature || '',
        debtorSignature: row.debtor_signature || '',
        payment_destination:
          row.payment_destination && String(row.payment_destination).trim()
            ? row.payment_destination
            : qrRow.payment_destination || '',
        hotline_enabled: qrRow.hotline_enabled ?? 1,
        hotline_label: qrRow.hotline_label || 'Hotline Bantuan & Konfirmasi',
        hotline_phone: qrRow.hotline_phone || '',
        hotline_hours: qrRow.hotline_hours || '',
        hotline_note: qrRow.hotline_note || ''
      };
      return decryptAppFields(merged, qrRow.link_key);
    })
  );
}

// 7. Ubah status pengajuan sederhana
export async function updateApplicationStatus(applicationId, status) {
  await ensureApplicationExtraColumns();
  const nowIso = new Date().toISOString();
  await turso.execute({
    sql: `UPDATE loan_applications SET status = ?, updated_at = ? WHERE id = ?`,
    args: [status, nowIso, applicationId]
  });
}

// 8. Ambil status pengajuan berdasarkan ID Tiket
// Default ringan (includeMedia = false). Kirim includeMedia = true saat kreditur Review & Setujui.
export async function getLoanApplicationById(applicationId, { includeMedia = false } = {}) {
  if (!applicationId) return null;
  const cleanId = applicationId.trim();

  const statusColumns = `
    id, qr_token, lender_uid, borrower_name, debtor_id, debtor_address,
    borrower_phone, emergency_phone,
    requested_amount, currency, reward_percent, contract_type,
    tenor_months, is_installment, has_collateral, collateral_desc,
    collateral_value, counter_principal_amount, principal_add_requests,
    rejection_reason, collateral_feedback, notes,
    payment_destination, debtor_account_info, status,
    paid_amount, paid_installments, installment_history,
    created_at, updated_at
  `;

  const res = await turso.execute({
    sql: includeMedia
      ? `SELECT * FROM loan_applications WHERE id = ? LIMIT 1`
      : `SELECT ${statusColumns} FROM loan_applications WHERE id = ? LIMIT 1`,
    args: [cleanId]
  });
  const row = res.rows?.[0] || null;
  if (row) {
    return hydrateApplicationRecord(row);
  }

  // Cek apakah tiket ini pernah ada dan sudah dihapus permanen setelah transaksi selesai
  try {
    const delRes = await turso.execute({
      sql: `SELECT id, deleted_at FROM deleted_loan_tickets WHERE id = ? LIMIT 1`,
      args: [cleanId]
    });
    if (delRes.rows.length > 0) {
      return {
        id: delRes.rows[0].id,
        status: 'deleted_settled',
        deleted_at: delRes.rows[0].deleted_at
      };
    }
  } catch {
    // Abaikan jika tabel deleted_loan_tickets belum dibuat
  }

  return null;
}

// 9. Sistem Lelang, Persetujuan Tenor, Upgrade Multi-Opsi & Pengajuan Pengambilan Jaminan
export async function resubmitLoanCounterOffer(
  applicationId,
  newRewardPercent,
  extraPayload = {}
) {
  await ensureApplicationExtraColumns();
  const existing = await getLoanApplicationById(applicationId);
  if (!existing || existing.status === 'deleted_settled') {
    throw new Error('Tiket pengajuan tidak ditemukan.');
  }

  const nowIso = new Date().toISOString();
  const auctionType = extraPayload.auctionType || 'reward_percent';
  const resolvedRewardPct =
    newRewardPercent !== undefined && newRewardPercent !== null && newRewardPercent !== ''
      ? Number(newRewardPercent)
      : Number(existing.reward_percent ?? 12.5);

  // Debitur mengajukan form jadwal pengambilan barang jaminan setelah pinjaman lunas
  if (auctionType === 'confirm_collateral_pickup') {
    const pickupSummary = `[PENGAJUAN AMBIL JAMINAN] Tanggal: ${extraPayload.pickupDate || '-'} Jam ${
      extraPayload.pickupTime || '-'
    } | Metode: ${extraPayload.pickupMethod || '-'} | Penerima: ${
      extraPayload.receiverName || '-'
    }${extraPayload.pickupNotes ? ` | Catatan: ${extraPayload.pickupNotes}` : ''}`;

    await turso.execute({
      sql: `UPDATE loan_applications
            SET status = 'collateral_pickup_requested',
                collateral_feedback = COALESCE(NULLIF(collateral_feedback, '') || '\n\n', '') || ?,
                updated_at = ?
            WHERE id = ?`,
      args: [pickupSummary, nowIso, applicationId]
    });
    return { success: true, status: 'collateral_pickup_requested' };
  }

  // Fallback jika ada pemanggilan lama dengan request_collateral_pickup
  if (auctionType === 'request_collateral_pickup') {
    const pickupDate = (extraPayload.pickupDate || '').trim();
    const pickupNote = (extraPayload.pickupNote || '').trim();
    const infoMsg = `[PERMINTAAN PENGAMBILAN JAMINAN DIAJUKAN DEBITUR]\nJadwal Pengambilan: ${
      pickupDate || '-'
    }${pickupNote ? `\nCatatan Debitur: ${pickupNote}` : ''}`;

    await turso.execute({
      sql: `UPDATE loan_applications
            SET status = 'collateral_pickup_requested',
                collateral_feedback = ?,
                updated_at = ?
            WHERE id = ?`,
      args: [infoMsg, nowIso, applicationId]
    });
    return { status: 'collateral_pickup_requested' };
  }

  if (auctionType === 'accept_tenor_offer') {
    const agreedTenor = Math.max(
      1,
      Number(extraPayload.tenorMonths || existing.tenor_months || 1)
    );
    await turso.execute({
      sql: `UPDATE loan_applications
            SET tenor_months = ?,
                status = 'borrower_agreed',
                rejection_reason = ?,
                updated_at = ?
            WHERE id = ?`,
      args: [
        agreedTenor,
        `Debitur menyetujui ketentuan tenor final (${agreedTenor} bulan).`,
        nowIso,
        applicationId
      ]
    });
    return { tenorMonths: agreedTenor, status: 'borrower_agreed' };
  }

  if (auctionType === 'reject_tenor_offer') {
    const rejectedTenor = Math.max(
      1,
      Number(extraPayload.tenorMonths || existing.tenor_months || 1)
    );
    await turso.execute({
      sql: `UPDATE loan_applications
            SET status = 'rejected',
                rejection_reason = ?,
                updated_at = ?
            WHERE id = ?`,
      args: [
        `Debitur menolak ketentuan tenor final (${rejectedTenor} bulan).`,
        nowIso,
        applicationId
      ]
    });
    return { status: 'rejected' };
  }

  if (auctionType === 'request_add_principal') {
    const currentAddCount = Number(existing.principal_add_requests || 0);
    if (currentAddCount >= 5) {
      throw new Error('Kesempatan Minta Tambah sudah habis (maksimal 5x). Silakan pilih Oke atau Tolak.');
    }
    const nextAddCount = currentAddCount + 1;
    const prevNote = existing.rejection_reason ? `${existing.rejection_reason} | ` : '';
    const updatedNote = `${prevNote}Debitur meminta tambah nominal pokok (pengajuan #${nextAddCount}/5).`;

    await turso.execute({
      sql: `UPDATE loan_applications
            SET principal_add_requests = ?,
                status = 'pending',
                rejection_reason = ?,
                updated_at = ?
            WHERE id = ?`,
      args: [nextAddCount, updatedNote, nowIso, applicationId]
    });
    return { principalAddRequests: nextAddCount };
  }

  if (auctionType === 'accept_revised_principal') {
    const revisedAmt = Number(
      extraPayload.requestedAmount ||
        existing.counter_principal_amount ||
        existing.requested_amount ||
        0
    );
    await turso.execute({
      sql: `UPDATE loan_applications
            SET requested_amount = ?,
                counter_principal_amount = 0,
                status = 'pending',
                rejection_reason = 'Debitur menyetujui (Oke) nominal pokok penawaran.',
                updated_at = ?
            WHERE id = ?`,
      args: [revisedAmt, nowIso, applicationId]
    });
    return;
  }

  if (auctionType === 'reject_revised_principal') {
    await turso.execute({
      sql: `UPDATE loan_applications
            SET status = 'counter_offer',
                rejection_reason = 'Debitur menolak nominal pokok penawaran.',
                updated_at = ?
            WHERE id = ?`,
      args: [nowIso, applicationId]
    });
    return;
  }

  if (auctionType === 'principal_amount') {
    const nextPrincipal = Number(extraPayload.requestedAmount);
    if (isNaN(nextPrincipal) || nextPrincipal <= 0) {
      throw new Error('Nominal pokok pinjaman baru tidak valid.');
    }
    await turso.execute({
      sql: `UPDATE loan_applications
            SET requested_amount = ?,
                counter_principal_amount = 0,
                reward_percent = ?,
                status = 'pending',
                rejection_reason = NULL,
                updated_at = ?
            WHERE id = ?`,
      args: [nextPrincipal, resolvedRewardPct, nowIso, applicationId]
    });
    return;
  }

  if (auctionType === 'collateral_value') {
    const nextDesc = (extraPayload.collateralDesc || existing.collateral_desc || '').trim();
    await turso.execute({
      sql: `UPDATE loan_applications
            SET collateral_desc = ?,
                status = 'pending',
                rejection_reason = NULL,
                updated_at = ?
            WHERE id = ?`,
      args: [nextDesc, nowIso, applicationId]
    });
    return;
  }

  if (auctionType === 'upgrade_to_collateral') {
    const nextDesc = (extraPayload.collateralDesc || '').trim();
    if (!nextDesc) {
      throw new Error('Rincian barang jaminan wajib diisi.');
    }
    if (!extraPayload.photoCollateral1 || !extraPayload.photoCollateral2) {
      throw new Error('Kedua foto bukti barang jaminan wajib dilampirkan.');
    }
    await turso.execute({
      sql: `UPDATE loan_applications
            SET contract_type = 'secured_collateral',
                has_collateral = 1,
                collateral_desc = ?,
                photo_collateral_1 = ?,
                photo_collateral_2 = ?,
                status = 'pending',
                rejection_reason = NULL,
                updated_at = ?
            WHERE id = ?`,
      args: [
        nextDesc,
        extraPayload.photoCollateral1,
        extraPayload.photoCollateral2,
        nowIso,
        applicationId
      ]
    });
    return;
  }

  if (auctionType === 'collateral_drop_proof') {
    const dropNote = (extraPayload.collateralDropProofNote || '').trim();
    const dropPhoto = extraPayload.collateralDropProofPhoto || '';

    await submitCollateralDropProof({
      applicationId,
      lenderUid: existing.lender_uid,
      borrowerName: existing.borrower_name,
      borrowerPhone: existing.borrower_phone,
      collateralDesc: existing.collateral_desc,
      dropNote,
      proofImage: dropPhoto
    });
    return;
  }

  // Default: Lelang Imbalan Jasa (reward_percent)
  await turso.execute({
    sql: `UPDATE loan_applications
          SET reward_percent = ?,
              status = 'pending',
              rejection_reason = NULL,
              updated_at = ?
          WHERE id = ?`,
    args: [resolvedRewardPct, nowIso, applicationId]
  });
}

// 10. Kreditur memberi feedback
export async function updateApplicationFeedback({
  applicationId,
  status,
  rejectionReason = null,
  collateralFeedback = null,
  counterPrincipalAmount = null,
  approvedTenorMonths = null,
  paymentDestination = null
}) {
  await ensureApplicationExtraColumns();
  const nowIso = new Date().toISOString();
  const resolvedTenor =
    approvedTenorMonths !== null &&
    approvedTenorMonths !== undefined &&
    Number(approvedTenorMonths) > 0
      ? Number(approvedTenorMonths)
      : null;

  await turso.execute({
    sql: `UPDATE loan_applications
          SET status = COALESCE(?, status),
              tenor_months = COALESCE(?, tenor_months),
              rejection_reason = ?,
              collateral_feedback = COALESCE(?, collateral_feedback),
              counter_principal_amount = COALESCE(?, counter_principal_amount),
              payment_destination = COALESCE(NULLIF(?, ''), payment_destination),
              updated_at = ?
          WHERE id = ?`,
    args: [
      status,
      resolvedTenor,
      rejectionReason,
      collateralFeedback,
      counterPrincipalAmount,
      paymentDestination ? String(paymentDestination).trim() : '',
      nowIso,
      applicationId
    ]
  });
}

// 11. Peminjam melapor sudah transfer cicilan
export async function submitInstallmentPaymentReport(
  applicationId,
  { installmentNumber, amount, transferMethod, notes = '', proofImage = '' }
) {
  await ensureApplicationExtraColumns();
  const app = await getLoanApplicationById(applicationId);
  if (!app || app.status === 'deleted_settled') throw new Error('Tiket pengajuan tidak ditemukan.');

  const lockedMethod = (app.payment_destination || transferMethod || '').trim();

  let history = [];
  try {
    history = JSON.parse(app.installment_history || '[]');
    if (!Array.isArray(history)) history = [];
  } catch {
    history = [];
  }

  const newEntry = {
    id: `PAY-${Date.now()}`,
    installmentNumber: Number(installmentNumber) || 1,
    amount: Number(amount) || 0,
    transferMethod: lockedMethod,
    notes: (notes || '').trim(),
    proofImage: proofImage || '',
    submittedAt: new Date().toISOString(),
    status: 'pending_verification'
  };

  const filtered = history.filter(
    (item) =>
      !(
        Number(item.installmentNumber) === newEntry.installmentNumber &&
        item.status === 'pending_verification'
      )
  );
  const updatedHistory = [newEntry, ...filtered];
  const nowIso = new Date().toISOString();

  await turso.execute({
    sql: `UPDATE loan_applications
          SET installment_history = ?,
              updated_at = ?
          WHERE id = ?`,
    args: [JSON.stringify(updatedHistory), nowIso, applicationId]
  });

  return updatedHistory;
}

// 12. Kreditur mengonfirmasi cicilan masuk
export async function recordVerifiedInstallmentPayment({
  applicationId,
  amountReceived,
  installmentNumber = null,
  note = ''
}) {
  await ensureApplicationExtraColumns();
  const app = await getLoanApplicationById(applicationId);
  if (!app || app.status === 'deleted_settled') throw new Error('Tiket pengajuan tidak ditemukan.');

  const principal = Number(app.requested_amount || 0);
  const rewardPct = Number(app.reward_percent ?? 12.5);
  const totalDue = principal + (principal * rewardPct) / 100;
  const tenor = Math.max(1, Number(app.tenor_months || 1));
  const isInstallment = Number(app.is_installment) === 1;
  const installmentCount = isInstallment ? tenor : 1;
  const perTermAmount = totalDue / installmentCount;

  const prevPaid = Number(app.paid_amount || 0);
  const nextPaid = prevPaid + (Number(amountReceived) || 0);
  const nextPaidTerms =
    perTermAmount > 0
      ? Math.min(installmentCount, Math.floor((nextPaid + 0.01) / perTermAmount))
      : 0;

  let history = [];
  try {
    history = JSON.parse(app.installment_history || '[]');
    if (!Array.isArray(history)) history = [];
  } catch {
    history = [];
  }

  const targetTerm = Number(installmentNumber) || Math.min(installmentCount, nextPaidTerms || 1);
  let matchedPending = false;

  const updatedHistory = history.map((item) => {
    if (
      !matchedPending &&
      Number(item.installmentNumber) === targetTerm &&
      item.status === 'pending_verification'
    ) {
      matchedPending = true;
      return {
        ...item,
        status: 'verified',
        verifiedAmount: Number(amountReceived) || item.amount,
        verifiedAt: new Date().toISOString(),
        verifierNote: note
      };
    }
    return item;
  });

  if (!matchedPending) {
    updatedHistory.unshift({
      id: `VER-${Date.now()}`,
      installmentNumber: targetTerm,
      amount: Number(amountReceived) || 0,
      transferMethod: app.payment_destination || 'Diverifikasi Kreditur',
      notes: note,
      submittedAt: new Date().toISOString(),
      verifiedAt: new Date().toISOString(),
      status: 'verified'
    });
  }

  const nowIso = new Date().toISOString();
  await turso.execute({
    sql: `UPDATE loan_applications
          SET paid_amount = ?,
              paid_installments = ?,
              installment_history = ?,
              updated_at = ?
          WHERE id = ?`,
    args: [nextPaid, nextPaidTerms, JSON.stringify(updatedHistory), nowIso, applicationId]
  });

  return {
    paidAmount: nextPaid,
    paidInstallments: nextPaidTerms,
    installmentHistory: updatedHistory
  };
}
// 12b. Kreditur menolak laporan transfer -> langsung HAPUS item dari installment_history (tanpa simpan status rejected)
export async function deleteInstallmentPaymentReport({
  applicationId,
  reportId = null,
  installmentNumber = null
}) {
  await ensureApplicationExtraColumns();
  const app = await getLoanApplicationById(applicationId);
  if (!app || app.status === 'deleted_settled') {
    throw new Error('Tiket pengajuan tidak ditemukan.');
  }

  let history = [];
  try {
    history = JSON.parse(app.installment_history || '[]');
    if (!Array.isArray(history)) history = [];
  } catch {
    history = [];
  }

  const updatedHistory = history.filter((item) => {
    if (reportId) return item.id !== reportId;
    if (installmentNumber !== null) {
      return !(
        Number(item.installmentNumber) === Number(installmentNumber) &&
        item.status === 'pending_verification'
      );
    }
    return true;
  });

  const nowIso = new Date().toISOString();
  await turso.execute({
    sql: `UPDATE loan_applications
          SET installment_history = ?,
              updated_at = ?
          WHERE id = ?`,
    args: [JSON.stringify(updatedHistory), nowIso, applicationId]
  });

  return updatedHistory;
}

// 13. Sinkronisasi langsung total terbayar
export async function syncInstallmentStatusFromLoan({
  applicationId,
  totalPaidAmount,
  paidInstallmentsCount
}) {
  if (!applicationId) return;
  await ensureApplicationExtraColumns();
  const nowIso = new Date().toISOString();
  await turso.execute({
    sql: `UPDATE loan_applications
          SET paid_amount = ?,
              paid_installments = ?,
              updated_at = ?
          WHERE id = ?`,
    args: [Number(totalPaidAmount) || 0, Number(paidInstallmentsCount) || 0, nowIso, applicationId]
  });
}

// 14. Simpan bukti pengiriman / drop jaminan dari debitur
export async function submitCollateralDropProof({
  applicationId,
  lenderUid,
  borrowerName,
  borrowerPhone,
  collateralDesc,
  dropNote,
  proofImage
}) {
  await ensureApplicationExtraColumns();
  await ensureCollateralDropTable();

  const cleanNote = String(dropNote || '').trim();
  const cleanPhoto = String(proofImage || '').trim();
  const id = `DROP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const nowIso = new Date().toISOString();

  await turso.execute({
    sql: `INSERT INTO collateral_drop_proofs (
            id, application_id, lender_uid, borrower_name, borrower_phone,
            collateral_desc, drop_note, proof_image, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    args: [
      id,
      applicationId,
      lenderUid,
      borrowerName || '',
      borrowerPhone || '',
      collateralDesc || '',
      cleanNote,
      cleanPhoto,
      nowIso
    ]
  });

  await turso.execute({
    sql: `UPDATE loan_applications
          SET collateral_feedback = TRIM(COALESCE(collateral_feedback, '') || ?),
              photo_collateral_2 = COALESCE(NULLIF(?, ''), photo_collateral_2),
              updated_at = ?
          WHERE id = ?`,
    args: [
      `\n[BUKTI DROP DIKIRIM DEBITUR${cleanNote ? `: ${cleanNote}` : ''}]`,
      cleanPhoto,
      nowIso,
      applicationId
    ]
  });

  return { id, status: 'pending' };
}

// 15. Ambil semua daftar bukti drop jaminan milik lender
export async function getCollateralDropProofs(lenderUid) {
  if (!lenderUid) return [];
  await ensureCollateralDropTable();

  const res = await turso.execute({
    sql: `SELECT * FROM collateral_drop_proofs
          WHERE lender_uid = ?
          ORDER BY created_at DESC`,
    args: [lenderUid]
  });

  return res.rows || [];
}

// 16. Tandai bukti drop jaminan sudah dicek & disimpan permanen oleh kreditur
export async function verifyCollateralDropProof(proofId, applicationId, customNote = '') {
  await ensureApplicationExtraColumns();
  await ensureCollateralDropTable();

  const nowIso = new Date().toISOString();
  await turso.execute({
    sql: `UPDATE collateral_drop_proofs
          SET status = 'verified', verified_at = ?
          WHERE id = ?`,
    args: [nowIso, proofId]
  });

  if (applicationId) {
    const noteText =
      customNote || 'Barang jaminan & bukti drop telah diverifikasi oleh kreditur.';
    await turso.execute({
      sql: `UPDATE loan_applications
            SET collateral_feedback = ?,
                updated_at = ?
            WHERE id = ?`,
      args: [`[✓ BARANG JAMINAN DITERIMA] ${noteText}`, nowIso, applicationId]
    });
  }
}

// 17. Hapus data pinjaman lunas dari apps kreditur (Dengan Peringatan & Alur Pengambilan Jaminan untuk Kontrak 3)
export async function deleteSettledLoanApplication(
  applicationId,
  { forceDeleteAfterPickup = false, pickupInstruction = '' } = {}
) {
  await ensureApplicationExtraColumns();
  await ensureCollateralDropTable();

  const cleanId = String(applicationId).trim();
  if (!cleanId) {
    return { action: 'already_deleted' };
  }

  const app = await getLoanApplicationById(cleanId);
  if (!app) {
    return { action: 'already_deleted' };
  }

  const hasCollateral =
    app.contract_type === 'secured_collateral' ||
    Number(app.has_collateral) === 1 ||
    Boolean(app.collateral_desc);

  // KONTRAK 3 (ADA JAMINAN): Jika belum dipaksa hapus setelah serah terima, kirim peringatan & buka menu klaim jaminan di debitur
  if (app.status !== 'deleted_settled' && hasCollateral && !forceDeleteAfterPickup) {
    const nowIso = new Date().toISOString();
    const defaultNotice =
      pickupInstruction.trim() ||
      'Pinjaman Anda telah dinyatakan LUNAS. Silakan isi Form Pengambilan Jaminan di halaman ini menggunakan No. Pengajuan Anda untuk menjadwalkan serah terima pengembalian barang jaminan.';

    await turso.execute({
      sql: `UPDATE loan_applications
            SET status = 'collateral_pickup_notice',
                collateral_feedback = ?,
                updated_at = ?
            WHERE id = ?`,
      args: [defaultNotice, nowIso, cleanId]
    });

    return {
      action: 'collateral_warning_sent',
      warningMessage:
        'PERINGATAN KONTRAK 3 (DENGAN JAMINAN): Data belum dihapus permanen karena barang jaminan belum diambil debitur. Notifikasi informasi pengambilan jaminan telah dikirim ke halaman cek status debitur.',
      collateralDesc: app.collateral_desc || ''
    };
  }

  // TANPA JAMINAN (KONTRAK 1 & 2) ATAU PAKSA HAPUS DATA YATIM / SETELAH JAMINAN DIAMBIL:
  const nowIso = new Date().toISOString();
  await turso.execute({
    sql: `INSERT OR REPLACE INTO deleted_loan_tickets (id, deleted_at) VALUES (?, ?)`,
    args: [cleanId, nowIso]
  });

  await turso.execute({
    sql: `DELETE FROM collateral_drop_proofs WHERE application_id = ?`,
    args: [cleanId]
  });

  await turso.execute({
    sql: `DELETE FROM loan_applications WHERE id = ?`,
    args: [cleanId]
  });

  return {
    action: 'deleted_permanently',
    message: 'Data diri dan dokumen pengajuan berhasil dihapus permanen.'
  };
}