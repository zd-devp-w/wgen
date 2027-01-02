// src/components/MinimumBalanceGuard.jsx
import React, { useEffect } from 'react';
import { ShieldCheck, ShieldAlert, ShieldOff, Lock, AlertTriangle } from 'lucide-react';
import { turso } from '../lib/turso';

const formatSep = (val) => {
  const digits = String(val ?? '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

// ================= AUTO-MIGRATE & SYNC TURSO =================
// Aman dipanggil berulang kali meski pindah server / database Turso baru.
export const ensureGuardColumns = async (client = turso) => {
  if (!client) return false;
  const migrations = [
    `ALTER TABLE wgen_accounts ADD COLUMN guard_mode TEXT DEFAULT 'off'`,
    `ALTER TABLE wgen_accounts ADD COLUMN min_balance REAL DEFAULT 0`,
    `ALTER TABLE wgen_accounts ADD COLUMN penalty_fee REAL DEFAULT 0`,
    `ALTER TABLE wgen_accounts ADD COLUMN failed_admin_penalty REAL DEFAULT 0`,
    `ALTER TABLE wgen_accounts ADD COLUMN skip_penalty_month TEXT DEFAULT ''`,
    `ALTER TABLE wgen_accounts ADD COLUMN include_held_in_display INTEGER DEFAULT 0`,
  ];
  for (const sql of migrations) {
    try {
      await client.execute(sql);
    } catch {
      // Abaikan jika kolom sudah ada atau tabel belum dibuat
    }
  }
  return true;
};

// Simpan pengaturan guard langsung untuk 1 akun ke Turso
export const syncGuardToTurso = async ({
  accountId,
  userId,
  guardMode = 'off',
  minBalance = 0,
  penaltyFee = 0,
  failedAdminPenalty = 0,
  includeHeldInDisplay = false,
  client = turso,
}) => {
  if (!client || !accountId || !userId) return false;
  try {
    await ensureGuardColumns(client);
    const isOff = guardMode === 'off';
    await client.execute({
      sql: `UPDATE wgen_accounts
            SET guard_mode = ?, min_balance = ?, penalty_fee = ?, failed_admin_penalty = ?, include_held_in_display = ?, updated_at = ?
            WHERE id = ? AND user_id = ?`,
      args: [
        guardMode,
        isOff ? 0 : Number(minBalance) || 0,
        isOff ? 0 : Number(penaltyFee) || 0,
        isOff ? 0 : Number(failedAdminPenalty) || 0,
        isOff ? 0 : (includeHeldInDisplay ? 1 : 0),
        new Date().toISOString(),
        accountId,
        userId,
      ],
    });
        return true;
  } catch (err) {
    console.warn('syncGuardToTurso failed:', err?.message || err);
    return false;
  }
};

// Helper baca row Turso menjadi object guard yang rapi
export const parseGuardFromRow = (r = {}) => {
  const mode = r.guard_mode || 'off';
  return {
    guard_mode: mode,
    min_balance: Number(r.min_balance || 0),
    penalty_fee: Number(r.penalty_fee || 0),
    failed_admin_penalty: Number(r.failed_admin_penalty || 0),
    skip_penalty_month: r.skip_penalty_month || '',
    include_held_in_display:
      mode === 'warn_only' && Number(r.include_held_in_display) === 1,
  };
};
const LABELS = {
  id: {
    section: 'Pengaman Saldo Mengendap & Penalti',
    modeLabel: 'Status Pengaman',
    modeActive: 'Aktif (Kunci + Penalti)',
    modeWarn: 'Peringatan Saja',
    modeOff: 'Tidak Ada',
    minBalance: 'Saldo Mengendap (Wajib)',
    minBalanceHint: 'Nominal minimum yang harus tersisa di rekening.',
    penaltyFee: 'Penalti di Bawah Minimum',
    penaltyHint: 'Dikenakan jika saldo < minimum / gagal potong admin.',
    failedAdminPenalty: 'Denda Gagal Potong Admin',
    availableLabel: 'Saldo Bisa Dipakai',
    lockedLabel: 'Terkunci (Mengendap)',
    statusSafe: 'Aman di atas batas minimum',
    statusBelow: 'Di bawah batas minimum! Berisiko kena penalti.',
    statusCantCover: 'Saldo tidak cukup untuk Admin + Penalti bulan ini.',
    estFailCharge: 'Estimasi tagihan jika gagal admin',
    offNote: 'Rekening ini bebas saldo mengendap & penalti minimum.',
    hintWarn: 'Saldo tetap bisa dipakai hingga 0. Sistem hanya memberi peringatan & menghitung penalti bila saldo di bawah minimum.',
    hintActive: 'Saldo minimum dikunci & tidak bisa dipakai/ditransfer. Penalti tetap dihitung bila saldo di bawah batas.',
    skipInitialAdmin: 'Jangan potong penalti / denda bulan ini (untuk saldo awal 0 / input data baru)',
  },
  jp: {
    section: '最低残高・違約金ガード',
    modeLabel: 'ガード設定',
    modeActive: '有効（ロック＋違約金）',
    modeWarn: '警告のみ',
    modeOff: 'なし',
    minBalance: '最低残高（維持額）',
    minBalanceHint: '口座に残す必要がある最低金額。',
    penaltyFee: '残高不足手数料',
    penaltyHint: '最低残高未満または引落失敗時に発生。',
    failedAdminPenalty: '引落遅延・失敗違約金',
    availableLabel: '利用可能残高',
    lockedLabel: '維持額（ロック）',
    statusSafe: '最低残高を上回っています',
    statusBelow: '最低残高を下回っています！手数料に注意。',
    statusCantCover: '手数料＋違約金の残高が不足しています。',
    estFailCharge: '引落失敗時の推定請求額',
    offNote: 'この口座は最低残高・違約金なしです。',
    hintWarn: '残高は0まで利用可能です。最低残高を下回ると警告と違約金の計算のみ行います。',
    hintActive: '最低残高をロックし利用・振替不可にします。下回る場合は違約金も計算します。',
    skipInitialAdmin: '今月は違約金・手数料を差し引かない（初期残高0・新規登録時）',
  },
  en: {
    section: 'Minimum Balance & Penalty Guard',
    modeLabel: 'Guard Mode',
    modeActive: 'Active (Lock + Penalty)',
    modeWarn: 'Warning Only',
    modeOff: 'None',
    minBalance: 'Minimum / Held Balance',
    minBalanceHint: 'Minimum amount that must remain in the account.',
    penaltyFee: 'Fall-Below Penalty Fee',
    penaltyHint: 'Charged when balance drops below minimum.',
    failedAdminPenalty: 'Failed Admin Late Fee',
    availableLabel: 'Available Balance',
    lockedLabel: 'Locked (Minimum)',
    statusSafe: 'Safe above minimum balance',
    statusBelow: 'Below minimum balance! Penalty risk.',
    statusCantCover: 'Insufficient balance for Admin + Penalty.',
    estFailCharge: 'Estimated charge if admin fails',
    offNote: 'No minimum balance or penalty for this account.',
    hintWarn: 'Balance can still be used down to 0. Only warns and calculates penalties if below minimum.',
    hintActive: 'Minimum balance is locked from use/transfer. Penalties still apply if below threshold.',
    skipInitialAdmin: 'Do not deduct penalty / late fee this month (for 0 initial balance / new entry)',
  },
  ar: {
    section: 'حماية الحد الأدنى للرصيد والغرامة',
    modeLabel: 'وضع الحماية',
    modeActive: 'مفعل (حجز + غرامة)',
    modeWarn: 'تحذير فقط',
    modeOff: 'لا يوجد',
    minBalance: 'الحد الأدنى للرصيد',
    minBalanceHint: 'الحد الأدنى المطلوب إبقاؤه في الحساب.',
    penaltyFee: 'غرامة انخفاض الرصيد',
    penaltyHint: 'تُطبق عند انخفاض الرصيد عن الحد الأدنى.',
    failedAdminPenalty: 'غرامة فشل خصم الرسوم',
    availableLabel: 'الرصيد المتاح',
    lockedLabel: 'محجوز (حد أدنى)',
    statusSafe: 'آمن فوق الحد الأدنى',
    statusBelow: 'أقل من الحد الأدنى! خطر غرامة.',
    statusCantCover: 'الرصيد غير كافٍ للرسوم والغرامة.',
    estFailCharge: 'الرسوم المقدرة عند الفشل',
    offNote: 'لا يوجد حد أدنى أو غرامة لهذا الحساب.',
    hintWarn: 'يمكن استخدام الرصيد بالكامل حتى 0. ينبهك ويحسب الغرامة فقط عند النزول عن الحد الأدنى.',
    hintActive: 'يتم حجز الحد الأدنى ومنع استخدامه/تحويله. تُحسب الغرامة عند الانخفاض عن الحد.',
    skipInitialAdmin: 'لا تخصم الغرامة هذا الشهر (لرصيد أولي 0 / تسجيل جديد)',
  },
  cn: {
    section: '最低余额与违约金保护',
    modeLabel: '保护模式',
    modeActive: '启用（锁定+违约金）',
    modeWarn: '仅提醒',
    modeOff: '无',
    minBalance: '最低留存余额',
    minBalanceHint: '账户中必须保留的最低金额。',
    penaltyFee: '低于最低余额罚金',
    penaltyHint: '当余额低于最低要求时收取。',
    failedAdminPenalty: '扣费失败滞纳金',
    availableLabel: '可用余额',
    lockedLabel: '锁定（最低余额）',
    statusSafe: '高于最低余额，安全',
    statusBelow: '低于最低余额！可能产生罚金。',
    statusCantCover: '余额不足以支付管理费+罚金。',
    estFailCharge: '扣费失败预计总扣款',
    offNote: '此账户无最低余额限制或罚金。',
    hintWarn: '余额仍可使用至0。低于最低余额时仅提醒并计算罚金。',
    hintActive: '锁定最低余额不可使用/转账。低于门槛时同样计算罚金。',
    skipInitialAdmin: '本月暂不扣除罚金/滞纳金（用于初始余额为0/新录入）',
  },
};

// Mendukung camelCase ({ balance, adminFee, minBalance, ... }) maupun snake_case dari row Turso/acc
export const evaluateBalanceGuard = (input = {}) => {
  const bal = Number(input.balance ?? 0) || 0;
  const min = Number(input.minBalance ?? input.min_balance ?? 0) || 0;
  const fee = Number(input.adminFee ?? input.admin_fee ?? 0) || 0;
  const pen = Number(input.penaltyFee ?? input.penalty_fee ?? 0) || 0;
  const failPen = Number(input.failedAdminPenalty ?? input.failed_admin_penalty ?? 0) || 0;
  const mode = input.guardMode ?? input.guard_mode ?? 'off';

  if (mode === 'off' || min <= 0) {
    return {
      isGuarded: false,
      lockedAmount: 0,
      availableBalance: Math.max(0, bal),
      isBelowMin: false,
      cannotCoverAdmin: fee > 0 && bal < fee,
      estimatedTotalIfFailed: fee + failPen,
      status: fee > 0 && bal < fee ? 'cannot_pay_admin' : 'safe',
    };
  }

  const isWarnOnly = mode === 'warn_only';
  // warn_only (mirip myBCA): saldo bisa dipakai sampai 0, minimum tetap dicatat sebagai info mengendap
  // active: saldo minimum dikunci dari availableBalance
  const availableBalance = isWarnOnly ? Math.max(0, bal) : Math.max(0, bal - min);
  const isBelowMin = bal < min;
  const cannotCoverAdmin = fee > 0 && (isWarnOnly ? bal < fee : bal - fee < min);
  const estimatedTotalIfFailed = fee + (isBelowMin || cannotCoverAdmin ? pen + failPen : 0);

  return {
    isGuarded: true,
    isWarnOnly,
    lockedAmount: min,
    availableBalance,
    isBelowMin,
    cannotCoverAdmin,
    estimatedTotalIfFailed,
    status: isBelowMin ? 'below_min' : cannotCoverAdmin ? 'cannot_pay_admin' : 'safe',
  };
};

// ================= PENGAMAN TUNGGU 3 MENIT (GRACE PERIOD) =================
export const ADMIN_GRACE_MS = 3 * 60 * 1000; // 3 menit

const getGraceKey = (accountId) => `wgen_admin_grace_${accountId}`;

export const checkAdminFeeGrace = (accountId, hasRecentIncome = false) => {
  if (!accountId) return { canDeduct: false, isWaiting: false, remainingMs: 0 };
  const key = getGraceKey(accountId);

  if (hasRecentIncome) {
    try {
      localStorage.removeItem(key);
    } catch {}
    return { canDeduct: true, isWaiting: false, remainingMs: 0 };
  }

  let startedAt = 0;
  try {
    startedAt = Number(localStorage.getItem(key) || 0);
  } catch {
    startedAt = 0;
  }

  const now = Date.now();

  if (!startedAt) {
    try {
      localStorage.setItem(key, String(now));
    } catch {}
    return { canDeduct: false, isWaiting: true, remainingMs: ADMIN_GRACE_MS };
  }

  const elapsed = now - startedAt;
  if (elapsed < ADMIN_GRACE_MS) {
    return {
      canDeduct: false,
      isWaiting: true,
      remainingMs: ADMIN_GRACE_MS - elapsed,
    };
  }

  try {
    localStorage.removeItem(key);
  } catch {}
  return { canDeduct: true, isWaiting: false, remainingMs: 0 };
};

export const clearAdminFeeGrace = (accountId) => {
  if (!accountId) return;
  try {
    localStorage.removeItem(getGraceKey(accountId));
  } catch {}
};

export default function MinimumBalanceGuard({
  guardMode = 'off',
  setGuardMode,
  minBalance = '0',
  setMinBalance,
  includeHeldInDisplay = false,
  setIncludeHeldInDisplay,
  penaltyFee = '0',
    setPenaltyFee,
  failedAdminPenalty = '0',
  setFailedAdminPenalty,
  skipInitialAdmin = false,
  setSkipInitialAdmin,
  currentBalance = '0',
  adminFee = '0',
  currency = 'IDR',
  lang = 'id',
  isDark = false,
  theme,
  autoEnsureSchema = true,
}) {
  const t = LABELS[lang] || LABELS.id;

  useEffect(() => {
    if (autoEnsureSchema && turso) {
      ensureGuardColumns(turso).catch(() => {});
    }
  }, [autoEnsureSchema]);

  const numBal = Number(String(currentBalance).replace(/\D/g, '')) || 0;
  const numAdmin = Number(String(adminFee).replace(/\D/g, '')) || 0;
  const numMin = Number(String(minBalance).replace(/\D/g, '')) || 0;
  const numPenalty = Number(String(penaltyFee).replace(/\D/g, '')) || 0;
  const numFailPen = Number(String(failedAdminPenalty).replace(/\D/g, '')) || 0;

  const status = evaluateBalanceGuard({
    balance: numBal,
    adminFee: numAdmin,
    minBalance: numMin,
    penaltyFee: numPenalty,
    failedAdminPenalty: numFailPen,
    guardMode,
  });

  const inputClass = `w-full border rounded-xl px-3 py-2 text-sm font-mono outline-none transition ${
    isDark
      ? 'bg-slate-950 border-slate-700 text-white focus:border-emerald-500'
      : 'bg-white border-gray-300 text-gray-900 focus:border-emerald-600'
  }`;
  const labelClass = `text-[11px] block mb-1 ${isDark ? 'text-slate-400' : 'text-gray-500'}`;

  return (
    <div
      className={`border rounded-xl p-3 space-y-2.5 ${
        isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-gray-50 border-gray-200'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-semibold flex items-center gap-1.5 ${theme?.icon || 'text-emerald-500'}`}>
          {guardMode === 'off' ? (
            <ShieldOff className="w-3.5 h-3.5 text-slate-400" />
          ) : status.isBelowMin ? (
            <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5" />
          )}
          {t.section}
        </span>
      </div>

      {/* Pilihan Mode Pengaman */}
      <div className="grid grid-cols-3 gap-1.5">
        {[
          { key: 'off', label: t.modeOff },
          { key: 'warn_only', label: t.modeWarn },
          { key: 'active', label: t.modeActive },
        ].map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => {
              setGuardMode(m.key);
              if (m.key !== 'warn_only' && typeof setIncludeHeldInDisplay === 'function') {
                setIncludeHeldInDisplay(false);
              }
            }}
            className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold border transition cursor-pointer leading-tight ${
              guardMode === m.key
                ? `bg-gradient-to-r ${theme?.btn || 'from-emerald-500 to-teal-500'} border-transparent text-white`
                : isDark
                  ? 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                  : 'bg-white border-gray-200 text-gray-600 hover:border-emerald-300'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {guardMode === 'off' ? (
        <p className={`text-[10px] ${isDark ? 'text-slate-500' : 'text-gray-400'}`}>
          {t.offNote}
        </p>
      ) : (
        <>
          <p className={`text-[10px] leading-snug ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
            {guardMode === 'warn_only' ? t.hintWarn : t.hintActive}
          </p>

          <div>
            <label className={labelClass}>{t.minBalance}</label>
            <input
              type="text"
              inputMode="numeric"
              value={formatSep(minBalance)}
              onChange={(e) => setMinBalance(e.target.value.replace(/\D/g, ''))}
              placeholder="0"
              className={inputClass}
            />
            <span className={`text-[9.5px] block mt-0.5 ${isDark ? 'text-slate-500' : 'text-gray-400'}`}>
              {t.minBalanceHint}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={labelClass}>{t.penaltyFee}</label>
              <input
                type="text"
                inputMode="numeric"
                value={formatSep(penaltyFee)}
                onChange={(e) => setPenaltyFee(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>{t.failedAdminPenalty}</label>
              <input
                type="text"
                inputMode="numeric"
                value={formatSep(failedAdminPenalty)}
                onChange={(e) => setFailedAdminPenalty(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className={inputClass}
              />
            </div>
          </div>
          {typeof setSkipInitialAdmin === 'function' && (
            <label
              className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition ${
                isDark
                  ? 'bg-slate-900 border-slate-700 hover:border-emerald-600'
                  : 'bg-white border-gray-200 hover:border-emerald-500'
              }`}
            >
              <input
                type="checkbox"
                checked={skipInitialAdmin}
                onChange={(e) => setSkipInitialAdmin(e.target.checked)}
                className="mt-0.5 w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer shrink-0"
              />
              <span className={`text-[10px] leading-snug ${isDark ? 'text-slate-300' : 'text-gray-700'}`}>
                {t.skipInitialAdmin}
              </span>
            </label>
          )}

          {guardMode === 'warn_only' && typeof setIncludeHeldInDisplay === 'function' && (
            <label
              className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition ${
                isDark
                  ? 'bg-slate-900 border-slate-700 hover:border-cyan-600'
                  : 'bg-white border-gray-200 hover:border-cyan-500'
              }`}
            >
              <input
                type="checkbox"
                checked={Boolean(includeHeldInDisplay)}
                onChange={(e) => setIncludeHeldInDisplay(e.target.checked)}
                className="mt-0.5 w-3.5 h-3.5 rounded accent-cyan-600 cursor-pointer shrink-0"
              />
              <div className="min-w-0">
                <span className={`text-[11px] font-semibold block ${isDark ? 'text-slate-100' : 'text-gray-800'}`}>
                  {lang === 'id'
  ? 'Tampilkan saldo tertahan di total saldo (Mode 2)'
  : lang === 'jp'
    ? '保留残高を表示残高に含める (モード2)'
    : lang === 'ar'
      ? 'إظهار الرصيد المحجوز ضمن الرصيد الإجمالي (الوضع 2)'
      : lang === 'cn'
        ? '在显示余额中包含冻结金额 (模式2)'
        : 'Show held balance inside total balance (Mode 2)'}
                </span>
                <span className={`text-[10px] block leading-snug ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                  {lang === 'id'
  ? 'Aktif = angka biru menampilkan saldo utuh, sementara nominal yang bisa dipakai otomatis dikurangi saldo minimum.'
  : lang === 'jp'
    ? 'オン = メイン残高には全額が表示され、利用可能残高は最低残高を差し引いた金額になります。'
    : lang === 'ar'
      ? 'مفعل = يعرض الرصيد الرئيسي المبلغ بالكامل، بينما يتم خصم الحد الأدنى من الرصيد المتاح للإنفاق تلقائيًا.'
      : lang === 'cn'
        ? '开启 = 主余额显示全部金额，而可用余额会自动扣除最低留存金额。'
        : 'On = main balance shows full amount, while spendable balance deducts the minimum held amount.'}
                </span>
              </div>
            </label>
          )}

          {/* Ringkasan Langsung: Saldo Mengendap vs Saldo Tersedia */}
          {numMin > 0 && (
            <div
              className={`rounded-lg border p-2 space-y-1.5 ${
                status.isBelowMin || status.cannotCoverAdmin
                  ? isDark
                    ? 'bg-rose-950/40 border-rose-800/70'
                    : 'bg-rose-50 border-rose-200'
                  : isDark
                    ? 'bg-emerald-950/30 border-emerald-900/60'
                    : 'bg-emerald-50/70 border-emerald-200'
              }`}
            >
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div>
                  <span className={`flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                    <Lock className="w-2.5 h-2.5" /> {t.lockedLabel}
                  </span>
                  <strong className={`font-mono ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                    {currency} {formatSep(status.lockedAmount)}
                  </strong>
                </div>
                <div>
                  <span className={`block ${isDark ? 'text-slate-400' : 'text-gray-500'}`}>
                    {t.availableLabel}
                  </span>
                  <strong className={`font-mono ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                    {currency} {formatSep(status.availableBalance)}
                  </strong>
                </div>
              </div>

              <div
                className={`text-[10px] flex items-center gap-1.5 pt-1 border-t ${
                  status.isBelowMin || status.cannotCoverAdmin
                    ? 'border-rose-500/20 text-rose-500'
                    : 'border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {status.isBelowMin || status.cannotCoverAdmin ? (
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                ) : (
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                )}
                <span>
                  {status.isBelowMin
                    ? t.statusBelow
                    : status.cannotCoverAdmin
                      ? t.statusCantCover
                      : t.statusSafe}
                </span>
              </div>

              {(status.isBelowMin || status.cannotCoverAdmin) && status.estimatedTotalIfFailed > 0 && (
                <div className={`text-[9.5px] font-mono ${isDark ? 'text-rose-300' : 'text-rose-600'}`}>
                  {t.estFailCharge}: {currency} {formatSep(status.estimatedTotalIfFailed)}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}