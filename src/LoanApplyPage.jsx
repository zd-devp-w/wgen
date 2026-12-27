import React, { useEffect, useState } from 'react';
import {
  getQrLinkByToken,
  getQrLinkByLenderUid,
  submitLoanApplication,
  getLoanApplicationById,
  resubmitLoanCounterOffer,
  submitInstallmentPaymentReport
} from './services/qrLoanService';
import ServerSwitchBanner from './ServerSwitchBanner';
import {
  fetchLiveExchangeRates,
  getCurrencySymbolDynamic
} from './lib/currencyService';
import {
  FALLBACK_USD_RATES,
  formatCurrencyAmount,
  convertIdrLimit,
  buildDynamicContracts,
  getPenaltyTierInfo
} from './loanContractsConfig';
import {
  addMonthsSafely,
  formatLocalDateStr,
  extractCityFromAddress,
  computeTieredPenalty,
  getTermDueDate,
  calculateLateStatus,
  getDueReminderStatus,
  getDynamicTierTexts
} from './utils/loanCalculations';

const CURRENCY_CODES = [
  'AED',
  'AUD',
  'CNY',
  'EUR',
  'GBP',
  'IDR',
  'JPY',
  'KRW',
  'MYR',
  'SAR',
  'SGD',
  'THB',
  'USD'
];

// Validasi format kode tiket resmi (contoh: APP-13BA-1sQ22 )
const VALID_TICKET_REGEX = /^APP-[A-Za-z0-9]{4,15}(-[A-Za-z0-9]{4,8})?$/;
const EXPIRED_REJECTED_KEY = 'wgen_expired_rejected_tickets';

function getExpiredRejectedTickets() {
  try {
    return JSON.parse(localStorage.getItem(EXPIRED_REJECTED_KEY) || '{}');
  } catch {
    return {};
  }
}

function markTicketAsExpired(ticketId) {
  if (!ticketId) return;
  try {
    const map = getExpiredRejectedTickets();
    map[ticketId] = Date.now();
    localStorage.setItem(EXPIRED_REJECTED_KEY, JSON.stringify(map));
  } catch {
    // abaikan jika storage penuh / diblokir
  }
}

function isTicketMarkedExpired(ticketId) {
  if (!ticketId) return false;
  const map = getExpiredRejectedTickets();
  return Boolean(map[ticketId]);
}

// Format tampilan angka dengan pemisah ribuan titik (.) dan desimal koma (,) saat mengetik
function formatNumberInputDisplay(rawNumericStr, currencyCode) {
  if (rawNumericStr === '' || rawNumericStr === null || rawNumericStr === undefined) return '';
  const code = (currencyCode || 'IDR').toUpperCase();
  const zeroDecimalCodes = ['IDR', 'JPY', 'KRW'];
  const str = String(rawNumericStr);
  const [intPart, decPart] = str.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  if (!zeroDecimalCodes.includes(code) && decPart !== undefined) {
    return `${formattedInt},${decPart.slice(0, 2)}`;
  }
  return formattedInt;
}

// Ubah teks berformat titik/koma kembali ke string angka murni (misal "1.500.000" -> "1500000")
function parseNumberInputToRaw(inputStr, currencyCode) {
  const code = (currencyCode || 'IDR').toUpperCase();
  const zeroDecimalCodes = ['IDR', 'JPY', 'KRW'];

  if (zeroDecimalCodes.includes(code)) {
    return inputStr.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
  }

  let cleaned = inputStr.replace(/\./g, '').replace(/[^0-9,]/g, '');
  const parts = cleaned.split(',');
  const intPart = (parts[0] || '').replace(/^0+(?=\d)/, '');
  if (parts.length > 1) {
    return `${intPart || '0'},${parts[1].slice(0, 2)}`.replace(',', '.');
  }
  return intPart;
}

async function compressImageToBase64(file, maxWidth = 1024, maxBytes = 750 * 1024) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);

        while (dataUrl.length * 0.75 > maxBytes && quality > 0.3) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        resolve(dataUrl);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// Helper: parse riwayat pembayaran dari database Turso (ticketData)
function extractInstallmentProgress(ticketData) {
  if (!ticketData) return null;

  const principal = Number(ticketData.requested_amount || 0);
  const rewardPct = Number(ticketData.reward_percent ?? 12.5);
  const rewardAmt = (principal * rewardPct) / 100;
  const baseTotalDue = Number(ticketData.total_payable || principal + rewardAmt);
  const tenor = Math.max(1, Number(ticketData.approved_tenor_months || ticketData.tenor_months || 1));
  const isInstallment = Number(ticketData.is_installment) === 1 || Boolean(ticketData.is_installment);
  const installmentCount = isInstallment ? tenor : 1;
  const perTermAmount = baseTotalDue / installmentCount;

  let rawHistory = [];
  if (Array.isArray(ticketData.installment_history)) {
    rawHistory = ticketData.installment_history;
  } else if (typeof ticketData.installment_history === 'string' && ticketData.installment_history.trim()) {
    try {
      rawHistory = JSON.parse(ticketData.installment_history);
    } catch {
      rawHistory = [];
    }
  } else if (Array.isArray(ticketData.payments)) {
    rawHistory = ticketData.payments;
  }

  const verifiedPayments = rawHistory.filter(
    (item) => item.status === 'verified' || item.status === 'paid' || item.verified
  );

  // Hitung akumulasi denda keterlambatan yang sudah tercatat/dibayar pada termin-termin sebelumnya
  const historicalLateFeePaid = verifiedPayments.reduce((acc, item) => {
    const explicitFee = Number(item.lateFeeAmount ?? item.late_fee ?? item.penalty_amount ?? 0);
    if (explicitFee > 0) return acc + explicitFee;
    const paidAmt = Number(item.amount || 0);
    const excessOverBaseTerm = paidAmt > perTermAmount + 1 ? paidAmt - perTermAmount : 0;
    return acc + excessOverBaseTerm;
  }, 0);

  const lateHistoryCount = verifiedPayments.filter((item) => {
    const explicitFee = Number(item.lateFeeAmount ?? item.late_fee ?? item.penalty_amount ?? 0);
    return explicitFee > 0 || Number(item.amount || 0) > perTermAmount + 1;
  }).length;

  const totalDue = baseTotalDue + historicalLateFeePaid;

  const confirmedPaidAmount = Number(
    ticketData.paid_amount ??
      ticketData.total_paid ??
      verifiedPayments.reduce((acc, item) => acc + Number(item.amount || 0), 0)
  );

  const confirmedTermCount = Number(
    ticketData.paid_installments ??
      (perTermAmount > 0 ? Math.floor((confirmedPaidAmount + 0.01) / perTermAmount) : 0)
  );

  const remainingAmount = Math.max(0, totalDue - confirmedPaidAmount);
  const progressPercent =
    totalDue > 0 ? Math.min(100, Math.round((confirmedPaidAmount / totalDue) * 100)) : 0;

  return {
    principal,
    rewardPct,
    rewardAmt,
    baseTotalDue,
    historicalLateFeePaid,
    lateHistoryCount,
    totalDue,
    tenor,
    isInstallment,
    installmentCount,
    perTermAmount,
    confirmedPaidAmount,
    confirmedTermCount,
    remainingAmount,
    progressPercent,
    rawHistory
  };
}

// Helper: konversi ticketData ke bentuk object debt untuk kalkulasi jatuh tempo & denda
function buildDebtRecordFromTicket(ticketData, progress) {
  if (!ticketData || !progress) return null;

  const startStr = ticketData.start_date
    ? formatLocalDateStr(new Date(ticketData.start_date))
    : ticketData.created_at
    ? formatLocalDateStr(new Date(ticketData.created_at))
    : formatLocalDateStr(new Date());

  const tenorMonths = Math.max(
    1,
    Number(ticketData.approved_tenor_months || ticketData.tenor_months || 1)
  );
  const dueDateStr = ticketData.due_date
    ? formatLocalDateStr(new Date(ticketData.due_date))
    : formatLocalDateStr(addMonthsSafely(startStr, tenorMonths) || new Date());

  // Jika semua termin pokok+jasa sudah dicatat namun denda belum dihitung,
  // evaluasi keterlambatan pada termin terakhir yang jatuh tempo
  const effectivePaidTerms =
    progress.confirmedTermCount >= progress.installmentCount
      ? Math.max(0, progress.installmentCount - 1)
      : progress.confirmedTermCount;

  return {
    amount: Math.max(progress.remainingAmount, progress.perTermAmount),
    principalAmount: progress.principal,
    currency: (ticketData.currency || 'IDR').toUpperCase(),
    startDate: startStr,
    dueDate: dueDateStr,
    isInstallment: progress.isInstallment,
    installmentCount: progress.installmentCount,
    paidInstallments: effectivePaidTerms,
    lateFeeMode: ticketData.late_fee_mode || 'auto',
    lateFeePercent: Number(ticketData.late_fee_percent || 0),
    paymentHistory: Array.isArray(progress.rawHistory) ? progress.rawHistory : [],
    statusKey: 'active'
  };
}
// Deteksi tipe kontrak dari record ticketData
function detectTicketContractType(ticketData) {
  if (!ticketData) return 'standard_unsecured';
  if (ticketData.contract_type === 'secured_collateral') return 'secured_collateral';
  if (ticketData.contract_type === 'micro_unsecured') return 'micro_unsecured';

  const hasCollateralFlag =
    Number(ticketData.has_collateral) === 1 || Boolean(ticketData.has_collateral);
  const hasCollateralProof = Boolean(
    ticketData.collateral_desc ||
      ticketData.photo_collateral_1 ||
      ticketData.photo_collateral_2
  );

  if (hasCollateralFlag || hasCollateralProof) {
    return 'secured_collateral';
  }

  const code = (ticketData.currency || 'IDR').toUpperCase();
  const amt = Number(ticketData.requested_amount || 0);
  if (code === 'IDR' && amt <= 500000) return 'micro_unsecured';
  return 'standard_unsecured';
}

// Aturan baku batas maksimal imbalan jasa per kontrak
function getContractMaxReward(contractType) {
  return contractType === 'secured_collateral' ? 12.5 : 20;
}

// Jika nilai 0 atau kosong, kembalikan ke batas maksimal kontrak masing-masing
function normalizeRewardPercent(rawValue, contractType) {
  const maxPct = getContractMaxReward(contractType);
  const num = Number(rawValue);
  if (rawValue === '' || rawValue === null || rawValue === undefined || isNaN(num) || num <= 0) {
    return maxPct;
  }
  return Math.min(maxPct, num);
}

// Ekstrak rekening / e-wallet tujuan pembayaran kreditur
function extractDestinationAccount(ticketData, qrInfo) {
  const candidates = [
    ticketData?.payment_destination,
    ticketData?.destination_account,
    ticketData?.bank_destination,
    ticketData?.qr_payment_destination,
    ticketData?.payment_account,
    ticketData?.payment_account_info,
    ticketData?.paymentAccountInfo,
    ticketData?.default_payment_account,
    ticketData?.rekening_tujuan,
    qrInfo?.payment_destination,
    qrInfo?.destination_account,
    qrInfo?.bank_destination,
    qrInfo?.payment_account,
    qrInfo?.payment_account_info,
    qrInfo?.paymentAccountInfo,
    qrInfo?.default_payment_account,
    qrInfo?.rekening_tujuan
  ];

  for (const val of candidates) {
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return '';
}

// Ekstrak konfigurasi Hotline: prioritas mengikuti pemilik tiket saat tracking, lalu qrInfo
function resolveHotlineData(qrInfo, ticketData) {
  let localHotline = null;
  try {
    localHotline = JSON.parse(localStorage.getItem('wgen_qr_hotline_config') || 'null');
  } catch {
    localHotline = null;
  }

  // Jika sedang menampilkan data tiket, SELALU utamakan hotline milik akun pemilik tiket tersebut
  const primary = ticketData || qrInfo;
  const fallback = ticketData ? qrInfo : null;

  let nestedSettings = {};
  const rawMeta =
    primary?.hotline_config ||
    primary?.qr_hotline_config ||
    primary?.owner_hotline_config ||
    primary?.settings ||
    fallback?.hotline_config ||
    fallback?.settings;

  if (rawMeta && typeof rawMeta === 'object') {
    nestedSettings = rawMeta;
  } else if (typeof rawMeta === 'string' && rawMeta.trim().startsWith('{')) {
    try {
      nestedSettings = JSON.parse(rawMeta);
    } catch {
      nestedSettings = {};
    }
  }

  const rawEnabled =
    primary?.hotline_enabled ??
    nestedSettings.enabled ??
    nestedSettings.hotline_enabled ??
    fallback?.hotline_enabled;

  const isEnabled =
    rawEnabled === undefined || rawEnabled === null ? true : Number(rawEnabled) === 1;

  const phone = String(
    primary?.hotline_phone ||
      primary?.qr_hotline_phone ||
      primary?.owner_hotline_phone ||
      nestedSettings.phone ||
      nestedSettings.hotline_phone ||
      fallback?.hotline_phone ||
      localHotline?.phone ||
      ''
  ).trim();

  const label = String(
    primary?.hotline_label ||
      primary?.qr_hotline_label ||
      nestedSettings.label ||
      nestedSettings.hotline_label ||
      fallback?.hotline_label ||
      localHotline?.label ||
      'Hotline Bantuan & Konfirmasi'
  ).trim();

  const hours = String(
    primary?.hotline_hours ||
      primary?.qr_hotline_hours ||
      nestedSettings.hours ||
      nestedSettings.hotline_hours ||
      fallback?.hotline_hours ||
      localHotline?.hours ||
      ''
  ).trim();

  const note = String(
    primary?.hotline_note ||
      primary?.qr_hotline_note ||
      nestedSettings.note ||
      nestedSettings.hotline_note ||
      fallback?.hotline_note ||
      localHotline?.note ||
      ''
  ).trim();

  const hasContent = isEnabled && Boolean(phone || hours || note);

  return {
    hasContent,
    phone: isEnabled ? phone : '',
    label,
    hours: isEnabled ? hours : '',
    note: isEnabled ? note : ''
  };
}
// Ekstrak nominal penawaran pokok revisi dari kreditur
// Ekstrak nominal penawaran pokok revisi dari kreditur
function extractOfferedPrincipal(ticketData) {
  if (!ticketData) return 0;

  const direct = Number(
    ticketData.offered_principal ||
      ticketData.revised_principal ||
      ticketData.counter_principal ||
      ticketData.approved_amount ||
      0
  );
  if (direct > 0) return direct;

  // Fallback jika kreditur menyimpan nominal tawaran di dalam teks rejection_reason
  const text = `${ticketData.rejection_reason || ''}`;
  const match = text.match(
    /\[(?:LELANG POKOK|PENAWARAN POKOK|REVISI POKOK|TAWARAN POKOK)[^:]*:\s*(?:[A-Z]{2,5}|Rp\.?)?\s*([0-9.,]+)\]/i
  );
  if (match && match[1]) {
    const cleaned = Number(match[1].replace(/[^0-9]/g, ''));
    if (cleaned > 0) return cleaned;
  }

  return 0;
}
// Ekstrak tenor final yang ditetapkan kreditur
function extractApprovedTenor(ticketData) {
  if (!ticketData) return 0;
  const direct = Number(ticketData.approved_tenor_months || 0);
  if (direct > 0) return direct;

  const text = `${ticketData.rejection_reason || ''}`;
  const match = text.match(/\[PERSETUJUAN TENOR FINAL:\s*(\d+)\s*BLN\]/i);
  if (match) return Number(match[1]) || 0;

  if (ticketData.status === 'tenor_offer') {
    return Number(ticketData.tenor_months || 0);
  }
  return 0;
}


export default function LoanApplyPage() {
const params = new URLSearchParams(window.location.search);
  const tokenParam = params.get('token') || '';
  const ticketParam = params.get('ticket') || '';
  const srvParam = (params.get('srv') || '').toUpperCase(); // 'SG1' atau 'JP1'

  // Deteksi server berdasarkan GMT/Timezone perangkat (selaras dengan turso.js / QrLoanHub)
  const getExpectedSrvByTimezone = () => {
    const offsetHours = -new Date().getTimezoneOffset() / 60; // WIB = +7, JST = +9
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').toLowerCase();
    if (offsetHours >= 9 || tz.includes('tokyo') || tz.includes('japan') || tz.includes('osaka')) {
      return 'JP1';
    }
    return 'SG1';
  };

  const detectedTzSrv = getExpectedSrvByTimezone();

  const [activeSrv, setActiveSrv] = useState(() => {
    const saved = (localStorage.getItem('turso_active_server') || '').toUpperCase();
    if (saved === 'JP1' || saved === 'SG1') return saved;
    if (srvParam === 'JP1' || srvParam === 'SG1') return srvParam;
    return detectedTzSrv;
  });

  // State khusus untuk blokir link lama saat server/GMT berubah
  const [serverMismatchInfo, setServerMismatchInfo] = useState(null);

  const activeSrvLabel =
    activeSrv === 'JP1'
      ? 'Server Japan (JP1)'
      : activeSrv === 'SG1'
      ? 'Server Singapore (SG1)'
      : 'Server Otomatis';

  const handleQuickSwitchServer = (targetSrv, overrideToken = '') => {
    const nextSrv = targetSrv === 'JP1' ? 'JP1' : 'SG1';
    localStorage.setItem('turso_active_server', nextSrv);
    localStorage.setItem('wgen_turso_server', nextSrv);

    const url = new URL(window.location.href);
    url.searchParams.set('srv', nextSrv);
    if (overrideToken) {
      url.searchParams.set('token', overrideToken);
    }
    window.location.href = url.toString(); // Langsung pindah ke link server baru + reload total
  };
    // Deteksi Night / Light mode otomatis mengikuti pengaturan tema sistem HP
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return true;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleThemeChange = (e) => setIsDarkMode(e.matches);

    setIsDarkMode(mediaQuery.matches);
    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleThemeChange);
      return () => mediaQuery.removeEventListener('change', handleThemeChange);
    } else {
      mediaQuery.addListener(handleThemeChange);
      return () => mediaQuery.removeListener(handleThemeChange);
    }
  }, []);

  useEffect(() => {
    document.title = 'form-personloan';
  }, []);

  const [liveRates, setLiveRates] = useState(FALLBACK_USD_RATES);

  const [ticketInput, setTicketInput] = useState(ticketParam);
  const [trackingMode, setTrackingMode] = useState(Boolean(ticketParam && !tokenParam));
  const [ticketData, setTicketData] = useState(null);
  const [loadingTicket, setLoadingTicket] = useState(false);
  const [ticketError, setTicketError] = useState('');

  // State Modal Hotline
  const [showHotlineModal, setShowHotlineModal] = useState(false);
  const [copiedHotline, setCopiedHotline] = useState(false);

  // State konfirmasi transfer cicilan oleh peminjam
  const [showPaymentReportForm, setShowPaymentReportForm] = useState(false);
  const [paymentReport, setPaymentReport] = useState({
    installmentNumber: 1,
    amount: '',
    transferMethod: '',
    notes: '',
    proofImage: ''
  });
  const [submittingPaymentReport, setSubmittingPaymentReport] = useState(false);
  const [paymentReportSuccess, setPaymentReportSuccess] = useState('');
  const [auctionSuccessMsg, setAuctionSuccessMsg] = useState('');

  // State Sistem Lelang Multi-Opsi
  const [agreedAuctionMutual, setAgreedAuctionMutual] = useState(false);
  const [showAuctionForm, setShowAuctionForm] = useState(false);
  const [auctionMode, setAuctionMode] = useState('reward');
  const [newRewardPercent, setNewRewardPercent] = useState('12.5');
  const [newRequestedAmount, setNewRequestedAmount] = useState('');
  const [upgradeCollateralDesc, setUpgradeCollateralDesc] = useState('');
  const [upgradePhotoCollateral1, setUpgradePhotoCollateral1] = useState('');
  const [upgradePhotoCollateral2, setUpgradePhotoCollateral2] = useState('');
  const [submittingAuction, setSubmittingAuction] = useState(false);

  // State Respon Penawaran Pokok Kreditur
  const [respondingRevisedPrincipal, setRespondingRevisedPrincipal] = useState(false);

  // State Respon Persetujuan Tenor Final Kreditur
  const [respondingTenorOffer, setRespondingTenorOffer] = useState(false);

  // State Form Upload Bukti Drop Barang Jaminan
  const [showDropProofForm, setShowDropProofForm] = useState(false);
  const [dropProofPhoto, setDropProofPhoto] = useState('');
  const [dropProofNote, setDropProofNote] = useState('');
  const [submittingDropProof, setSubmittingDropProof] = useState(false);
  const [dropProofSuccessMsg, setDropProofSuccessMsg] = useState('');

  // State Form Pengajuan Pengambilan Barang Jaminan Setelah Transaksi Selesai (Khusus Kontrak 3)
  const [showPickupForm, setShowPickupForm] = useState(false);
  const [pickupForm, setPickupForm] = useState({
    pickupDate: '',
    pickupTime: '',
    pickupMethod: 'Ambil Langsung di Lokasi',
    receiverName: '',
    pickupNotes: '',
    pickupProofPhoto: ''
  });
  const [confirmingPickup, setConfirmingPickup] = useState(false);
  const [pickupConfirmSuccess, setPickupConfirmSuccess] = useState('');

  const [qrInfo, setQrInfo] = useState(null);
  const [loadingToken, setLoadingToken] = useState(Boolean(tokenParam));
  const [tokenError, setTokenError] = useState('');

  const [form, setForm] = useState({
    borrowerName: '',
    idType: 'nik', // <--- TAMBAHKAN INI ('nik' atau 'passport')
    debtorId: '',
    debtorAddress: '',
    borrowerPhone: '',
    emergencyPhone: '',
    debtorAccountInfo: '',
    agreedIdentityTruth: false,
    requestedAmount: '',
    currency: 'IDR',
    rewardPercent: '12.5',
    tenorMonths: '1',
    isInstallment: false,
    contractType: 'secured_collateral',
    collateralDesc: '',
    photoId: '',
    photoSelfie: '',
    photoSelfieId: '',
    debtorFingerprint: '',
    debtorSignature: '',
    photoCollateral1: '',
    photoCollateral2: '',
    notes: '',
    agreedAllClauses: false
  });

  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);
  const [formError, setFormError] = useState('');
  const [copiedTicket, setCopiedTicket] = useState(false);

  const ui = isDarkMode
    ? {
        pageBg: 'bg-slate-950 text-slate-100',
        cardBg: 'bg-slate-900/95 border-slate-700/80 shadow-2xl shadow-black/50',
        innerBg: 'bg-slate-950/75 border-slate-800',
        subCardBg: 'bg-slate-900/90 border-slate-700/70',
        inputBg: 'bg-slate-950 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:ring-1 focus:ring-emerald-500/30',
        headingText: 'text-slate-50',
        sectionTitle: 'text-emerald-400',
        labelText: 'text-slate-200',
        mutedText: 'text-slate-400',
        softText: 'text-slate-300',
        borderDivider: 'border-slate-800',
        badgeMono: 'bg-slate-800/90 border-emerald-500/40 text-emerald-300',
        secondaryBtn: 'bg-slate-800 border-slate-600/80 text-slate-200 hover:bg-slate-700 transition-colors',
        dashedBox: 'bg-slate-950/60 border-slate-700 hover:border-emerald-500/70 transition-colors',
        dashedBoxAccent: 'bg-slate-950/60 border-cyan-500/40 hover:border-cyan-400 transition-colors',
        contractSelected: 'bg-emerald-950/35 border-emerald-400/90 ring-1 ring-emerald-500/30',
        contractDefault: 'bg-slate-950/60 border-slate-800 hover:border-slate-600 transition-colors',
        hotlineBtn: 'bg-slate-800/90 hover:bg-cyan-950/80 border-cyan-500/50 text-cyan-300 transition-colors',
        modalCard: 'bg-slate-900 border-cyan-500/60 text-slate-100 shadow-2xl shadow-black/60',
        alertError: 'bg-rose-950/60 border-rose-500/50 text-rose-200',
        alertSuccess: 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200',
        alertInfo: 'bg-cyan-950/60 border-cyan-500/50 text-cyan-200',
        auctionBox: 'bg-slate-900/90 border-amber-500/40',
        auctionTitle: 'text-amber-300',
        auctionBody: 'text-slate-300'
      }
    : {
        pageBg: 'bg-slate-100 text-slate-900',
        cardBg: 'bg-white border-slate-200/90 shadow-xl shadow-slate-200/70',
        innerBg: 'bg-slate-50 border-slate-200',
        subCardBg: 'bg-white border-slate-200',
        inputBg: 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20',
        headingText: 'text-slate-900',
        sectionTitle: 'text-emerald-600',
        labelText: 'text-slate-700',
        mutedText: 'text-slate-500',
        softText: 'text-slate-600',
        borderDivider: 'border-slate-200',
        badgeMono: 'bg-slate-100 border-emerald-500/40 text-emerald-700',
        secondaryBtn: 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200 transition-colors',
        dashedBox: 'bg-slate-50 border-slate-300 hover:border-emerald-500 transition-colors',
        dashedBoxAccent: 'bg-slate-50 border-cyan-400/70 hover:border-cyan-500 transition-colors',
        contractSelected: 'bg-emerald-50/70 border-emerald-500 ring-1 ring-emerald-500/20',
        contractDefault: 'bg-white border-slate-200 hover:border-slate-400 transition-colors',
        hotlineBtn: 'bg-slate-50 hover:bg-cyan-50 border-cyan-500/60 text-cyan-700 transition-colors',
        modalCard: 'bg-white border-cyan-500/60 text-slate-900 shadow-2xl shadow-slate-300/60',
        alertError: 'bg-rose-50 border-rose-300 text-rose-800',
        alertSuccess: 'bg-emerald-50 border-emerald-300 text-emerald-800',
        alertInfo: 'bg-cyan-50 border-cyan-300 text-cyan-800',
        auctionBox: 'bg-amber-50/70 border-amber-300',
        auctionTitle: 'text-amber-800',
        auctionBody: 'text-slate-700'
      };    
  useEffect(() => {
    let active = true;
    fetchLiveExchangeRates()
      .then((rates) => {
        if (active && rates && Object.keys(rates).length > 0) {
          setLiveRates((prev) => ({ ...prev, ...rates }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const fetchTicketStatus = async (idToCheck) => {
    const cleanId = (idToCheck || '').trim();
    if (!cleanId) return;

    setLoadingTicket(true);
    setTicketError('');
    setAuctionSuccessMsg('');

    if (!VALID_TICKET_REGEX.test(cleanId)) {
      setTicketData(null);
      setTicketError('Kode tiket pengajuan salah atau format tidak valid. Periksa kembali huruf/angka kode tiket Anda.');
      setLoadingTicket(false);
      return;
    }
    // Jika tiket ini sudah pernah hangus (> 10 detik), langsung tolak tanpa memunculkan kartu lagi
    if (isTicketMarkedExpired(cleanId)) {
      setTicketData(null);
      setTicketError(
        'Tiket pengajuan telah hangus dan tidak ditemukan karena data tidak disimpan.'
      );
      setLoadingTicket(false);
      return;
    }

    try {
      const app = await getLoanApplicationById(cleanId);
      if (!app) {
        setTicketData(null);
        setTicketError('Nomor tiket pengajuan tidak ditemukan. Pastikan kode unik diketik dengan benar.');
      } else {
        // Jika status sudah rejected, cek apakah sudah lewat 10 detik dari waktu server
        if (app.status === 'rejected') {
          const ts = app.updated_at || app.rejected_at || app.created_at;
          const rejectedMs = ts ? new Date(ts).getTime() : 0;
          const alreadyExpired =
            isTicketMarkedExpired(cleanId) ||
            (rejectedMs > 0 && Date.now() - rejectedMs >= 10000);

          if (alreadyExpired) {
            markTicketAsExpired(cleanId);
            setTicketData(null);
            setTicketInput('');
            setTicketError(
              'Tiket pengajuan telah hangus dan tidak ditemukan karena data tidak disimpan.'
            );
            return;
          }
        }

        setTicketData(app);
        // Jika tiket berasal dari akun/QR tertentu, langsung sinkronkan hotline dari pemilik tiket
        if (app.qr_token && !app.hotline_phone && !app.hotline_hours && !app.hotline_note) {
          getQrLinkByToken(app.qr_token)
            .then((linkedQr) => {
              if (linkedQr) {
                setTicketData((prev) =>
                  prev && prev.id === app.id
                    ? {
                        ...prev,
                        hotline_enabled: linkedQr.hotline_enabled,
                        hotline_label: linkedQr.hotline_label || prev.hotline_label,
                        hotline_phone: linkedQr.hotline_phone || prev.hotline_phone,
                        hotline_hours: linkedQr.hotline_hours || prev.hotline_hours,
                        hotline_note: linkedQr.hotline_note || prev.hotline_note,
                        payment_destination: prev.payment_destination || linkedQr.payment_destination
                      }
                    : prev
                );
              }
            })
            .catch(() => {});
        }

        const appContractType = detectTicketContractType(app);
        const initialReward = normalizeRewardPercent(app.reward_percent, appContractType);
        setNewRewardPercent(String(initialReward));
        setNewRequestedAmount(String(app.requested_amount || ''));
        setUpgradeCollateralDesc(app.collateral_desc || '');
        setPickupForm((prev) => ({
          ...prev,
          receiverName: prev.receiverName || app.borrower_name || ''
        }));

        const lockedDest = extractDestinationAccount(app, qrInfo);
        const prog = extractInstallmentProgress(app);
        if (prog) {
          const tempDebt = buildDebtRecordFromTicket(app, prog);
          const tempLate = tempDebt
            ? calculateLateStatus(tempDebt, null, app.currency || 'IDR', liveRates)
            : null;
          const dbLateFee = Number(app?.late_fee_amount || 0);
          const calcLateFee =
            tempLate?.isLate && Number(tempLate?.lateFeeAmount || 0) > 0
              ? Number(tempLate.lateFeeAmount)
              : 0;
          const totalLateFee = Math.max(dbLateFee, calcLateFee);
          const effectiveRem = Math.max(
            0,
            prog.totalDue + totalLateFee - prog.confirmedPaidAmount
          );
          const initialPayAmount =
            effectiveRem > 0
              ? Math.min(effectiveRem, prog.perTermAmount + totalLateFee)
              : prog.perTermAmount;

          const nextTerm = Math.min(prog.installmentCount, prog.confirmedTermCount + 1);
          setPaymentReport((prev) => ({
            ...prev,
            installmentNumber: nextTerm,
            amount: String(Math.round(initialPayAmount)),
            transferMethod: lockedDest || prev.transferMethod || ''
          }));
          if (prog.confirmedTermCount >= Number(paymentReport.installmentNumber || 1)) {
            setPaymentReportSuccess('');
          }
        }
      }
    } catch (err) {
      setTicketData(null);
      setTicketError('Gagal mengambil status pengajuan dari server.');
    } finally {
      setLoadingTicket(false);
    }
  };

  useEffect(() => {
    if (ticketParam) {
      fetchTicketStatus(ticketParam);
    }
  }, [ticketParam]);
 
  useEffect(() => {
    if (ticketData?.status !== 'rejected') return;

    const timer = setTimeout(() => {
      markTicketAsExpired(ticketData.id);
      setTicketData(null);
      setTicketInput('');
      setTicketError(
        'Tiket pengajuan telah hangus dan tidak ditemukan karena data tidak disimpan.'
      );
    }, 10000);

    return () => clearTimeout(timer);
  }, [ticketData?.id, ticketData?.status]);
  // Validasi token QR saat halaman pertama kali dibuka (+ otomatis fallback pakai lender_uid)
  useEffect(() => {
    if (!tokenParam) {
      setLoadingToken(false);
      return;
    }

    let active = true;
    setLoadingToken(true);
    setTokenError('');
    setServerMismatchInfo(null);

    const resolveToken = async () => {
      try {
        // Cek apakah server pada link (?srv=) berbeda dengan server aktif dari GMT/Timezone
        const currentExpectedSrv = getExpectedSrvByTimezone();
        const isUrlSrvMismatch =
          (srvParam === 'JP1' || srvParam === 'SG1') && srvParam !== currentExpectedSrv;

        if (isUrlSrvMismatch) {
          // Arahkan pembacaan ke server yang sesuai GMT/Timezone terbaru
          localStorage.setItem('turso_active_server', currentExpectedSrv);
          localStorage.setItem('wgen_turso_server', currentExpectedSrv);

          const savedLenderUid = localStorage.getItem('wgen_last_lender_uid') || '';
          let newServerQr = await getQrLinkByToken(tokenParam).catch(() => null);
          if (!newServerQr && savedLenderUid) {
            newServerQr = await getQrLinkByLenderUid(savedLenderUid).catch(() => null);
          }

          if (!active) return;

          const suggestedUrl = new URL(window.location.href);
          suggestedUrl.searchParams.set('srv', currentExpectedSrv);
          if (newServerQr?.token) {
            suggestedUrl.searchParams.set('token', newServerQr.token);
          }

          setQrInfo(null);
          setActiveSrv(currentExpectedSrv);
          setServerMismatchInfo({
            oldSrv: srvParam,
            newSrv: currentExpectedSrv,
            newSrvLabel:
              currentExpectedSrv === 'JP1' ? 'Server Japan (JP1)' : 'Server Singapore (SG1)',
            suggestedToken: newServerQr?.token || tokenParam,
            suggestedUrl: suggestedUrl.toString()
          });
          setTokenError(
            `Link lama (${srvParam}) diblokir otomatis karena server/zona waktu (GMT) perangkat Anda telah berubah ke ${currentExpectedSrv}. Silakan gunakan link baru di bawah ini agar data tetap sinkron.`
          );
          return;
        }

        // Normal: sinkronkan server jika sesuai
        if (srvParam === 'JP1' || srvParam === 'SG1') {
          localStorage.setItem('turso_active_server', srvParam);
          localStorage.setItem('wgen_turso_server', srvParam);
        }

        // 1. Cari token di server aktif
        let data = await getQrLinkByToken(tokenParam);

        // 2. Fallback pakai lender_uid jika token lama tidak ada di server baru
        const savedLenderUid = localStorage.getItem('wgen_last_lender_uid') || '';
        if (!data && savedLenderUid) {
          data = await getQrLinkByLenderUid(savedLenderUid);
        }

        if (!active) return;

        if (!data) {
          setTokenError(
            `Tautan pengajuan pinjaman tidak valid atau tidak terdaftar di ${activeSrvLabel}.`
          );
          setQrInfo(null);
        } else if (Number(data.is_active) !== 1) {
          setTokenError('Tautan pengajuan ini sedang dinonaktifkan oleh pemberi pinjaman.');
          setQrInfo(null);
        } else {
          const lUid = data.lender_uid || data.owner_uid || data.user_id || '';
          if (lUid) localStorage.setItem('wgen_last_lender_uid', lUid);

          if (data.token && data.token !== tokenParam) {
            const url = new URL(window.location.href);
            url.searchParams.set('token', data.token);
            window.history.replaceState({}, '', url.toString());
          }

          setQrInfo(data);
          setTokenError('');
          const lockedDest = extractDestinationAccount(null, data);
          if (lockedDest) {
            setPaymentReport((prev) => ({ ...prev, transferMethod: lockedDest }));
          }
        }
      } catch {
        if (!active) return;
        setTokenError('Gagal memuat informasi tautan pengajuan dari server.');
      } finally {
        if (active) setLoadingToken(false);
      }
    };

    resolveToken();

    return () => {
      active = false;
    };
  }, [tokenParam, srvParam, activeSrvLabel]);
  useEffect(() => {
    if (!serverMismatchInfo?.suggestedUrl) return;

    const timer = setTimeout(() => {
      handleQuickSwitchServer(
        serverMismatchInfo.newSrv,
        serverMismatchInfo.suggestedToken
      );
    }, 2000);

    return () => clearTimeout(timer);
  }, [serverMismatchInfo]);
  // === AUTO-DETECT PERUBAHAN GMT / SERVER REAL-TIME + AUTO REFRESH SAAT ONLINE ===
  useEffect(() => {
    const checkAndAutoReload = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const latestExpectedSrv = getExpectedSrvByTimezone();
      const savedSrv = (localStorage.getItem('turso_active_server') || '').toUpperCase();
      const url = new URL(window.location.href);
      const urlSrv = (url.searchParams.get('srv') || '').toUpperCase();

      if (latestExpectedSrv !== urlSrv || latestExpectedSrv !== savedSrv) {
        localStorage.setItem('turso_active_server', latestExpectedSrv);
        localStorage.setItem('wgen_turso_server', latestExpectedSrv);
        setActiveSrv(latestExpectedSrv);

        url.searchParams.set('srv', latestExpectedSrv);

        setServerMismatchInfo({
          oldSrv: urlSrv || savedSrv || activeSrv,
          newSrv: latestExpectedSrv,
          newSrvLabel:
            latestExpectedSrv === 'JP1' ? 'Server Japan (JP1)' : 'Server Singapore (SG1)',
          suggestedToken: tokenParam,
          suggestedUrl: url.toString()
        });

        setTimeout(() => {
          if (navigator.onLine) {
            window.location.replace(url.toString());
          }
        }, 2000);
      }
    };

    const interval = setInterval(checkAndAutoReload, 3000);
    window.addEventListener('focus', checkAndAutoReload);
    window.addEventListener('online', checkAndAutoReload);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', checkAndAutoReload);
      window.removeEventListener('online', checkAndAutoReload);
    };
  }, [activeSrv, tokenParam]);
  // === AUTO-DETECT PERUBAHAN GMT / SERVER REAL-TIME + AUTO REFRESH SAAT ONLINE ===
  useEffect(() => {
    const checkAndAutoReload = () => {
      // Hanya auto-refresh jika browser sedang terhubung internet
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      const latestExpectedSrv = getExpectedSrvByTimezone();
      const savedSrv = (localStorage.getItem('turso_active_server') || '').toUpperCase();
      const url = new URL(window.location.href);
      const urlSrv = (url.searchParams.get('srv') || '').toUpperCase();

      // Jika server di URL atau localStorage tidak cocok dengan GMT/Timezone terbaru
      if (latestExpectedSrv !== urlSrv || latestExpectedSrv !== savedSrv) {
        localStorage.setItem('turso_active_server', latestExpectedSrv);
        localStorage.setItem('wgen_turso_server', latestExpectedSrv);
        setActiveSrv(latestExpectedSrv);

        url.searchParams.set('srv', latestExpectedSrv);

        // Langsung picu banner switch muncul
        setServerMismatchInfo({
          oldSrv: urlSrv || savedSrv || activeSrv,
          newSrv: latestExpectedSrv,
          newSrvLabel:
            latestExpectedSrv === 'JP1' ? 'Server Japan (JP1)' : 'Server Singapore (SG1)',
          suggestedToken: tokenParam,
          suggestedUrl: url.toString()
        });

        // Auto-reload Chrome otomatis 2 detik kemudian selama masih online
        setTimeout(() => {
          if (navigator.onLine) {
            window.location.replace(url.toString());
          }
        }, 2000);
      }
    };

    // Cek setiap 3 detik (real-time tanpa perlu F5 manual)
    const interval = setInterval(checkAndAutoReload, 3000);
    // Cek juga saat tab Chrome kembali aktif / internet tersambung kembali
    window.addEventListener('focus', checkAndAutoReload);
    window.addEventListener('online', checkAndAutoReload);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', checkAndAutoReload);
      window.removeEventListener('online', checkAndAutoReload);
    };
  }, [activeSrv, tokenParam]);
 // === AUTO-SYNC SATSET SAAT SERVER BERPINDAH (DARI turso.js / ServerSwitchBanner) ===
 useEffect(() => {
    const handleServerChanged = async (e) => {
      const nextSrv = (
        e?.detail?.server ||
        localStorage.getItem('turso_active_server') ||
        ''
      ).toUpperCase();

     if (nextSrv === 'SG1' || nextSrv === 'JP1') {
        setActiveSrv(nextSrv);
        localStorage.setItem('turso_active_server', nextSrv);
        localStorage.setItem('wgen_turso_server', nextSrv);

        const url = new URL(window.location.href);
        if (url.searchParams.get('srv')?.toUpperCase() !== nextSrv) {
          url.searchParams.set('srv', nextSrv);
          window.location.href = url.toString(); // Langsung reload total ke server baru
          return;
        }
      }

      // 1. Jika sedang di mode Cek Status Tiket, tarik ulang status dari server baru
      const activeTicket = (ticketInput || ticketParam || '').trim();
      if (activeTicket) {
        setTicketError('');
        fetchTicketStatus(activeTicket);
      }

      // 2. Jika sedang di mode Form Pengajuan (QR token), validasi ulang & fallback pakai lender_uid
      if (tokenParam) {
        const previousLenderUid =
          qrInfo?.lender_uid ||
          qrInfo?.owner_uid ||
          qrInfo?.user_id ||
          localStorage.getItem('wgen_last_lender_uid') ||
          '';

        setLoadingToken(true);
        setTokenError('');

        try {
          let data = await getQrLinkByToken(tokenParam);

          if (!data && previousLenderUid) {
            data = await getQrLinkByLenderUid(previousLenderUid);
          }

          if (!data) {
            setTokenError(
              `Tautan pengajuan pinjaman tidak valid atau tidak terdaftar di ${nextSrv || activeSrvLabel}.`
            );
            setQrInfo(null);
          } else if (Number(data.is_active) !== 1) {
            setTokenError('Tautan pengajuan ini sedang dinonaktifkan oleh pemberi pinjaman.');
            setQrInfo(null);
          } else {
            const lUid = data.lender_uid || data.owner_uid || data.user_id || '';
            if (lUid) localStorage.setItem('wgen_last_lender_uid', lUid);

            const url = new URL(window.location.href);
            if (data.token) url.searchParams.set('token', data.token);
            if (nextSrv === 'SG1' || nextSrv === 'JP1') {
              url.searchParams.set('srv', nextSrv);
            }
            window.history.replaceState({}, '', url.toString());

            setQrInfo(data);
            setTokenError('');
            const lockedDest = extractDestinationAccount(null, data);
            if (lockedDest) {
              setPaymentReport((prev) => ({ ...prev, transferMethod: lockedDest }));
            }
          }
        } catch {
          setTokenError('Gagal memuat informasi tautan pengajuan dari server baru.');
        } finally {
          setLoadingToken(false);
        }
      }
    };

    window.addEventListener('turso-server-changed', handleServerChanged);
    window.addEventListener('storage', handleServerChanged);
    return () => {
      window.removeEventListener('turso-server-changed', handleServerChanged);
      window.removeEventListener('storage', handleServerChanged);
    };
  }, [tokenParam, ticketParam, ticketInput, activeSrvLabel, qrInfo]);

 
  const handlePhotoUpload = async (field, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file);
      setForm((prev) => ({ ...prev, [field]: compressed }));
    } catch (err) {
      setFormError(err.message || 'Gagal memproses gambar.');
    }
  };

  const handleUpgradeCollateralPhoto = async (slot, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file);
      if (slot === 1) setUpgradePhotoCollateral1(compressed);
      else setUpgradePhotoCollateral2(compressed);
    } catch (err) {
      setTicketError(err.message || 'Gagal memproses foto barang jaminan.');
    }
  };

  const handleProofUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file);
      setPaymentReport((prev) => ({ ...prev, proofImage: compressed }));
    } catch (err) {
      setTicketError(err.message || 'Gagal memproses foto bukti transfer.');
    }
  };

  const handlePickupProofUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file);
      setPickupForm((prev) => ({ ...prev, pickupProofPhoto: compressed }));
    } catch (err) {
      setTicketError(err.message || 'Gagal memproses foto identitas / bukti pengambilan.');
    }
  };

  const handleSubmitPaymentReport = async (e) => {
    e.preventDefault();
    if (!ticketData?.id) return;

    const lockedDest = extractDestinationAccount(ticketData, qrInfo);
    const finalTransferMethod = lockedDest || paymentReport.transferMethod.trim();

    // Hitung ulang nominal & termin terkunci langsung dari data tiket
    const prog = extractInstallmentProgress(ticketData);
    const tempDebt = prog ? buildDebtRecordFromTicket(ticketData, prog) : null;
    const tempLate = tempDebt
      ? calculateLateStatus(tempDebt, null, ticketData.currency || 'IDR', liveRates)
      : null;
    const dbLateFee = Number(ticketData?.late_fee_amount || 0);
    const calcLateFee =
      tempLate?.isLate && Number(tempLate?.lateFeeAmount || 0) > 0
        ? Number(tempLate.lateFeeAmount)
        : 0;
    const totalLateFee = Math.max(dbLateFee, calcLateFee);
    const effectiveRem = prog
      ? Math.max(0, prog.totalDue + totalLateFee - prog.confirmedPaidAmount)
      : 0;

    const lockedTermNumber = prog
      ? Math.min(prog.installmentCount, prog.confirmedTermCount + 1)
      : Number(paymentReport.installmentNumber) || 1;

    const lockedAmount = prog
      ? Math.round(
          effectiveRem > 0
            ? Math.min(effectiveRem, prog.perTermAmount + totalLateFee)
            : prog.perTermAmount
        )
      : Number(paymentReport.amount) || 0;

    setSubmittingPaymentReport(true);
    setTicketError('');
    setPaymentReportSuccess('');
    try {
      await submitInstallmentPaymentReport(ticketData.id, {
        installmentNumber: lockedTermNumber,
        amount: lockedAmount,
        transferMethod: finalTransferMethod,
        notes: paymentReport.notes,
        proofImage: paymentReport.proofImage
      });

      setShowPaymentReportForm(false);
      setPaymentReportSuccess(
        `Laporan transfer angsuran ke-${lockedTermNumber} sebesar ${formatCurrencyAmount(
          lockedAmount,
          ticketData.currency
        )} tersimpan di sistem! Status saat ini: Menunggu Verifikasi Mutasi Manual oleh Kreditur.`
      );
      await fetchTicketStatus(ticketData.id);
    } catch (err) {
      setTicketError(err.message || 'Gagal mengirim laporan transfer angsuran.');
    } finally {
      setSubmittingPaymentReport(false);
    }
  };
  const dynamicContracts = buildDynamicContracts(form.currency, liveRates);
  const selectedContract =
    dynamicContracts.find((c) => c.id === form.contractType) || dynamicContracts[2];

  const contractLimits = {
    min: convertIdrLimit(selectedContract.minIdr, form.currency, liveRates),
    max: convertIdrLimit(selectedContract.maxIdr, form.currency, liveRates)
  };

  const formatMoney = (val) => formatCurrencyAmount(val, form.currency);

  const handleAmountChange = (inputText) => {
    const rawVal = parseNumberInputToRaw(inputText, form.currency);
    if (rawVal === '') {
      setForm((prev) => ({ ...prev, requestedAmount: '' }));
      return;
    }
    const num = Number(rawVal);
    if (isNaN(num)) return;
    if (num > contractLimits.max) {
      setForm((prev) => ({ ...prev, requestedAmount: String(contractLimits.max) }));
      return;
    }
    setForm((prev) => ({ ...prev, requestedAmount: rawVal }));
  };

  const handleContractChange = (newContractId) => {
    const nextContract = dynamicContracts.find((c) => c.id === newContractId) || dynamicContracts[2];
    const nextMax = convertIdrLimit(nextContract.maxIdr, form.currency, liveRates);
    setForm((prev) => {
      let nextAmount = prev.requestedAmount;
      if (nextAmount !== '') {
        const num = Number(nextAmount);
        if (!isNaN(num) && num > nextMax) {
          nextAmount = String(nextMax);
        }
      }
      const nextReward = String(getContractMaxReward(newContractId));
      return {
        ...prev,
        contractType: newContractId,
        requestedAmount: nextAmount,
        rewardPercent: nextReward,
        agreedAllClauses: false
      };
    });
  };

  const handleCurrencyChange = (newCurrency) => {
    const nextMax = convertIdrLimit(selectedContract.maxIdr, newCurrency, liveRates);
    setForm((prev) => {
      let nextAmount = prev.requestedAmount;
      if (nextAmount !== '') {
        const num = Number(nextAmount);
        if (!isNaN(num) && num > nextMax) {
          nextAmount = String(nextMax);
        }
      }
      return {
        ...prev,
        currency: newCurrency,
        requestedAmount: nextAmount
      };
    });
  };

  const handleTenorChange = (rawVal) => {
    const digitsOnly = rawVal.replace(/[^0-9]/g, '');
    if (digitsOnly === '') {
      setForm((prev) => ({ ...prev, tenorMonths: '' }));
      return;
    }
    const num = Number(digitsOnly);
    if (num > 36) {
      setForm((prev) => ({ ...prev, tenorMonths: '36' }));
      return;
    }
    setForm((prev) => ({ ...prev, tenorMonths: digitsOnly }));
  };

  const parsedTenorVal = Number(form.tenorMonths);
  const showUnrealisticTenorWarning =
    form.tenorMonths !== '' && !isNaN(parsedTenorVal) && parsedTenorVal >= 7;
  const isTenorOverLimit = form.tenorMonths !== '' && !isNaN(parsedTenorVal) && parsedTenorVal > 12;
  const isTenorInvalid =
    form.tenorMonths === '' || isNaN(parsedTenorVal) || parsedTenorVal < 1 || parsedTenorVal > 12;

  const isNikValid = (val) => /^\d{16}$/.test(val);
  // Format Paspor Indonesia: 1–2 huruf kapital diikuti 6–7 angka (total 8–9 karakter)
  const isPassportValid = (val) => /^[A-Z]{1,2}\d{6,7}$/.test(val);

  const isDebtorIdValid =
    form.idType === 'nik'
      ? isNikValid(form.debtorId)
      : isPassportValid(form.debtorId);

  const isIdentityFieldsFilled = Boolean(
    form.borrowerName.trim() &&
      isDebtorIdValid &&
      form.debtorAddress.trim() &&
      form.borrowerPhone.trim() &&
      form.emergencyPhone.trim() &&
      form.debtorAccountInfo.trim()
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!isDebtorIdValid) {
      setFormError(
        form.idType === 'nik'
          ? 'NIK wajib berupa angka dan berjumlah tepat 16 digit.'
          : 'Paspor wajib berupa 1–2 huruf kapital diikuti 6–7 angka (total 8–9 karakter).'
      );
      return;
    }
    if (!isIdentityFieldsFilled) {
      setFormError(
        'Seluruh data identitas (Nama, NIK, Alamat, No. HP, Kontak Darurat, dan No. Rekening/E-Wallet Pencairan Debitur) wajib diisi.'
      );
      return;
    }

    if (!form.agreedIdentityTruth) {
      setFormError('Anda wajib mencentang toggle konfirmasi bahwa seluruh data diri diisi dengan benar.');
      return;
    }

    const numAmount = Number(form.requestedAmount);
    if (isNaN(numAmount) || numAmount < contractLimits.min || numAmount > contractLimits.max) {
      setFormError(
        `Nominal pinjaman untuk ${selectedContract.badge} (${selectedContract.title}) wajib berada di antara ${formatMoney(
          contractLimits.min
        )} s.d. ${formatMoney(contractLimits.max)}.`
      );
      return;
    }

    if (isTenorInvalid) {
      setFormError(
        parsedTenorVal > 12
          ? 'Masukan Tenor realistis!'
          : 'Tenor pinjaman wajib diisi minimal 1 bulan.'
      );
      return;
    }

    if (!form.photoId || !form.photoSelfie || !form.photoSelfieId) {
      setFormError(
        'Ketiga foto verifikasi identitas (KTP, Selfie, dan Selfie + KTP + Kertas Cap Sidik Jari & Nama Lengkap) wajib dilampirkan.'
      );
      return;
    }

    if (!form.debtorFingerprint || !form.debtorSignature) {
      setFormError(
        'Foto Cap Sidik Jari Debitur dan Foto Tanda Tangan / Nama Lengkap Debitur di kertas kosong wajib dilampirkan.'
      );
      return;
    }

    if (selectedContract.requiresCollateral) {
      if (!form.collateralDesc.trim()) {
        setFormError('Anda memilih Kontrak 3 — keterangan barang jaminan wajib diisi.');
        return;
      }
      if (!form.photoCollateral1 || !form.photoCollateral2) {
        setFormError('Anda memilih Kontrak 3 — kedua foto barang jaminan (Foto 1 & Foto 2) wajib dilampirkan.');
        return;
      }
    }

    if (!form.agreedAllClauses) {
      setFormError('Anda wajib mencentang pernyataan telah membaca dan menyetujui Pasal 1 s.d. Pasal 5 kontrak.');
      return;
    }

    setSubmitting(true);
    try {
      const finalReward = normalizeRewardPercent(form.rewardPercent, form.contractType);
      const res = await submitLoanApplication({
        qrToken: tokenParam,
        ...form,
        debtor_account_info: form.debtorAccountInfo.trim(),
        debtorAccountInfo: form.debtorAccountInfo.trim(),
        debtor_fingerprint: form.debtorFingerprint,
        debtor_signature: form.debtorSignature,
        tenorMonths: Math.min(12, Math.max(1, parsedTenorVal)),
        hasCollateral: selectedContract.requiresCollateral,
        rewardPercent: finalReward
      });
      setSubmittedResult(res);
    } catch (err) {
      setFormError(err.message || 'Terjadi kesalahan saat mengirim pengajuan.');
    } finally {
      setSubmitting(false);
    }
  };

  // Handler Submit Lelang Multi-Opsi pada Halaman Cek Status Tiket
  const handleAuctionResubmit = async (e) => {
    e.preventDefault();
    if (!ticketData?.id) return;

    if (!agreedAuctionMutual) {
      setTicketError('Centang persetujuan bersama terlebih dahulu sebelum mengirim penawaran lelang.');
      return;
    }

    const ticketCurrency = (ticketData.currency || 'IDR').toUpperCase();
    const ticketContractType = detectTicketContractType(ticketData);
    const maxAllowedPct = getContractMaxReward(ticketContractType);
    const currentRewardPct = normalizeRewardPercent(ticketData.reward_percent, ticketContractType);

    setTicketError('');

    if (auctionMode === 'reward') {
      const pct = normalizeRewardPercent(newRewardPercent, ticketContractType);
      if (isNaN(Number(newRewardPercent)) || Number(newRewardPercent) < 0 || Number(newRewardPercent) > maxAllowedPct) {
        setTicketError(
          ticketContractType === 'secured_collateral'
            ? 'Untuk Kontrak 3 (Dengan Jaminan), batas maksimal lelang imbalan jasa adalah 12,5%.'
            : 'Untuk Kontrak 1 & Kontrak 2, penawaran imbalan jasa maksimal adalah 20%.'
        );
        return;
      }

      setSubmittingAuction(true);
      try {
        await resubmitLoanCounterOffer(ticketData.id, pct, {
          auctionType: 'reward_percent',
          rewardPercent: pct,
          mutualAgreement: true
        });
        setAuctionSuccessMsg(
          `Penawaran baru imbalan jasa (${pct}%) atas dasar kesepakatan bersama berhasil dikirim! Menunggu tinjauan ulang kreditur.`
        );
        setShowAuctionForm(false);
        await fetchTicketStatus(ticketData.id);
      } catch (err) {
        setTicketError(err.message || 'Gagal mengirim ulang penawaran imbalan jasa.');
      } finally {
        setSubmittingAuction(false);
      }
      return;
    }

    if (auctionMode === 'principal') {
      const amt = Number(newRequestedAmount);
      const minAllowed = convertIdrLimit(
        ticketContractType === 'micro_unsecured' ? 100000 : 300000,
        ticketCurrency,
        liveRates
      );
      const maxAllowed = convertIdrLimit(
        ticketContractType === 'micro_unsecured' ? 500000 : 50000000,
        ticketCurrency,
        liveRates
      );

      if (isNaN(amt) || amt < minAllowed || amt > maxAllowed) {
        setTicketError(
          `Nominal pokok pinjaman wajib berada di antara ${formatCurrencyAmount(
            minAllowed,
            ticketCurrency
          )} s.d. ${formatCurrencyAmount(maxAllowed, ticketCurrency)}.`
        );
        return;
      }

      setSubmittingAuction(true);
      try {
        await resubmitLoanCounterOffer(ticketData.id, currentRewardPct, {
          auctionType: 'principal_amount',
          requestedAmount: amt,
          rewardPercent: currentRewardPct,
          mutualAgreement: true
        });
        setAuctionSuccessMsg(
          `Penawaran lelang nominal pokok pinjaman baru sebesar ${formatCurrencyAmount(
            amt,
            ticketCurrency
          )} berhasil dikirim! Menunggu tinjauan ulang kreditur.`
        );
        setShowAuctionForm(false);
        await fetchTicketStatus(ticketData.id);
      } catch (err) {
        setTicketError(err.message || 'Gagal mengirim penawaran nominal pokok pinjaman.');
      } finally {
        setSubmittingAuction(false);
      }
      return;
    }

    if (auctionMode === 'collateral_value') {
      setSubmittingAuction(true);
      try {
        await resubmitLoanCounterOffer(ticketData.id, currentRewardPct, {
          auctionType: 'collateral_value',
          collateralDesc: upgradeCollateralDesc.trim() || ticketData.collateral_desc || '',
          mutualAgreement: true
        });
        setAuctionSuccessMsg(
          'Pembaruan rincian barang jaminan berhasil dikirim! Menunggu verifikasi & penaksiran harga oleh kreditur.'
        );
        setShowAuctionForm(false);
        await fetchTicketStatus(ticketData.id);
      } catch (err) {
        setTicketError(err.message || 'Gagal mengirim pembaruan jaminan.');
      } finally {
        setSubmittingAuction(false);
      }
      return;
    }

    if (auctionMode === 'upgrade_collateral') {
      if (!upgradeCollateralDesc.trim()) {
        setTicketError('Rincian / keterangan barang jaminan wajib diisi untuk upgrade ke Kontrak 3.');
        return;
      }
      if (!upgradePhotoCollateral1 || !upgradePhotoCollateral2) {
        setTicketError('Kedua foto bukti fisik barang jaminan (Foto 1 & Foto 2) wajib dilampirkan.');
        return;
      }

      setSubmittingAuction(true);
      try {
        await resubmitLoanCounterOffer(ticketData.id, currentRewardPct, {
          auctionType: 'upgrade_to_collateral',
          contractType: 'secured_collateral',
          hasCollateral: true,
          collateralDesc: upgradeCollateralDesc.trim(),
          photoCollateral1: upgradePhotoCollateral1,
          photoCollateral2: upgradePhotoCollateral2,
          mutualAgreement: true
        });
        setAuctionSuccessMsg(
          'Permintaan Upgrade ke Kontrak 3 (Dengan Jaminan) beserta foto barang berhasil dikirim! Taksiran nilai akan ditentukan kreditur.'
        );
        setShowAuctionForm(false);
        await fetchTicketStatus(ticketData.id);
      } catch (err) {
        setTicketError(err.message || 'Gagal mengirim upgrade kontrak jaminan.');
      } finally {
        setSubmittingAuction(false);
      }
    }
  };

  // Handler respon debitur atas tawaran pokok dari kreditur (Oke / Tolak)
  const handleRespondRevisedPrincipal = async (agreed, offeredAmount = null) => {
    if (!ticketData?.id) return;
    const revisedAmt = Number(
      offeredAmount ||
        extractOfferedPrincipal(ticketData) ||
        ticketData.requested_amount ||
        0
    );
    const currentRewardPct = normalizeRewardPercent(
      ticketData.reward_percent,
      detectTicketContractType(ticketData)
    );

    setRespondingRevisedPrincipal(true);
    setTicketError('');
    setAuctionSuccessMsg('');
    try {
      await resubmitLoanCounterOffer(ticketData.id, currentRewardPct, {
        auctionType: agreed ? 'accept_revised_principal' : 'reject_revised_principal',
        requestedAmount: revisedAmt,
        agreedRevisedPrincipal: agreed
      });
      setAuctionSuccessMsg(
        agreed
          ? `Anda menyetujui (Oke) nominal pokok pinjaman baru sebesar ${formatCurrencyAmount(
              revisedAmt,
              ticketData.currency
            )}. Pengajuan awal sebelumnya tidak berlaku.`
          : `Anda menolak nominal penawaran ${formatCurrencyAmount(
              revisedAmt,
              ticketData.currency
            )}.`
      );
      await fetchTicketStatus(ticketData.id);
    } catch (err) {
      setTicketError(err.message || 'Gagal mengirim respon nominal pinjaman baru.');
    } finally {
      setRespondingRevisedPrincipal(false);
    }
  };

  // Handler tombol "Minta Tambah" (maksimal 5x kesempatan)
  const handleRequestAddPrincipal = async () => {
    if (!ticketData?.id) return;
    const addRequestCount = Number(ticketData.principal_add_requests || 0);
    const maxAddRequests = 5;
    if (addRequestCount >= maxAddRequests) return;

    setRespondingRevisedPrincipal(true);
    setTicketError('');
    setAuctionSuccessMsg('');
    try {
      await resubmitLoanCounterOffer(
        ticketData.id,
        normalizeRewardPercent(ticketData.reward_percent, detectTicketContractType(ticketData)),
        { auctionType: 'request_add_principal' }
      );
      const nextUsed = addRequestCount + 1;
      setAuctionSuccessMsg(
        `Permintaan tambah nominal pokok ke-${nextUsed} dari ${maxAddRequests} berhasil dikirim. Penawaran sebelumnya gugur.`
      );
      await fetchTicketStatus(ticketData.id);
    } catch (err) {
      setTicketError(err.message || 'Gagal mengirim permintaan tambah nominal.');
    } finally {
      setRespondingRevisedPrincipal(false);
    }
  };

  // Handler respon debitur atas Persetujuan Tenor Final dari kreditur
  const handleRespondTenorOffer = async (agreed, approvedTenor) => {
    if (!ticketData?.id) return;
    const currentRewardPct = normalizeRewardPercent(
      ticketData.reward_percent,
      detectTicketContractType(ticketData)
    );

    setRespondingTenorOffer(true);
    setTicketError('');
    setAuctionSuccessMsg('');
    try {
      await resubmitLoanCounterOffer(ticketData.id, currentRewardPct, {
        auctionType: agreed ? 'accept_tenor_offer' : 'reject_tenor_offer',
        tenorMonths: approvedTenor,
        agreedTenorOffer: agreed
      });
      setAuctionSuccessMsg(
        agreed
          ? `Anda menyetujui ketentuan tenor final selama ${approvedTenor} bulan. Menunggu pencairan/ACC final dari kreditur.`
          : `Anda menolak ketentuan tenor ${approvedTenor} bulan. Pengajuan dibatalkan.`
      );
      await fetchTicketStatus(ticketData.id);
    } catch (err) {
      setTicketError(err.message || 'Gagal mengirim konfirmasi persetujuan tenor.');
    } finally {
      setRespondingTenorOffer(false);
    }
  };

  const handleDropProofPhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToBase64(file);
      setDropProofPhoto(compressed);
    } catch (err) {
      setTicketError(err.message || 'Gagal memproses foto bukti drop jaminan.');
    }
  };

  const handleSubmitDropProof = async (e) => {
    e.preventDefault();
    if (!ticketData?.id) return;
    if (!dropProofPhoto) {
      setTicketError('Foto bukti drop / serah terima barang jaminan wajib dilampirkan.');
      return;
    }

    setSubmittingDropProof(true);
    setTicketError('');
    setDropProofSuccessMsg('');
    try {
      await resubmitLoanCounterOffer(
        ticketData.id,
        normalizeRewardPercent(ticketData.reward_percent, detectTicketContractType(ticketData)),
        {
          auctionType: 'collateral_drop_proof',
          collateralDropProofPhoto: dropProofPhoto,
          collateralDropProofNote: dropProofNote.trim()
        }
      );
      setShowDropProofForm(false);
      setDropProofPhoto('');
      setDropProofNote('');
      setDropProofSuccessMsg(
        'Bukti drop barang jaminan berhasil dikirim! Menunggu pengecekan & konfirmasi oleh kreditur.'
      );
      await fetchTicketStatus(ticketData.id);
    } catch (err) {
      setTicketError(err.message || 'Gagal mengirim bukti drop barang jaminan.');
    } finally {
      setSubmittingDropProof(false);
    }
  };

  // Handler Submit Form Pengajuan Pengambilan Barang Jaminan Setelah Selesai Transaksi (Khusus Kontrak 3)
  const handleConfirmCollateralPickup = async (e) => {
    if (e) e.preventDefault();
    if (!ticketData?.id) return;

    if (!pickupForm.pickupDate || !pickupForm.pickupTime || !pickupForm.receiverName.trim()) {
      setTicketError('Tanggal pengambilan, jam pengambilan, dan nama penerima barang wajib diisi.');
      return;
    }

    setConfirmingPickup(true);
    setTicketError('');
    setPickupConfirmSuccess('');
    try {
      await resubmitLoanCounterOffer(
        ticketData.id,
        normalizeRewardPercent(ticketData.reward_percent, detectTicketContractType(ticketData)),
        {
          auctionType: 'confirm_collateral_pickup',
          pickupDate: pickupForm.pickupDate,
          pickupTime: pickupForm.pickupTime,
          pickupMethod: pickupForm.pickupMethod,
          receiverName: pickupForm.receiverName.trim(),
          pickupNotes: pickupForm.pickupNotes.trim(),
          pickupProofPhoto: pickupForm.pickupProofPhoto || ''
        }
      );
      setShowPickupForm(false);
      setPickupConfirmSuccess(
        `Form pengajuan pengambilan barang jaminan (${pickupForm.pickupDate} pukul ${pickupForm.pickupTime} — ${pickupForm.pickupMethod}) berhasil dikirim ke kreditur! Setelah serah terima barang selesai, seluruh data diri Anda akan otomatis dihapus permanen.`
      );
      await fetchTicketStatus(ticketData.id);
    } catch (err) {
      setTicketError(err.message || 'Gagal mengirim form pengajuan pengambilan barang jaminan.');
    } finally {
      setConfirmingPickup(false);
    }
  };

  const numericAmount = Number(form.requestedAmount) || 0;
  const rewardPct = Math.max(0, Number(form.rewardPercent) || 0);
  const rewardAmount = (numericAmount * rewardPct) / 100;
  const totalPayable = numericAmount + rewardAmount;
  const tenorCount = Math.max(1, Number(form.tenorMonths) || 1);
  const perMonthEstimate = form.isInstallment ? totalPayable / tenorCount : totalPayable;
  const penaltyInfo = getPenaltyTierInfo(form.contractType, numericAmount, form.currency, liveRates);

  // Simulasi denda & jatuh tempo menggunakan utilitas loanCalculations
  const previewDueDateObj = addMonthsSafely(formatLocalDateStr(new Date()), tenorCount);
  const previewDueDateStr = previewDueDateObj ? formatLocalDateStr(previewDueDateObj) : '';
  const previewSamplePenalty = computeTieredPenalty(
    numericAmount,
    30,
    form.currency,
    'auto',
    0,
    liveRates
  );
  const cityLabelFromAddress = extractCityFromAddress(form.debtorAddress);
  const tierTextsPreview = getDynamicTierTexts(form.currency, 'id', liveRates);

  const identitySectionNumber = selectedContract.requiresCollateral ? 5 : 4;
  const signatureSectionNumber = identitySectionNumber + 1;

  const hotlineInfo = resolveHotlineData(qrInfo, ticketData);
  const hotlineWaDigits = hotlineInfo.phone.replace(/\D/g, '').replace(/^0/, '62');

  const renderHotlineTriggerButton = () => (
    <button
      type="button"
      onClick={() => setShowHotlineModal(true)}
      className={`shrink-0 text-[11px] px-2.5 py-1 rounded border font-semibold inline-flex items-center gap-1.5 transition-colors ${ui.hotlineBtn}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          hotlineInfo.hasContent ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
        }`}
      />
      <span>Hotline</span>
    </button>
  );

  const renderHotlineModal = () => {
    if (!showHotlineModal) return null;
    return (
      <div
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={() => setShowHotlineModal(false)}
      >
        <div
          className={`max-w-md w-full border rounded-2xl p-5 space-y-4 shadow-2xl ${ui.modalCard}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className={`flex items-start justify-between gap-2 border-b pb-3 ${ui.borderDivider}`}>
            <div>
              <div className={`text-[10px] uppercase tracking-wider font-bold ${isDarkMode ? 'text-teal-300' : 'text-teal-700'}`}>
                Layanan Bantuan & Konfirmasi
              </div>
              <h3 className={`text-base font-bold mt-0.5 ${ui.headingText}`}>{hotlineInfo.label}</h3>
            </div>
            <button
              type="button"
              onClick={() => setShowHotlineModal(false)}
              className={`px-2.5 py-1 rounded-lg border text-xs ${ui.secondaryBtn}`}
            >
              ✕
            </button>
          </div>

          {!hotlineInfo.hasContent ? (
            <div className={`p-4 rounded-xl border text-center space-y-1.5 ${ui.innerBg}`}>
              <div className={`text-xs font-semibold ${ui.headingText}`}>
                {ticketData?.id ? 'Hotline Belum Tersedia' : 'Masukkan No. Pengajuan Anda'}
              </div>
              <p className={`text-[11px] leading-relaxed ${ui.mutedText}`}>
                {ticketData?.id
                  ? 'Pemberi pinjaman untuk tiket ini belum mengaktifkan atau mengisi nomor layanan Hotline.'
                  : 'Masukkan nomor pengajuan (kode tiket APP-...) dan klik Cek Status agar Anda otomatis terhubung dengan layanan Hotline milik pemberi pinjaman.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${ui.innerBg}`}>
                <div>
                  <span className={`text-[10px] block ${ui.sectionTitle}`}>Nomor Hotline / WhatsApp:</span>
                  {hotlineInfo.phone ? (
                    <span className={`font-mono font-bold text-sm select-all ${ui.headingText}`}>
                      {hotlineInfo.phone}
                    </span>
                  ) : (
                    <span className={`text-xs italic ${ui.mutedText}`}>Belum diisi (Kosong)</span>
                  )}
                </div>
                {hotlineInfo.phone && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(hotlineInfo.phone);
                      setCopiedHotline(true);
                      setTimeout(() => setCopiedHotline(false), 2000);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                  >
                    {copiedHotline ? '✓ Tersalin' : 'Salin Nomor'}
                  </button>
                )}
              </div>

              {hotlineInfo.hours && (
                <div className={`p-2.5 rounded-xl border ${ui.innerBg}`}>
                  <span className={`text-[10px] block ${ui.sectionTitle}`}>Jam Layanan:</span>
                  <span className={`font-medium ${ui.headingText}`}>{hotlineInfo.hours}</span>
                </div>
              )}

              {hotlineInfo.note && (
                <div className={`p-3 rounded-xl border leading-relaxed whitespace-pre-line ${ui.innerBg} ${ui.softText}`}>
                  {hotlineInfo.note}
                </div>
              )}
            </div>
          )}

          <div className={`flex flex-col sm:flex-row gap-2 pt-2 border-t ${ui.borderDivider}`}>
            {hotlineInfo.phone && (
              <a
                href={`https://wa.me/${hotlineWaDigits}?text=${encodeURIComponent(
                  `Halo, saya ingin bertanya terkait pengajuan pinjaman${
                    ticketData?.id ? ` (Tiket: ${ticketData.id})` : ''
                  }.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs text-center"
              >
                Hubungi via WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={() => setShowHotlineModal(false)}
              className={`flex-1 py-2.5 px-4 rounded-xl border font-semibold text-xs ${ui.secondaryBtn}`}
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    );
  };

  // =========================================================================
  // TAMPILAN 1: HALAMAN CEK STATUS TIKET, STATUS ANGSURAN & LELANG MULTI-OPSI
  // =========================================================================
  if (trackingMode || (!tokenParam && !submittedResult)) {
    const status = ticketData?.status || '';
    const isSettledDeleted =
      status === 'deleted_settled' ||
      status === 'settled_deleted' ||
      status === 'deleted';
    const ticketContractType = detectTicketContractType(ticketData);
    const isContract3 = ticketContractType === 'secured_collateral';
    const progress = extractInstallmentProgress(ticketData);

    // Kalkulasi keterlambatan, denda & pengingat jatuh tempo via loanCalculations
    const debtRecord = buildDebtRecordFromTicket(ticketData, progress);
    const lateInfo = debtRecord
      ? calculateLateStatus(debtRecord, null, ticketData?.currency || 'IDR', liveRates)
      : null;
    const dueReminder = debtRecord
      ? getDueReminderStatus(debtRecord, lateInfo, (progress?.remainingAmount ?? 0) <= 0)
      : null;
    const nextTermDateObj =
      debtRecord && progress
        ? getTermDueDate(debtRecord, Math.min(progress.installmentCount, progress.confirmedTermCount + 1))
        : null;
    const nextTermDateStr = nextTermDateObj ? formatLocalDateStr(nextTermDateObj) : '';

    // Nominal efektif termasuk denda apabila terlambat (atau dari kolom DB jika tersedia)
    const dbSyncedLateFee = Number(ticketData?.late_fee_amount || 0);
    const computedLateFee =
      lateInfo?.isLate && Number(lateInfo?.lateFeeAmount || 0) > 0
        ? Number(lateInfo.lateFeeAmount)
        : 0;
    const activeLateFee = Math.max(dbSyncedLateFee, computedLateFee);

    const effectiveTotalDue = progress ? progress.totalDue + activeLateFee : 0;

    const effectiveRemainingAmount = progress
      ? Math.max(0, effectiveTotalDue - progress.confirmedPaidAmount)
      : 0;

    // Termin berjalan = cicilan normal + denda keterlambatan (sama seperti modal kreditur)
    const effectivePerTermAmount = progress
      ? effectiveRemainingAmount > 0
        ? Math.min(effectiveRemainingAmount, progress.perTermAmount + activeLateFee)
        : progress.perTermAmount
      : 0;

    const effectiveProgressPercent =
      effectiveTotalDue > 0 && progress
        ? Math.min(100, Math.round((progress.confirmedPaidAmount / effectiveTotalDue) * 100))
        : 0;
        
    const hasPickupRequested =
      status === 'collateral_pickup_requested' ||
      String(ticketData?.collateral_feedback || '').includes('[PENGAJUAN AMBIL JAMINAN]');

    const effectiveStatus = hasPickupRequested ? 'collateral_pickup_requested' : status;

    const isContract3Completed =
      isContract3 &&
      !isSettledDeleted &&
      (effectiveStatus === 'collateral_pickup_notice' ||
        effectiveStatus === 'collateral_pickup_requested' ||
        effectiveStatus === 'settled' ||
        effectiveStatus === 'paid' ||
        (effectiveStatus === 'approved' && progress && progress.remainingAmount <= 0));

    const isCollateralPickupPhase = isContract3Completed;

    const maxAuctionReward = getContractMaxReward(ticketContractType);
    const displayTicketReward = normalizeRewardPercent(ticketData?.reward_percent, ticketContractType);
    const ticketCurrency = (ticketData?.currency || 'IDR').toUpperCase();
    const ticketPrincipal = Number(ticketData?.requested_amount || 0);
    const activeTicketTenor = Number(
      ticketData?.approved_tenor_months || ticketData?.tenor_months || 1
    );

    const canUpgradeToContract3 =
      ticketContractType === 'micro_unsecured' ||
      ticketContractType === 'standard_unsecured';

    const isNegotiableStatus =
     status === 'counter_offer' || status === 'pending';
    const creditorDestinationAccount = extractDestinationAccount(ticketData, qrInfo);
    const debtorSavedAccount = String(
      ticketData?.debtor_account_info || ticketData?.debtorAccountInfo || ''
    ).trim();

    const reportedTermNum = Number(paymentReport.installmentNumber || 1);
    const isReportedTermVerified =
      progress &&
      (reportedTermNum <= progress.confirmedTermCount ||
        progress.rawHistory?.some(
          (item) =>
            Number(item.installmentNumber) === reportedTermNum &&
            (item.status === 'verified' || item.status === 'paid' || item.verified)
        ));
    const showPaymentReportBanner = Boolean(paymentReportSuccess) && !isReportedTermVerified;

    const creditorOfferedPrincipal = extractOfferedPrincipal(ticketData);
    const addRequestCount = Number(ticketData?.principal_add_requests || 0);
    const maxAddRequests = 5;
    const canRequestAdd = addRequestCount < maxAddRequests;
    const showCreditorPrincipalOffer =
      creditorOfferedPrincipal > 0 &&
      status !== 'approved' &&
      !isSettledDeleted &&
      !isCollateralPickupPhase;

    const approvedTenorOffer = extractApprovedTenor(ticketData);
    const showCreditorTenorOffer = status === 'tenor_offer' && approvedTenorOffer > 0;

    return (
      <div className={`min-h-screen py-6 px-3 sm:px-4 transition-colors duration-200 ${ui.pageBg}`}>
        {renderHotlineModal()}
        <div className={`relative max-w-lg mx-auto border rounded-2xl p-4 sm:p-6 space-y-5 ${ui.cardBg}`}>
          {/* Simbol Dark/Light Mode di pojok kanan atas tanpa teks */}
          <span
            title={isDarkMode ? 'Dark Mode' : 'Light Mode'}
            className={`absolute top-3.5 right-3.5 w-7 h-7 flex items-center justify-center rounded-full border text-xs select-none ${ui.badgeMono}`}
          >
            {isDarkMode ? '🌙' : '☀️'}
          </span>

          <div className={`border-b pb-3 pr-9 flex items-start justify-between gap-2 ${ui.borderDivider}`}>
            <div>
              <h1 className={`text-lg font-bold leading-snug ${ui.headingText}`}>
                Cek Status Pengajuan &amp; Angsuran
              </h1>
              <p className={`text-xs mt-1 ${ui.mutedText}`}>
                Pantau status persetujuan (ACC), progres verifikasi cicilan, atau lakukan penawaran lelang / upgrade jaminan.
              </p>
            </div>
            {tokenParam && (
              <button
                type="button"
                onClick={() => setTrackingMode(false)}
                className={`shrink-0 text-[11px] px-2.5 py-1 rounded border ${ui.secondaryBtn}`}
              >
                Kembali ke Form
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchTicketStatus(ticketInput);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={ticketInput}
              onChange={(e) => setTicketInput(e.target.value)}
              placeholder="Contoh: APP-13BA-1sQ22"
              className={`min-w-0 flex-1 px-3 py-2 rounded-lg border text-sm font-mono focus:outline-none ${ui.inputBg}`}
            />
            <button
              type="submit"
              disabled={loadingTicket}
              className="shrink-0 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
            >
              {loadingTicket ? 'Cek...' : 'Cek Status'}
            </button>
          </form>
            <ServerSwitchBanner isDarkMode={isDarkMode} />
            
          {ticketError && (
            <div className={`p-3 rounded-lg border text-xs ${ui.alertError}`}>
              {ticketError}
            </div>
          )}

          {auctionSuccessMsg && (
            <div className={`p-3 rounded-lg border text-xs ${ui.alertSuccess}`}>
              {auctionSuccessMsg}
            </div>
          )}

          {pickupConfirmSuccess && (
            <div className={`p-3 rounded-lg border text-xs leading-relaxed ${ui.alertSuccess}`}>
              {pickupConfirmSuccess}
            </div>
          )}

          {showPaymentReportBanner && (
            <div className={`p-3 rounded-lg border text-xs leading-relaxed ${ui.alertInfo}`}>
              {paymentReportSuccess}
            </div>
          )}

          {/* TAMPILAN KHUSUS JIKA DATA TELAH DIHAPUS OLEH KREDITUR (HANYA DARI DATABASE) */}
          {ticketData && isSettledDeleted && (
            <div className={`border rounded-xl p-5 space-y-3 text-xs text-center ${ui.alertSuccess}`}>
              <div className="w-11 h-11 rounded-full bg-emerald-500/20 border border-emerald-500 text-emerald-400 flex items-center justify-center mx-auto text-lg font-bold">
                ✓
              </div>
              <div className={`font-bold text-sm ${ui.headingText}`}>
                Data Telah Dihapus oleh Kreditur
              </div>
              <p className="leading-relaxed">
                Data telah dihapus oleh kreditur. Nomor pengajuan{' '}
                <span className="font-mono font-bold">{ticketData.id}</span> sudah tidak berlaku.
                Terima kasih atas transaksinya.
              </p>
              <p className={`text-[11px] leading-relaxed ${ui.mutedText}`}>
                Seluruh data identitas, foto verifikasi, sidik jari, tanda tangan, serta dokumen jaminan Anda telah dihapus permanen dari sistem demi keamanan privasi.
              </p>
            </div>
          )}

          {/* TAMPILAN KHUSUS JIKA PENGAJUAN DITOLAK (REJECTED) */}
          {ticketData && status === 'rejected' && !isSettledDeleted && (
            <div className={`border rounded-xl p-5 space-y-3 text-xs text-center ${ui.alertError}`}>
              <div className="w-11 h-11 rounded-full bg-rose-500/20 border border-rose-500 text-rose-400 flex items-center justify-center mx-auto text-lg font-bold">
                ✕
              </div>
              <div className={`font-bold text-sm ${ui.headingText}`}>
                Pengajuan Ditolak
              </div>

              {ticketData.rejection_reason && (
                <div className={`p-3 rounded-lg border text-left space-y-1 ${ui.innerBg}`}>
                  <div className="font-semibold text-rose-400">Keterangan Kreditur:</div>
                  <p className={`leading-relaxed ${ui.softText}`}>{ticketData.rejection_reason}</p>
                </div>
              )}

              <p className="leading-relaxed font-medium">
                Nomor pengajuan <span className="font-mono font-bold">{ticketData.id}</span> telah ditolak dan{' '}
                <strong>data anda 100% otomatis terhapus dari database.</strong>
              </p>
              <p className={`text-[11px] leading-relaxed ${ui.mutedText}`}>
                Tiket pengajuan ini akan hangus dan tidak dapat ditemukan lagi dalam waktu 10 detik karena data tidak disimpan.
              </p>
            </div>
          )}

          {ticketData && !isSettledDeleted && status !== 'rejected' && (            <div className={`border rounded-xl p-3.5 sm:p-4 space-y-4 text-xs ${ui.innerBg}`}>
              <div className={`flex flex-wrap items-center justify-between gap-2 border-b pb-3 ${ui.borderDivider}`}>
                <div>
                  <div className={`text-[11px] ${ui.sectionTitle}`}>Pemohon</div>
                  <div className={`font-bold text-sm ${ui.headingText}`}>{ticketData.borrower_name}</div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full font-semibold text-[11px] border ${
                    isCollateralPickupPhase
                      ? isDarkMode
                        ? 'bg-purple-600/25 text-purple-200 border-purple-400'
                        : 'bg-purple-100 text-purple-900 border-purple-400'
                      : status === 'approved'
                      ? isDarkMode
                        ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500'
                        : 'bg-emerald-100 text-emerald-800 border-emerald-400'
                      : status === 'tenor_offer'
                      ? isDarkMode
                        ? 'bg-teal-600/20 text-teal-300 border-teal-500'
                        : 'bg-teal-100 text-teal-800 border-teal-400'
                      : status === 'borrower_agreed'
                      ? isDarkMode
                        ? 'bg-emerald-600/20 text-emerald-200 border-emerald-400'
                        : 'bg-emerald-100 text-emerald-800 border-emerald-400'
                      : status === 'rejected' || status === 'counter_offer'
                      ? isDarkMode
                        ? 'bg-red-600/20 text-red-300 border-red-500'
                        : 'bg-red-100 text-red-800 border-red-400'
                      : isDarkMode
                      ? 'bg-amber-600/20 text-amber-300 border-amber-500'
                      : 'bg-amber-100 text-amber-800 border-amber-400'
                  }`}
                >
                  {status === 'collateral_pickup_requested'
                    ? '📦 PENGAJUAN AMBIL JAMINAN TERKIRIM'
                    : isCollateralPickupPhase
                    ? '⚠️ LUNAS — AMBIL JAMINAN KONTRAK 3'
                    : status === 'approved'
                    ? '✓ DISETUJUI (ACC)'
                    : status === 'tenor_offer'
                    ? '📌 PERSETUJUAN TENOR FINAL'
                    : status === 'borrower_agreed'
                    ? '✓ KESEPAKATAN DISETUJUI'
                    : status === 'counter_offer'
                    ? '⚖ NEGOSIASI / LELANG'
                    : status === 'rejected'
                    ? '✕ DITOLAK'
                    : '⏳ MENUNGGU TINJAUAN'}
                </span>
              </div>
                    {/* PERINGATAN MERAH / KETERANGAN KREDITUR DI PALING ATAS (Otomatis hilang jika angsuran terkait sudah di-ACC) */}
              {(() => {
                const reasonText = String(ticketData?.rejection_reason || '').trim();
                if (!reasonText) return null;

                const isMutasiWarning = reasonText.includes('MUTASI BELUM MASUK');
                if (isMutasiWarning && progress) {
                  // Ambil nomor angsuran dari teks "[MUTASI BELUM MASUK - ANGSURAN KE-1]"
                  const termMatch = reasonText.match(/ANGSURAN KE-(\d+)/i);
                  const warnedTermNo = termMatch ? Number(termMatch[1]) : null;

                  // Cek apakah angsuran tersebut sudah di-ACC (terverifikasi) atau tagihan sudah lunas
                  const isWarnedTermPaid =
                    effectiveRemainingAmount <= 0 ||
                    (warnedTermNo !== null && warnedTermNo <= progress.confirmedTermCount) ||
                    (warnedTermNo !== null &&
                      progress.rawHistory?.some(
                        (item) =>
                          Number(item.installmentNumber || item.termNumber) === warnedTermNo &&
                          (item.status === 'verified' || item.status === 'paid' || item.verified)
                      ));

                  // Kalau sudah di-ACC pembayarannya, sembunyikan peringatan merah
                  if (isWarnedTermPaid) return null;
                }

                return (
                  <div className={`p-3.5 rounded-xl border space-y-1.5 ${ui.alertError}`}>
                    <div className="font-bold flex items-center gap-1.5">
                      {isMutasiWarning
                        ? '⚠ Peringatan: Mutasi Belum Masuk — Harap Segera Bayar!'
                        : 'Keterangan Kreditur:'}
                    </div>
                    <p className="leading-relaxed whitespace-pre-line">
                      {reasonText}
                    </p>
                  </div>
                );
              })()}

              {/* Pengingat jatuh tempo & status denda otomatis */}
              {status === 'approved' && progress && progress.remainingAmount > 0 && (dueReminder || lateInfo?.isLate) && (
                <div
                  className={`p-3 rounded-xl border text-[11px] space-y-1 ${
                    lateInfo?.isLate ? ui.alertError : ui.auctionBox
                  }`}
                >
                  <div className="font-bold">
                    {lateInfo?.isLate
                      ? `⚠ Keterlambatan Terdeteksi (${lateInfo.activeDaysLate} Hari Setelah Grace Period)`
                      : dueReminder?.type === 'today'
                      ? `⏰ Jatuh Tempo Hari Ini (${dueReminder.targetDueStr})`
                      : `🔔 Pengingat Jatuh Tempo: ${dueReminder?.daysLeft} Hari Lagi (${dueReminder?.targetDueStr})`}
                  </div>
                  {nextTermDateStr && (
                    <div className={ui.softText}>
                      Jadwal Jatuh Tempo Termin Berikutnya: <strong>{nextTermDateStr}</strong>
                    </div>
                  )}
                  {lateInfo?.lateFeeAmount > 0 && (
                    <div className="font-mono font-semibold">
                      Estimasi Denda ({lateInfo.effectiveLatePercent}%):{' '}
                      {formatCurrencyAmount(lateInfo.lateFeeAmount, ticketCurrency)}
                    </div>
                  )}
                </div>
              )}

              {/* FORM PENGAJUAN PENGAMBILAN BARANG JAMINAN KHUSUS KONTRAK 3 SETELAH TRANSAKSI SELESAI */}
              {isCollateralPickupPhase && (
                <div
                  className={`p-3.5 rounded-xl border space-y-3 ${
                    isDarkMode
                      ? 'bg-purple-950/60 border-purple-500/80 text-purple-100'
                      : 'bg-purple-50 border-purple-400 text-purple-950'
                  }`}
                >
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    <span>📦</span>
                    <span>
                      {status === 'collateral_pickup_requested'
                        ? 'Pengajuan Pengambilan Barang Jaminan (Kontrak 3) Sedang Diproses'
                        : 'Transaksi Kontrak 3 Selesai — Form Pengajuan Pengambilan Barang Jaminan'}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Seluruh kewajiban pinjaman Anda telah lunas. Silakan ajukan jadwal pengambilan barang jaminan Kontrak 3 (
                    <strong>{ticketData.collateral_desc || 'Barang Jaminan'}</strong>) melalui formulir di bawah ini agar kreditur menyiapkan serah terima pengembalian barang.
                  </p>

                  {status === 'collateral_pickup_requested' ? (
                    <div className={`p-3 rounded-lg border text-[11px] space-y-1.5 ${ui.innerBg}`}>
                      <div className="font-semibold text-purple-300">
                        ✓ Pengajuan jadwal pengambilan barang jaminan sudah diterima kreditur.
                      </div>
                      <p className={ui.mutedText}>
                        Setelah serah terima barang selesai dikonfirmasi, seluruh data diri dan lampiran identitas Anda akan otomatis dihapus permanen.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowPickupForm((prev) => !prev)}
                          className={`px-3 py-1.5 rounded-lg border font-semibold text-[11px] ${ui.secondaryBtn}`}
                        >
                          {showPickupForm ? 'Tutup Form' : 'Ubah Jadwal Pengambilan'}
                        </button>
                        {hotlineWaDigits && (
                          <a
                            href={`https://wa.me/${hotlineWaDigits}?text=${encodeURIComponent(
                              `Halo, saya ${ticketData.borrower_name} (Tiket: ${ticketData.id}). Saya sudah mengisi form pengambilan barang jaminan Kontrak 3 (${ticketData.collateral_desc || 'Barang Jaminan'}). Mohon konfirmasi jadwal serah terimanya.`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                          >
                            Konfirmasi via WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setShowPickupForm((prev) => !prev)}
                        className="px-3.5 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-bold text-[11px]"
                      >
                        {showPickupForm
                          ? 'Tutup Form Pengambilan'
                          : 'Isi Form Pengajuan Pengambilan Barang'}
                      </button>

                      {hotlineWaDigits && (
                        <a
                          href={`https://wa.me/${hotlineWaDigits}?text=${encodeURIComponent(
                            `Halo, saya ${ticketData.borrower_name} (Tiket: ${ticketData.id}). Pinjaman Kontrak 3 saya sudah lunas dan saya ingin mengambil barang jaminan (${ticketData.collateral_desc || 'Barang Jaminan'}).`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className={`px-3 py-2 rounded-lg border font-semibold text-[11px] ${ui.secondaryBtn}`}
                        >
                          Hubungi via WhatsApp
                        </a>
                      )}
                    </div>
                  )}

                  {showPickupForm && (
                    <form
                      onSubmit={handleConfirmCollateralPickup}
                      className={`p-3 rounded-xl border space-y-2.5 text-[11px] ${ui.innerBg}`}
                    >
                      <div className={`font-bold ${ui.headingText}`}>
                        Formulir Pengajuan Pengambilan Barang Jaminan (Kontrak 3)
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={`block mb-1 ${ui.mutedText}`}>Tanggal Pengambilan *</label>
                          <input
                            type="date"
                            required
                            value={pickupForm.pickupDate}
                            onChange={(e) =>
                              setPickupForm({ ...pickupForm, pickupDate: e.target.value })
                            }
                            className={`w-full px-2.5 py-1.5 rounded border ${ui.inputBg}`}
                          />
                        </div>
                        <div>
                          <label className={`block mb-1 ${ui.mutedText}`}>Perkiraan Jam *</label>
                          <input
                            type="time"
                            required
                            value={pickupForm.pickupTime}
                            onChange={(e) =>
                              setPickupForm({ ...pickupForm, pickupTime: e.target.value })
                            }
                            className={`w-full px-2.5 py-1.5 rounded border ${ui.inputBg}`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className={`block mb-1 ${ui.mutedText}`}>Metode Pengambilan *</label>
                          <select
                            value={pickupForm.pickupMethod}
                            onChange={(e) =>
                              setPickupForm({ ...pickupForm, pickupMethod: e.target.value })
                            }
                            className={`w-full px-2.5 py-1.5 rounded border ${ui.inputBg}`}
                          >
                            <option value="Ambil Langsung di Lokasi">Ambil Langsung di Lokasi</option>
                            <option value="Diwakilkan Keluarga / Kerabat">Diwakilkan Keluarga / Kerabat</option>
                            <option value="Kirim via Kurir / Ojol">Kirim via Kurir / Ojol</option>
                          </select>
                        </div>
                        <div>
                          <label className={`block mb-1 ${ui.mutedText}`}>Nama Penerima Barang *</label>
                          <input
                            type="text"
                            required
                            value={pickupForm.receiverName}
                            onChange={(e) =>
                              setPickupForm({ ...pickupForm, receiverName: e.target.value })
                            }
                            placeholder="Nama lengkap penerima..."
                            className={`w-full px-2.5 py-1.5 rounded border ${ui.inputBg}`}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={`block mb-1 ${ui.mutedText}`}>
                          Catatan Pengambilan (Alamat kirim jika kurir / keterangan tambahan)
                        </label>
                        <input
                          type="text"
                          value={pickupForm.pickupNotes}
                          onChange={(e) =>
                            setPickupForm({ ...pickupForm, pickupNotes: e.target.value })
                          }
                          placeholder="Contoh: Datang langsung membawa KTP asli..."
                          className={`w-full px-2.5 py-1.5 rounded border ${ui.inputBg}`}
                        />
                      </div>

                      <label className={`p-2.5 rounded-lg border border-dashed cursor-pointer flex items-center justify-between gap-2 ${ui.dashedBox}`}>
                        <span className={ui.softText}>
                          {pickupForm.pickupProofPhoto
                            ? '✓ Foto Identitas / Bukti Tambahan Terlampir'
                            : 'Lampirkan Foto KTP / Surat Kuasa (Opsional)'}
                        </span>
                        <span className={`shrink-0 underline ${ui.sectionTitle}`}>Pilih Foto</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePickupProofUpload}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={confirmingPickup}
                        className="w-full py-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold"
                      >
                        {confirmingPickup
                          ? 'Mengirim Pengajuan...'
                          : 'Kirim Pengajuan Pengambilan Barang Jaminan'}
                      </button>
                    </form>
                  )}
                </div>
              )}

              <div className={`grid grid-cols-2 gap-2.5 ${ui.softText}`}>
                <div>
                  <span className={`block ${ui.sectionTitle}`}>Pokok Pinjaman:</span>
                  <span className={`font-semibold ${ui.headingText}`}>
                    {formatCurrencyAmount(ticketData.requested_amount, ticketData.currency)}
                  </span>
                </div>
                <div>
                  <span className={`block ${ui.sectionTitle}`}>Imbalan Jasa:</span>
                  <span className={`font-semibold ${ui.labelText}`}>
                    {displayTicketReward}%
                  </span>
                </div>
                <div>
                  <span className={`block ${ui.sectionTitle}`}>Tenor & Skema:</span>
                  <span>
                    {activeTicketTenor} Bulan (
                    {Number(ticketData.is_installment) === 1 ? 'Cicilan Bulanan' : 'Pelunasan Akhir'})
                  </span>
                </div>
                <div>
                  <span className={`block ${ui.sectionTitle}`}>Skema Kontrak:</span>
                  <span className={`font-semibold ${ui.headingText}`}>
                    {ticketContractType === 'micro_unsecured'
                      ? 'Kontrak 1 (Mikro)'
                      : ticketContractType === 'secured_collateral'
                      ? 'Kontrak 3 (Dengan Jaminan)'
                      : 'Kontrak 2 (Tanpa Jaminan)'}
                  </span>
                </div>
                {debtorSavedAccount && (
                  <div className="col-span-2">
                    <span className={`block ${ui.sectionTitle}`}>No. Rekening / E-Wallet Pencairan Debitur:</span>
                    <span className={`font-semibold ${ui.headingText}`}>{debtorSavedAccount}</span>
                  </div>
                )}
              </div>

              {/* FEEDBACK STATUS ANGSURAN & KONFIRMASI TRANSFER (JIKA SUDAH ACC) */}
              {status === 'approved' && progress && (
                <div className={`p-3.5 rounded-xl border space-y-3 ${ui.subCardBg}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
                    <span className={`font-bold ${ui.labelText}`}>
                      Status Pembayaran & Verifikasi Angsuran
                    </span>
                    <span className={`w-fit text-[11px] font-mono px-2 py-0.5 rounded border ${ui.badgeMono}`}>
                      {progress.confirmedTermCount} / {progress.installmentCount} Termin ACC
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1">
                    <div className={`w-full h-2 rounded-full overflow-hidden border ${ui.innerBg}`}>
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${effectiveProgressPercent}%` }}
                      />
                    </div>
                    <div className={`flex flex-wrap justify-between gap-1 text-[11px] ${ui.mutedText}`}>
                      <span>Terverifikasi Masuk: {effectiveProgressPercent}%</span>
                      <span className="font-mono">
                        {formatCurrencyAmount(progress.confirmedPaidAmount, ticketData.currency)} /{' '}
                        {formatCurrencyAmount(effectiveTotalDue, ticketData.currency)}
                      </span>
                    </div>
                  </div>

                  {/* Rincian Pokok + Jasa & Denda Keterlambatan */}
                  <div className={`p-2.5 rounded-lg border space-y-1 text-[11px] ${ui.innerBg}`}>
                    <div className="flex justify-between">
                      <span className={ui.mutedText}>Pokok + Imbalan Jasa:</span>
                      <span className={`font-semibold ${ui.headingText}`}>
                        {formatCurrencyAmount(progress.baseTotalDue, ticketData.currency)}
                      </span>
                    </div>
                    {progress.historicalLateFeePaid > 0 && (
                      <div className="flex justify-between text-amber-400 font-semibold">
                        <span>Riwayat Denda Terbayar ({progress.lateHistoryCount}x Telat):</span>
                        <span>+ {formatCurrencyAmount(progress.historicalLateFeePaid, ticketData.currency)}</span>
                      </div>
                    )}
                    {activeLateFee > 0 && (
                      <div className="flex justify-between text-rose-400 font-semibold">
                        <span>
                          Denda Berjalan ({lateInfo?.effectiveLatePercent || 5}%
                          {lateInfo?.activeDaysLate ? ` • ${lateInfo.activeDaysLate} hari telat` : ''}):
                        </span>
                        <span>+ {formatCurrencyAmount(activeLateFee, ticketData.currency)}</span>
                      </div>
                    )}
                    <div className={`flex justify-between border-t pt-1 font-bold ${ui.borderDivider}`}>
                      <span className={ui.labelText}>Total Kewajiban:</span>
                      <span className={ui.headingText}>
                        {formatCurrencyAmount(effectiveTotalDue, ticketData.currency)}
                      </span>
                    </div>
                  </div>
                  {/* Rincian Angka */}
                  <div className={`grid grid-cols-2 gap-2 p-2.5 rounded-lg border text-[11px] ${ui.innerBg}`}>
                    <div>
                      <span className={`block ${ui.sectionTitle}`}>Nominal per Termin:</span>
                      <span className={`font-semibold ${ui.headingText}`}>
                        {formatCurrencyAmount(effectivePerTermAmount, ticketData.currency)}
                      </span>
                    </div>
                    <div>
                      <span className={`block ${ui.sectionTitle}`}>Sisa Kewajiban:</span>
                      <span className={`font-semibold ${isDarkMode ? 'text-amber-300' : 'text-amber-700'}`}>
                        {formatCurrencyAmount(effectiveRemainingAmount, ticketData.currency)}
                      </span>
                    </div>
                  </div>

                  {/* Rincian Status Tiap Angsuran ke-1 s.d. ke-N */}
                  <div className="space-y-1.5">
                    <div className={`text-[11px] font-semibold ${ui.labelText}`}>
                      Rincian Status Angsuran:
                    </div>
                    {Array.from({ length: progress.installmentCount }).map((_, idx) => {
                      const termNo = idx + 1;
                      const isVerified =
                        termNo <= progress.confirmedTermCount &&
                        !(termNo === progress.installmentCount && effectiveRemainingAmount > 0);

                      const matchedPaidRecord = progress.rawHistory.find(
                        (r) =>
                          (Number(r.installmentNumber || r.termNumber) === termNo ||
                            String(r.note || r.notes || '').includes(`Term #${termNo}`)) &&
                          (r.status === 'verified' || r.status === 'paid' || r.verified)
                      );

                      const paidThisTerm = Number(matchedPaidRecord?.amount || progress.perTermAmount);
                      const lateFeeThisTerm = Math.max(0, paidThisTerm - progress.perTermAmount);

                      const displayTermAmount = isVerified
                        ? paidThisTerm
                        : termNo === progress.confirmedTermCount + 1
                        ? effectivePerTermAmount
                        : progress.perTermAmount;

                      const termDueObj = debtRecord ? getTermDueDate(debtRecord, termNo) : null;
                      const termDueLabel = termDueObj ? formatLocalDateStr(termDueObj) : '';
                      const pendingReport =
                        !isVerified &&
                        progress.rawHistory.find(
                          (r) =>
                            Number(r.installmentNumber) === termNo &&
                            r.status === 'pending_verification'
                        );

                      return (
                        <div
                          key={termNo}
                          className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 p-2.5 rounded-lg border text-[11px] ${ui.innerBg}`}
                        >
                          <div className="leading-snug">
                            <span className={`font-semibold ${ui.headingText}`}>
                              {progress.isInstallment ? `Angsuran ke-${termNo}` : 'Pelunasan Penuh'}
                            </span>
                            <span className={`ml-1.5 ${ui.mutedText}`}>
                              ({formatCurrencyAmount(displayTermAmount, ticketData.currency)})
                            </span>
                            {isVerified && lateFeeThisTerm > 0 && (
                              <span className="ml-1.5 text-[10px] text-amber-400 font-semibold">
                                - Telat (+Denda {formatCurrencyAmount(lateFeeThisTerm, ticketData.currency)})
                              </span>
                            )}
                            {termDueLabel && (
                              <span className={`block text-[10px] ${ui.mutedText}`}>
                                Jatuh tempo: {termDueLabel}
                              </span>
                            )}
                          </div>

                          {isVerified ? (
                            <span className={`w-fit px-2 py-0.5 rounded border font-semibold text-[10px] ${
                              isDarkMode
                                ? 'bg-emerald-900/70 border-emerald-600 text-emerald-300'
                                : 'bg-emerald-100 border-emerald-400 text-emerald-800'
                            }`}>
                              ✓ Masuk & Dikonfirmasi Kreditur
                            </span>
                          ) : pendingReport ? (
                            <span className={`w-fit px-2 py-0.5 rounded border font-semibold text-[10px] ${
                              isDarkMode
                                ? 'bg-sky-950 border-sky-600 text-sky-300'
                                : 'bg-sky-100 border-sky-400 text-sky-800'
                            }`}>
                              ⏳ Sudah Transfer (Menunggu Cek Mutasi)
                            </span>
                          ) : (
                            <span className={`w-fit px-2 py-0.5 rounded border text-[10px] ${
                              isDarkMode
                                ? 'bg-amber-950/60 border-amber-700/70 text-amber-300'
                                : 'bg-amber-100 border-amber-400 text-amber-800'
                            }`}>
                              Belum Dibayar
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className={`p-2.5 rounded-lg border text-[11px] leading-relaxed ${ui.innerBg} ${ui.mutedText}`}>
                    <strong>Catatan Pembaruan Saldo:</strong> Pencatatan pembayaran masuk diverifikasi secara manual oleh kreditur setelah pengecekan mutasi rekening. Jika Anda sudah transfer namun status belum hijau, laporkan bukti transfer di bawah atau konfirmasi ke WhatsApp kreditur.
                  </div>

                  {effectiveRemainingAmount > 0 && (
                    <div className="space-y-2.5 pt-1">
                      <div className={`grid grid-cols-1 ${hotlineWaDigits ? 'sm:grid-cols-2' : ''} gap-2`}>
                        <button
                          type="button"
                          onClick={() => {
                            setShowPaymentReportForm((prev) => {
                              const nextOpen = !prev;
                              if (nextOpen) {
                                setPaymentReport((curr) => ({
                                  ...curr,
                                  installmentNumber: Math.min(
                                    progress.installmentCount,
                                    progress.confirmedTermCount + 1
                                  ),
                                  amount: String(Math.round(effectivePerTermAmount))
                                }));
                              }
                              return nextOpen;
                            });
                          }}
                          className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                        >
                          {showPaymentReportForm ? 'Tutup Form Lapor' : 'Lapor Sudah Transfer Cicilan'}
                        </button>
                        {hotlineWaDigits && (
                          <a
                            href={`https://wa.me/${hotlineWaDigits}?text=${encodeURIComponent(
                              `Halo, saya ${ticketData.borrower_name} (Tiket: ${ticketData.id}). Saya sudah transfer pembayaran ${
                                progress.isInstallment
                                  ? `angsuran ke-${Math.min(
                                      progress.installmentCount,
                                      progress.confirmedTermCount + 1
                                    )}`
                                  : 'pelunasan pinjaman'
                              } sebesar ${formatCurrencyAmount(
                                effectivePerTermAmount,
                                ticketData.currency
                              )}${
                                creditorDestinationAccount
                                  ? ` ke rekening tujuan (${creditorDestinationAccount})`
                                  : ''
                              }. Mohon dicek mutasinya ya.`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className={`w-full py-2 px-3 rounded-lg border font-semibold text-[11px] text-center ${ui.secondaryBtn}`}
                          >
                            Kirim Bukti via WA
                          </a>
                        )}
                      </div>

                      {showPaymentReportForm && (
                        <form
                          onSubmit={handleSubmitPaymentReport}
                          className={`p-3 rounded-lg border space-y-2.5 text-[11px] ${ui.innerBg}`}
                        >
                          <div className={`font-semibold ${ui.labelText}`}>
                            Form Konfirmasi Transfer Angsuran
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className={`block mb-1 ${ui.mutedText}`}>
                                Termin ke-
                                <span className={`ml-1 text-[10px] font-semibold ${ui.sectionTitle}`}>
                                  (Otomatis)
                                </span>
                              </label>
                              <input
                                type="text"
                                readOnly
                                tabIndex={-1}
                                value={Math.min(
                                  progress.installmentCount,
                                  progress.confirmedTermCount + 1
                                )}
                                className={`w-full px-2.5 py-1.5 rounded border font-mono cursor-not-allowed opacity-90 select-none ${ui.inputBg}`}
                              />
                            </div>
                            <div>
                              <label className={`block mb-1 ${ui.mutedText}`}>
                                Nominal Ditransfer ({ticketData.currency})
                                <span className={`ml-1 text-[10px] font-semibold ${ui.sectionTitle}`}>
                                  (Terkunci)
                                </span>
                              </label>
                              <input
                                type="text"
                                readOnly
                                tabIndex={-1}
                                value={formatCurrencyAmount(
                                  Math.round(effectivePerTermAmount),
                                  ticketData.currency
                                )}
                                className={`w-full px-2.5 py-1.5 rounded border font-mono font-semibold cursor-not-allowed opacity-90 select-none ${ui.inputBg}`}
                              />
                            </div>
                          </div>
                          <div>
                            <label className={`block mb-1 ${ui.mutedText}`}>
                              Bank / E-Wallet Tujuan & Nama Pengirim
                              <span className={`ml-1.5 text-[10px] font-semibold ${ui.sectionTitle}`}>
                                (Terkunci dari Kreditur)
                              </span>
                            </label>
                            <input
                              type="text"
                              required
                              readOnly
                              value={creditorDestinationAccount || 'Belum diatur oleh kreditur'}
                              className={`w-full px-2.5 py-1.5 rounded border cursor-not-allowed opacity-90 ${ui.inputBg}`}
                            />
                          </div>

                          <label className={`p-2.5 rounded-lg border border-dashed cursor-pointer flex items-center justify-between gap-2 ${ui.dashedBox}`}>
                            <span className={ui.softText}>
                              {paymentReport.proofImage
                                ? '✓ Foto Struk Transfer Terlampir'
                                : 'Lampirkan Foto Bukti Transfer (Opsional)'}
                            </span>
                            <span className={`shrink-0 underline ${ui.sectionTitle}`}>Pilih File</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleProofUpload}
                              className="hidden"
                            />
                          </label>

                          <button
                            type="submit"
                            disabled={submittingPaymentReport}
                            className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold"
                          >
                            {submittingPaymentReport
                              ? 'Menyimpan ke Sistem...'
                              : 'Simpan Status Sudah Transfer'}
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              )}              
              {(() => {
                const fbText = String(ticketData?.collateral_feedback || '');
                const isCollateralAccepted =
                  fbText.includes('[✓ BARANG JAMINAN DITERIMA]') ||
                  fbText.includes('BARANG JAMINAN DITERIMA') ||
                  fbText.toLowerCase().includes('telah diterima') ||
                  fbText.toLowerCase().includes('diverifikasi fisik');

                return (
                  <>
                    {dropProofSuccessMsg && !isCollateralAccepted && (
                      <div className={`p-3.5 rounded-xl border text-xs ${ui.alertInfo}`}>
                        {dropProofSuccessMsg}
                      </div>
                    )}

                    {ticketData.collateral_feedback && (
                      <div className={`p-3.5 rounded-xl border space-y-2.5 ${ui.subCardBg}`}>
                        <div className={`font-semibold ${isDarkMode ? 'text-sky-300' : 'text-sky-700'}`}>
                          Status & Instruksi Serah Terima Jaminan:
                        </div>

                        {isCollateralAccepted && (
                          <div className={`p-2.5 rounded-lg border text-xs font-semibold ${ui.alertSuccess}`}>
                            ✓ Barang jaminan telah diverifikasi oleh kreditur. Mohon tunggu dalam 10 menit s.d 1 jam, jika mengalami keterlambatan mohon beritahu kami, kirim no pengajuan anda! klik hotline untuk mengetahuinya!
                          </div>
                        )}

                        {!isCollateralAccepted && (
                           <p className={`leading-relaxed whitespace-pre-line ${ui.softText}`}>
                              {ticketData.collateral_feedback}
                           </p>
                          )}

                        {!isCollateralPickupPhase && !isCollateralAccepted && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setShowDropProofForm((prev) => !prev)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                            >
                              {showDropProofForm ? 'Tutup Form Bukti Drop' : 'Upload Bukti Drop Jaminan'}
                            </button>

                            {hotlineWaDigits && (
                              <a
                                href={`https://wa.me/${hotlineWaDigits}?text=${encodeURIComponent(
                                  `Halo, saya ${ticketData.borrower_name} (Tiket: ${ticketData.id}). Barang jaminan (${ticketData.collateral_desc}) sudah saya antar/kirim ke alamat drop-off sesuai instruksi. Mohon dicek ya.`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold text-[11px]"
                              >
                                Konfirmasi via WhatsApp
                              </a>
                            )}
                          </div>
                        )}

                        {showDropProofForm && !isCollateralPickupPhase && !isCollateralAccepted && (
                          <form
                            onSubmit={handleSubmitDropProof}
                            className={`p-3 rounded-lg border space-y-2.5 text-[11px] mt-2 ${ui.innerBg}`}
                          >
                            <div className={`font-semibold ${isDarkMode ? 'text-sky-300' : 'text-sky-700'}`}>
                              Form Upload Bukti Drop Barang Jaminan
                            </div>

                            <label className={`p-2.5 rounded-lg border border-dashed cursor-pointer flex items-center justify-between ${ui.dashedBox}`}>
                              <span className={ui.softText}>
                                {dropProofPhoto
                                  ? '✓ Foto Bukti Drop Terlampir'
                                  : 'Foto Bukti Barang Diantar / Drop *'}
                              </span>
                              <span className={`underline ${isDarkMode ? 'text-sky-400' : 'text-sky-700'}`}>Pilih Foto</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleDropProofPhotoChange}
                                className="hidden"
                              />
                            </label>

                            <div>
                              <label className={`block mb-1 ${ui.mutedText}`}>
                                Catatan Tambahan (Jam antar, titip ke siapa, dll)
                              </label>
                              <input
                                type="text"
                                value={dropProofNote}
                                onChange={(e) => setDropProofNote(e.target.value)}
                                placeholder="Contoh: Diantar jam 15.00 / dititip di pos..."
                                className={`w-full px-2.5 py-1.5 rounded border ${ui.inputBg}`}
                              />
                            </div>

                            <button
                              type="submit"
                              disabled={submittingDropProof}
                              className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold"
                            >
                              {submittingDropProof ? 'Mengirim Bukti...' : 'Kirim Bukti Drop Jaminan'}
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
              

              {/* RESPON PERSETUJUAN TENOR FINAL DARI KREDITUR (SETUJU / TOLAK) */}
              {showCreditorTenorOffer && (
                <div className={`p-3.5 rounded-xl border space-y-3 ${
                  isDarkMode ? 'bg-teal-950/50 border-teal-500/70' : 'bg-teal-50 border-teal-400'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-bold text-xs ${isDarkMode ? 'text-teal-200' : 'text-teal-900'}`}>
                      Ketentuan Tenor Final Kreditur
                    </span>
                    <span className="font-mono font-bold text-white text-xs px-2 py-0.5 rounded bg-teal-700">
                      {approvedTenorOffer} Bulan
                    </span>
                  </div>

                  <p className={`text-[11px] leading-relaxed ${isDarkMode ? 'text-teal-100/85' : 'text-teal-800'}`}>
                    Kreditur menetapkan tenor final menjadi <strong>{approvedTenorOffer} bulan</strong>. Silakan pilih <strong>Setuju</strong> atau <strong>Tolak</strong>:
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <button
                      type="button"
                      disabled={respondingTenorOffer}
                      onClick={() => handleRespondTenorOffer(true, approvedTenorOffer)}
                      className="py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold"
                    >
                      Setuju ({approvedTenorOffer} Bln)
                    </button>

                    <button
                      type="button"
                      disabled={respondingTenorOffer}
                      onClick={() => handleRespondTenorOffer(false, approvedTenorOffer)}
                      className="py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              )}

              {/* RESPON TAWARAN POKOK KREDITUR (OKE / TOLAK / MINTA TAMBAH MAKS 5X) */}
              {showCreditorPrincipalOffer && (
                <div className={`p-3.5 rounded-xl border space-y-3 ${
                  isDarkMode ? 'bg-indigo-950/45 border-indigo-500/70' : 'bg-indigo-50 border-indigo-300'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-bold text-xs ${isDarkMode ? 'text-indigo-200' : 'text-indigo-900'}`}>
                      Penawaran Pokok dari Kreditur
                    </span>
                    <span className={`font-mono font-bold text-xs ${ui.headingText}`}>
                      {formatCurrencyAmount(creditorOfferedPrincipal, ticketCurrency)}
                    </span>
                  </div>

                  <p className={`text-[11px] leading-relaxed ${isDarkMode ? 'text-indigo-100/85' : 'text-indigo-800'}`}>
                    Pengajuan awal ({formatCurrencyAmount(ticketPrincipal, ticketCurrency)}) sudah tidak berlaku.
                    {canRequestAdd
                      ? ` Sisa kesempatan Minta Tambah: ${maxAddRequests - addRequestCount}/${maxAddRequests}.`
                      : ' Kesempatan Minta Tambah (5x) sudah habis — silakan pilih Oke atau Tolak.'}
                  </p>

                  <div className={`grid gap-2 text-[11px] ${canRequestAdd ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    <button
                      type="button"
                      disabled={respondingRevisedPrincipal}
                      onClick={() => handleRespondRevisedPrincipal(true, creditorOfferedPrincipal)}
                      className="py-2 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold"
                    >
                      Oke
                    </button>

                    <button
                      type="button"
                      disabled={respondingRevisedPrincipal}
                      onClick={() => handleRespondRevisedPrincipal(false, creditorOfferedPrincipal)}
                      className="py-2 px-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold"
                    >
                      Tolak
                    </button>

                    {canRequestAdd && (
                      <button
                        type="button"
                        disabled={respondingRevisedPrincipal}
                        onClick={handleRequestAddPrincipal}
                        className="py-2 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-bold"
                      >
                        Minta Tambah ({addRequestCount + 1}/5)
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* SISTEM LELANG & NEGOSIASI DEBITUR */}
              {isNegotiableStatus && (
                <div className={`p-3.5 rounded-xl border space-y-3 ${ui.auctionBox}`}>
                  <div className={`font-semibold ${ui.auctionTitle}`}>
                    Sistem Lelang & Negosiasi Pengajuan
                  </div>
                  <p className={`text-[11px] leading-relaxed ${ui.auctionBody}`}>
                    Ajukan penawaran ulang tanpa perlu mengisi ulang data KTP/selfie. Fitur lelang ini berlaku atas dasar <strong>persetujuan bersama</strong> antara peminjam dan pemberi pinjaman.
                  </p>

                  <label className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer select-none ${ui.innerBg}`}>
                    <input
                      type="checkbox"
                      checked={agreedAuctionMutual}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAgreedAuctionMutual(checked);
                        if (!checked) setShowAuctionForm(false);
                      }}
                      className="mt-0.5 accent-amber-500"
                    />
                    <span className={`text-[11px] font-semibold leading-snug ${ui.headingText}`}>
                      Saya menyetujui bahwa penawaran lelang (imbalan jasa, maupun jaminan) ini dilakukan atas persetujuan bersama dan mengikat apabila disetujui kreditur.
                    </span>
                  </label>

                  {!showAuctionForm ? (
                    <button
                      type="button"
                      disabled={!agreedAuctionMutual}
                      onClick={() => {
                        setAuctionMode('reward');
                        setNewRewardPercent(String(displayTicketReward));
                        setShowAuctionForm(true);
                      }}
                      className="w-full py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-xs transition-opacity"
                    >
                      {agreedAuctionMutual
                        ? 'Buka Menu Lelang & Negosiasi Penawaran'
                        : 'Centang Persetujuan Bersama di Atas untuk Membuka Lelang'}
                    </button>
                  ) : (
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setAuctionMode('reward')}
                          className={`px-3 py-2 rounded-lg border text-left font-semibold w-full ${
                            auctionMode === 'reward'
                              ? isDarkMode
                                ? 'bg-amber-600/30 border-amber-400 text-amber-200'
                                : 'bg-amber-200/80 border-amber-500 text-amber-950'
                              : `${ui.innerBg} ${ui.mutedText}`
                          }`}
                        >
                          1. Lelang Imbalan Jasa (%) — Maks {maxAuctionReward}%
                        </button>
                        {canUpgradeToContract3 && (
                          <button
                            type="button"
                            onClick={() => setAuctionMode('upgrade_collateral')}
                            className={`px-3 py-2 rounded-lg border text-left font-semibold w-full ${
                              auctionMode === 'upgrade_collateral'
                                ? isDarkMode
                                  ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                                  : 'bg-sky-100 border-sky-500 text-sky-950'
                                : `${ui.innerBg} ${ui.mutedText}`
                            }`}
                          >
                            ★ Upgrade ke Kontrak 3 (Jaminan)
                          </button>
                        )}
                      </div>

                      {auctionMode === 'reward' && (
                        <form onSubmit={handleAuctionResubmit} className="space-y-2.5">
                          <label className={`block text-[11px] font-medium ${ui.auctionTitle}`}>
                            Masukkan Penawaran Imbalan Jasa Baru (%) (Maks {maxAuctionReward}%):
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max={maxAuctionReward}
                              required
                              value={newRewardPercent}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val !== '' && Number(val) > maxAuctionReward) {
                                  setNewRewardPercent(String(maxAuctionReward));
                                  return;
                                }
                                setNewRewardPercent(val);
                              }}
                              className={`min-w-0 flex-1 px-3 py-2 rounded-lg border text-sm font-mono focus:outline-none ${ui.inputBg}`}
                            />
                            <button
                              type="submit"
                              disabled={submittingAuction}
                              className="shrink-0 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs"
                            >
                              {submittingAuction ? 'Kirim...' : 'Kirim Penawaran'}
                            </button>
                          </div>
                          <div className={`text-[11px] break-all font-medium ${ui.labelText}`}>
                            Estimasi Hadiah Baru:{' '}
                            {formatCurrencyAmount(
                              (ticketPrincipal *
                                normalizeRewardPercent(newRewardPercent, ticketContractType)) /
                                100,
                              ticketCurrency
                            )}
                          </div>
                        </form>
                      )}

                      {auctionMode === 'upgrade_collateral' && canUpgradeToContract3 && (
                        <form onSubmit={handleAuctionResubmit} className="space-y-2.5">
                          <div className={`p-2 rounded-lg border text-[11px] ${ui.alertInfo}`}>
                            Upgrade pengajuan Anda dari{' '}
                            <strong>
                              {ticketContractType === 'micro_unsecured'
                                ? 'Kontrak 1 (Mikro)'
                                : 'Kontrak 2 (Tanpa Jaminan)'}
                            </strong>{' '}
                            ke <strong>Kontrak 3 (Dengan Jaminan)</strong>. Taksiran nilai jaminan akan ditentukan kreditur.
                          </div>
                          <div>
                            <label className={`block text-[11px] mb-1 font-medium ${ui.auctionTitle}`}>
                              Rincian Barang Jaminan *
                            </label>
                            <input
                              type="text"
                              required
                              value={upgradeCollateralDesc}
                              onChange={(e) => setUpgradeCollateralDesc(e.target.value)}
                              placeholder="Contoh: HP Xiaomi Redmi Note 13 Pro+ 5G Fullset..."
                              className={`w-full px-3 py-2 rounded-lg border text-xs ${ui.inputBg}`}
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                            <label className={`p-2.5 rounded-lg border border-dashed cursor-pointer ${ui.dashedBoxAccent}`}>
                              <span className={`block font-semibold ${ui.headingText}`}>
                                Foto Jaminan 1 (Utama) *
                              </span>
                              <span className={`text-[10px] ${ui.sectionTitle}`}>
                                {upgradePhotoCollateral1 ? '✓ Terlampir' : 'Pilih / ambil foto'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleUpgradeCollateralPhoto(1, e)}
                                className="hidden"
                              />
                            </label>
                            <label className={`p-2.5 rounded-lg border border-dashed cursor-pointer ${ui.dashedBoxAccent}`}>
                              <span className={`block font-semibold ${ui.headingText}`}>
                                Foto Jaminan 2 (Detail/Seri) *
                              </span>
                              <span className={`text-[10px] ${ui.sectionTitle}`}>
                                {upgradePhotoCollateral2 ? '✓ Terlampir' : 'Pilih / ambil foto'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleUpgradeCollateralPhoto(2, e)}
                                className="hidden"
                              />
                            </label>
                          </div>
                          <button
                            type="submit"
                            disabled={submittingAuction}
                            className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs"
                          >
                            {submittingAuction
                              ? 'Memproses Upgrade...'
                              : 'Upgrade ke Kontrak 3 & Kirim Bukti Jaminan'}
                          </button>
                       </form>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Tombol Hotline tepat di bawah kotak Tampilan 1, rata tengah, jarak 10mm */}
        <div style={{ marginTop: '10mm' }} className="max-w-lg mx-auto flex justify-center">
          {renderHotlineTriggerButton()}
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAMPILAN 2: LOADING / ERROR TOKEN QR
  // =========================================================================
  if (loadingToken) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 transition-colors duration-200 ${ui.pageBg}`}>
        <div className={`text-sm ${ui.labelText}`}>Memverifikasi tautan pengajuan pinjaman...</div>
      </div>
    );
  }

  if (tokenError) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 transition-colors duration-200 ${ui.pageBg}`}>
        <div className={`relative max-w-md w-full border rounded-xl p-6 text-center space-y-3 ${ui.cardBg}`}>
          <button
            type="button"
            onClick={() => window.location.reload()}
            title="Reload"
            className={`absolute top-3 right-3 w-7 h-7 flex items-center justify-center rounded-full border text-sm font-bold hover:opacity-80 active:rotate-180 transition-transform ${ui.badgeMono}`}
          >
            ↻
          </button>

          <div className="text-red-500 font-semibold text-base">
            {serverMismatchInfo
              ? `Link Lama (${serverMismatchInfo.oldSrv}) Diblokir`
              : 'Tautan Tidak Tersedia'}
          </div>

          <p className={`text-xs leading-relaxed ${ui.mutedText}`}>{tokenError}</p>

          {serverMismatchInfo ? (
            <div className={`p-3 rounded-lg border text-left space-y-2 ${ui.innerBg}`}>
              <div className={`text-[11px] font-semibold ${ui.sectionTitle}`}>
                Link Baru yang Disarankan ({serverMismatchInfo.newSrvLabel}):
              </div>
              <div className={`p-2 rounded border font-mono text-[10px] break-all ${ui.subCardBg} ${ui.softText}`}>
                {serverMismatchInfo.suggestedUrl}
              </div>
              <div className="text-[11px] font-semibold text-amber-400 animate-pulse">
             ⏳ Mengalihkan &amp; memuat ulang otomatis ke {serverMismatchInfo.newSrv} dalam 2 detik...
            </div>
              <button
                type="button"
                onClick={() =>
                  handleQuickSwitchServer(
                    serverMismatchInfo.newSrv,
                    serverMismatchInfo.suggestedToken
                  )
                }
                className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
              >
                🔄 Buka Link Baru ({serverMismatchInfo.newSrv}) Sekarang
              </button>
            </div>
          ) : (
            <>
              <ServerSwitchBanner isDarkMode={isDarkMode} />
              <button
                type="button"
                onClick={() =>
                  handleQuickSwitchServer(activeSrv === 'JP1' ? 'SG1' : 'JP1')
                }
                className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
              >
                🔄 Pindah ke Server {activeSrv === 'JP1' ? 'SG1' : 'JP1'} &amp; Reload
              </button>
            </>
          )}
        </div>
      </div>
    );
  }
  
  // =========================================================================
  // TAMPILAN 3: BUKTI PENGIRIMAN & LINK TRACKING STATUS OTOMATIS
  // =========================================================================
  if (submittedResult) {
    const statusUrl = `${window.location.origin}/apply?ticket=${submittedResult.id}${
      activeSrv !== 'AUTO' ? `&srv=${activeSrv}` : ''
    }`;
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 transition-colors duration-200 ${ui.pageBg}`}>
        {renderHotlineModal()}
        <div className={`max-w-md w-full border rounded-2xl p-6 text-center space-y-4 ${ui.cardBg}`}>
          <div className="flex justify-end">{renderHotlineTriggerButton()}</div>
          <div className="w-12 h-12 rounded-full bg-emerald-600/20 border border-emerald-500 text-emerald-500 flex items-center justify-center mx-auto text-xl font-bold">
            ✓
          </div>
          <h2 className={`text-lg font-bold ${ui.headingText}`}>Pengajuan Berhasil Dikirim</h2>
          <p className={`text-xs leading-relaxed ${ui.mutedText}`}>
            Data pengajuan pinjaman Anda telah masuk ke sistem{' '}
            <span className={`font-semibold ${ui.labelText}`}>Pemberi Pinjaman Terverifikasi</span>.
          </p>

          <div className={`border rounded-xl p-3.5 text-xs space-y-2.5 text-left ${ui.innerBg}`}>
            <div>
              <span className={`block text-[11px] mb-1 ${ui.sectionTitle}`}>Nomor Tiket Pengajuan:</span>
              <div className={`flex items-center justify-between gap-2 p-2 rounded border ${ui.subCardBg}`}>
                <span className={`font-mono font-bold text-xs sm:text-sm select-all ${ui.headingText}`}>
                  {submittedResult.id}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(submittedResult.id);
                    setCopiedTicket(true);
                    setTimeout(() => setCopiedTicket(false), 2000);
                  }}
                  className="shrink-0 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                >
                  {copiedTicket ? '✓ Tersalin' : 'Salin Tiket'}
                </button>
              </div>
            </div>

            <div>
              <span className={`block text-[11px] ${ui.sectionTitle}`}>Link Pantau Status / Angsuran / Lelang Jasa:</span>
              <div className={`mt-1 p-2 rounded border font-mono text-[11px] break-all ${ui.subCardBg} ${ui.softText}`}>
                {statusUrl}
              </div>
            </div>

            <a
              href={statusUrl}
              className={`w-full py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center ${ui.secondaryBtn}`}
            >
              Buka Status Sekarang
            </a>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAMPILAN 4: FORMULIR PENGAJUAN PINJAMAN PUBLIK LENGKAP
  // =========================================================================
  return (
    <div className={`min-h-screen py-6 px-4 transition-colors duration-200 ${ui.pageBg}`}>
      {renderHotlineModal()}
      <div className={`relative max-w-2xl mx-auto border rounded-2xl p-5 sm:p-7 space-y-6 ${ui.cardBg}`}>
        {/* Simbol Dark/Light Mode saja di pojok kanan atas, jarak 5mm dari garis kotak */}
        <span
          title={isDarkMode ? 'Dark Mode' : 'Light Mode'}
          style={{ top: '5mm', right: '5mm' }}
          className={`absolute w-7 h-7 flex items-center justify-center rounded-full border text-xs select-none ${ui.badgeMono}`}
        >
          {isDarkMode ? '🌙' : '☀️'}
        </span>

        <div className={`border-b pb-4 pr-10 flex flex-wrap items-center justify-between gap-2 ${ui.borderDivider}`}>
          <h1 className={`text-lg sm:text-xl font-bold ${ui.headingText}`}>
            Formulir Pengajuan Pinjaman
          </h1>
          <div className="flex items-center gap-2">
            {renderHotlineTriggerButton()}
            <button
              type="button"
              onClick={() => setTrackingMode(true)}
              className={`text-[11px] px-2.5 py-1 rounded border ${ui.secondaryBtn}`}
            >
              Cek Status Tiket
            </button>
            <span className={`text-[11px] font-mono px-2.5 py-1 rounded border ${ui.badgeMono}`}>
              {qrInfo?.token}
            </span>
           <button
              type="button"
              onClick={() =>
                handleQuickSwitchServer(activeSrv === 'JP1' ? 'SG1' : 'JP1')
              }
              title="Klik untuk pindah server & reload"
              className={`text-[10px] font-mono px-2.5 py-1 rounded border font-bold cursor-pointer hover:opacity-80 active:scale-95 transition-all ${ui.badgeMono}`}
            >
              🌐 {activeSrv === 'JP1' ? 'JP1 → SG1' : 'SG1 → JP1'}
            </button>
          </div>
        </div>
        <ServerSwitchBanner isDarkMode={isDarkMode} />
        {formError && (
          <div className={`p-3.5 rounded-xl border text-xs leading-relaxed ${ui.alertError}`}>
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* BAGIAN 1: IDENTITAS WAJIB PEMINJAM + KOLOM NOREK DEBITUR */}
          <div className="space-y-3">
            <div className={`text-xs font-bold uppercase tracking-wider ${ui.sectionTitle}`}>
              1. Data Identitas &amp; Rekening Pencairan Peminjam (Wajib Diisi Semua)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-xs mb-1 ${ui.labelText}`}>Nama Lengkap (Sesuai KTP) *</label>
                <input
                  type="text"
                  required
                  value={form.borrowerName}
                  onChange={(e) => setForm({ ...form, borrowerName: e.target.value })}
                  placeholder="Nama lengkap peminjam"
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none ${ui.inputBg}`}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className={`text-xs ${ui.labelText}`}>
                    {form.idType === 'nik' ? 'NIK KTP (16 Digit) *' : 'No. Paspor Indonesia *'}
                  </label>
                  <select
                    value={form.idType}
                    onChange={(e) =>
                      setForm({ ...form, idType: e.target.value, debtorId: '' })
                    }
                    className={`text-[10px] px-1.5 py-0.5 rounded border ${ui.inputBg}`}
                  >
                    <option value="nik">KTP (NIK)</option>
                    <option value="passport">Paspor</option>
                  </select>
                </div>

                <input
                  type="text"
                  inputMode={form.idType === 'nik' ? 'numeric' : 'text'}
                  maxLength={form.idType === 'nik' ? 16 : 9}
                  required
                  value={form.debtorId}
                  onChange={(e) => {
                    if (form.idType === 'nik') {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 16);
                      setForm({ ...form, debtorId: digitsOnly });
                    } else {
                      const cleaned = e.target.value
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, 9);
                      setForm({ ...form, debtorId: cleaned });
                    }
                  }}
                  placeholder={
                    form.idType === 'nik'
                      ? '16 digit angka NIK KTP'
                      : 'Contoh: A1234567'
                  }
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm font-mono focus:outline-none ${
                    form.debtorId.length > 0 && !isDebtorIdValid
                      ? 'border-red-500 focus:border-red-400'
                      : ''
                  } ${ui.inputBg}`}
                />

                {form.debtorId.length > 0 && !isDebtorIdValid && (
                  <span className="text-[10px] text-red-400 block mt-1">
                    {form.idType === 'nik'
                      ? `NIK wajib 16 digit angka (${form.debtorId.length}/16).`
                      : 'Format paspor: 1–2 huruf diikuti 6–7 angka (contoh: A12X4567).'}
                  </span>
                )}
              </div>
            </div>

            <div>
              <label className={`block text-xs mb-1 ${ui.labelText}`}>Alamat Lengkap Domisili / KTP *</label>
              <textarea
                rows={2}
                required
                value={form.debtorAddress}
                onChange={(e) => setForm({ ...form, debtorAddress: e.target.value })}
                placeholder="Jalan, No. Rumah, RT/RW, Kelurahan, Kecamatan, Kota..."
                className={`w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none ${ui.inputBg}`}
              />
              {cityLabelFromAddress && (
                <span className={`text-[10px] block mt-1 ${ui.mutedText}`}>
                  Wilayah terdeteksi: <strong>{cityLabelFromAddress}</strong>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-xs mb-1 ${ui.labelText}`}>No. HP / WhatsApp Aktif *</label>
                <input
                  type="tel"
                  required
                  value={form.borrowerPhone}
                  onChange={(e) => setForm({ ...form, borrowerPhone: e.target.value })}
                  placeholder="08xxxxxxxxxx"
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none ${ui.inputBg}`}
                />
              </div>
              <div>
                <label className={`block text-xs mb-1 ${ui.labelText}`}>No. HP Kontak Darurat *</label>
                <input
                  type="tel"
                  required
                  value={form.emergencyPhone}
                  onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })}
                  placeholder="Nomor keluarga / kerabat aktif"
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none ${ui.inputBg}`}
                />
              </div>
            </div>

            <div>
              <label className={`block text-xs mb-1 ${ui.labelText}`}>
                No. Rekening Bank / E-Wallet Debitur (Tujuan Pencairan Dana) *
              </label>
              <input
                type="text"
                required
                value={form.debtorAccountInfo}
                onChange={(e) => setForm({ ...form, debtorAccountInfo: e.target.value })}
                placeholder="Contoh: BCA 1234567890 a.n Nama Peminjam / DANA 0812xxxxxxxx"
                className={`w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none ${ui.inputBg}`}
              />
              <span className={`text-[10px] block mt-1 ${ui.mutedText}`}>
                Nama pemilik rekening / e-wallet wajib sesuai dengan nama peminjam di KTP dan akan tercantum pada kontrak.
              </span>
            </div>

            {/* TOGGLE CEKLIS VERIFIKASI DATA DIRI DIISI DENGAN BENAR */}
            <label
              className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer select-none transition-colors ${
                form.agreedIdentityTruth
                  ? isDarkMode
                    ? 'bg-emerald-900/35 border-emerald-500'
                    : 'bg-emerald-100/80 border-emerald-500'
                  : ui.innerBg
              }`}
            >
              <input
                type="checkbox"
                checked={form.agreedIdentityTruth}
                disabled={!isIdentityFieldsFilled}
                onChange={(e) => setForm({ ...form, agreedIdentityTruth: e.target.checked })}
                className="mt-0.5 accent-emerald-500 disabled:opacity-40"
              />
              <span className={`text-xs font-semibold leading-snug ${ui.headingText}`}>
                Saya menyatakan bahwa seluruh data diri di atas (Nama Lengkap, NIK, Alamat, No. HP, Kontak Darurat, dan No. Rekening Pencairan) telah diisi dengan benar dan sesuai identitas asli. *
                {!isIdentityFieldsFilled && (
                  <span className={`block text-[10px] font-normal mt-0.5 ${ui.mutedText}`}>
                    (Lengkapi semua kolom data diri &amp; rekening di atas terlebih dahulu untuk mengaktifkan centang ini)
                  </span>
                )}
              </span>
            </label>
          </div>

          {/* BAGIAN 2: PILIHAN 3 KONTRAK & BACA PASAL 1-5 */}
          <div className={`space-y-3 pt-4 border-t ${ui.borderDivider}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`text-xs font-bold uppercase tracking-wider ${ui.sectionTitle}`}>
                2. Pilih Jenis Kontrak & Baca Seluruh Pasal (Wajib)
              </span>
              <div className="flex items-center gap-1.5">
                <span className={`text-[11px] ${ui.labelText}`}>Mata Uang Kontrak:</span>
                <select
                  value={form.currency}
                  onChange={(e) => handleCurrencyChange(e.target.value)}
                  className={`px-2 py-1 rounded border text-xs font-semibold ${ui.inputBg}`}
                >
                  {CURRENCY_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code} ({getCurrencySymbolDynamic(code)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className={`text-[11px] ${ui.mutedText}`}>
              Pilih salah satu dari 3 skema kontrak di bawah ini (batas nominal & ketentuan pasal otomatis menyesuaikan mata uang <strong>{form.currency}</strong>), baca seluruh Pasal 1 s.d. Pasal 5, lalu centang kotak persetujuan.
            </p>

            {/* 3 Kartu Pilihan Kontrak */}
            <div className="grid grid-cols-1 gap-2.5">
              {dynamicContracts.map((ct) => {
                const isSelected = form.contractType === ct.id;
                const ctMin = convertIdrLimit(ct.minIdr, form.currency, liveRates);
                const ctMax = convertIdrLimit(ct.maxIdr, form.currency, liveRates);
                return (
                  <label
                    key={ct.id}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-colors flex items-start gap-3 ${
                      isSelected ? ui.contractSelected : ui.contractDefault
                    }`}
                  >
                    <input
                      type="radio"
                      name="contractType"
                      checked={isSelected}
                      onChange={() => handleContractChange(ct.id)}
                      className="mt-1 accent-emerald-500"
                    />
                    <div className="flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-700 text-white">
                            {ct.badge}
                          </span>
                          <span className={`text-xs font-bold ${ui.headingText}`}>{ct.title}</span>
                        </div>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${ct.approvalBadgeClass}`}
                        >
                          {ct.approvalBadge}
                        </span>
                      </div>
                      <p className={`text-[11px] ${ui.mutedText}`}>{ct.subtitle}</p>
                      <div className={`text-[10px] font-mono ${ui.labelText}`}>
                        Limit Nominal ({form.currency}): {formatMoney(ctMin)} – {formatMoney(ctMax)}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Kotak Baca Full Pasal 1 - 5 dari Kontrak Terpilih */}
            <div className={`border rounded-xl p-4 space-y-3 ${ui.innerBg}`}>
              <div className={`flex flex-wrap items-center justify-between gap-2 border-b pb-2 ${ui.borderDivider}`}>
                <span className={`text-xs font-bold ${ui.labelText}`}>{selectedContract.title}</span>
                <span className={`text-[10px] ${ui.sectionTitle}`}>Pasal 1 – 5 [{form.currency}]</span>
              </div>

              <div className={`max-h-72 overflow-y-auto pr-2 space-y-3 text-[11px] leading-relaxed ${ui.softText}`}>
                <div className="space-y-1">
                  <div className={`font-bold ${ui.labelText}`}>PASAL 1 - POKOK PINJAMAN & IMBALAN JASA</div>
                  {selectedContract.pasal1Items.map((item, idx) => (
                    <p key={idx}>{item}</p>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className={`font-bold ${ui.labelText}`}>PASAL 2 - DENDA KETERLAMBATAN</div>
                  <p>{selectedContract.pasal2Intro}</p>
                  {selectedContract.pasal2Items.map((item, idx) => (
                    <p key={idx}>{item}</p>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className={`font-bold ${ui.labelText}`}>{selectedContract.pasal3Title}</div>
                  {selectedContract.pasal3Items.map((item, idx) => (
                    <p key={idx}>{item}</p>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className={`font-bold ${ui.labelText}`}>{selectedContract.pasal4Title}</div>
                  {selectedContract.pasal4Items.map((item, idx) => (
                    <p key={idx}>{item}</p>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className={`font-bold ${ui.labelText}`}>PASAL 5 - PENUTUP & PERSETUJUAN</div>
                  {selectedContract.pasal5Items.map((item, idx) => (
                    <p key={idx}>{item}</p>
                  ))}
                </div>
              </div>

              <label className={`flex items-start gap-2.5 pt-2.5 border-t cursor-pointer select-none ${ui.borderDivider}`}>
                <input
                  type="checkbox"
                  checked={form.agreedAllClauses}
                  onChange={(e) => setForm({ ...form, agreedAllClauses: e.target.checked })}
                  className="mt-0.5 accent-emerald-500"
                />
                <span className={`text-xs font-semibold ${ui.headingText}`}>
                  Saya telah membaca seluruh isi {selectedContract.title} (Pasal 1 s.d. Pasal 5 beserta seluruh ayatnya) dan menyetujui ketentuan tersebut. *
                </span>
              </label>
            </div>
          </div>

          {/* BAGIAN 3: NOMINAL & TENOR */}
          <div className={`space-y-3 pt-4 border-t ${ui.borderDivider}`}>
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className={`text-xs font-bold uppercase tracking-wider ${ui.sectionTitle}`}>
                3. Rincian Pinjaman & Penawaran Imbalan Jasa
              </span>
              <span className={`text-[11px] font-mono ${isDarkMode ? 'text-amber-300' : 'text-amber-700'}`}>
                Batas {selectedContract.badge}: {formatMoney(contractLimits.min)} – {formatMoney(contractLimits.max)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8">
                <label className={`block text-xs mb-1 ${ui.labelText}`}>
                  Nominal Pokok ({form.currency} — Maks {formatMoney(contractLimits.max)}) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={formatNumberInputDisplay(form.requestedAmount, form.currency)}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  placeholder={`Min ${formatNumberInputDisplay(contractLimits.min, form.currency)} – Maks ${formatNumberInputDisplay(contractLimits.max, form.currency)}`}
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm font-mono focus:outline-none ${ui.inputBg}`}
                />
              </div>

              <div className="sm:col-span-4">
                <label className={`block text-xs mb-1 ${ui.labelText}`}>Tenor (Bulan) *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="Bulan"
                  value={form.tenorMonths}
                  onChange={(e) => handleTenorChange(e.target.value)}
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none ${
                    showUnrealisticTenorWarning
                      ? 'border-red-500 focus:border-red-400'
                      : ''
                  } ${ui.inputBg}`}
                />
              </div>
            </div>

            {showUnrealisticTenorWarning && (
              <div className={`p-2.5 rounded-lg border text-[11px] font-medium ${ui.alertError}`}>
                ⚠ Masukan Tenor realistis!
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className={`block text-xs mb-1 ${ui.labelText}`}>
                  Penawaran Imbalan Jasa / Hadiah (%) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max={getContractMaxReward(form.contractType)}
                  required
                  value={form.rewardPercent}
                  onChange={(e) => {
                    const val = e.target.value;
                    const maxFormReward = getContractMaxReward(form.contractType);
                    if (val !== '' && Number(val) > maxFormReward) {
                      setForm({ ...form, rewardPercent: String(maxFormReward) });
                      return;
                    }
                    setForm({ ...form, rewardPercent: val });
                  }}
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none ${ui.inputBg}`}
                />
                <span className={`text-[10px] ${ui.mutedText}`}>
                  {form.contractType === 'secured_collateral'
                    ? 'Khusus Kontrak 3 (Jaminan): Maksimal 12,5% (dapat dinegosiasikan/lelang)'
                    : 'Kontrak 1 & 2 (Tanpa Jaminan): Maksimal 20% (dapat dinegosiasikan/lelang)'}
                </span>
              </div>

              <label className={`flex items-center gap-2.5 p-3 rounded-lg border cursor-pointer text-xs mt-1 sm:mt-4 ${ui.innerBg}`}>
                <input
                  type="checkbox"
                  checked={form.isInstallment}
                  onChange={(e) => setForm({ ...form, isInstallment: e.target.checked })}
                  className="accent-emerald-500"
                />
                <span>Ajukan Pembayaran Cicilan Bulanan ({tenorCount}x)</span>
              </label>
            </div>

            {/* SIMULASI REAL-TIME LENGKAP */}
            <div className={`border rounded-xl p-4 space-y-3 text-xs ${ui.innerBg}`}>
              <div className={`flex items-center justify-between border-b pb-2 ${ui.borderDivider}`}>
                <span className={`font-bold ${ui.labelText}`}>Simulasi Kewajiban & Ketentuan Denda Real-Time</span>
                <span className={`px-2 py-0.5 rounded font-mono text-[11px] border ${ui.badgeMono}`}>
                  {form.currency}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className={ui.mutedText}>Pinjaman Pokok:</div>
                <div className={`text-right font-semibold ${ui.headingText}`}>{formatMoney(numericAmount)}</div>

                <div className={ui.mutedText}>Imbalan Jasa ({rewardPct}%):</div>
                <div className={`text-right font-semibold ${ui.labelText}`}>+ {formatMoney(rewardAmount)}</div>

                <div className={`border-t pt-1.5 font-semibold ${ui.mutedText} ${ui.borderDivider}`}>
                  Total Pengembalian (Pokok + Jasa):
                </div>
                <div className={`text-right font-bold border-t pt-1.5 text-sm ${ui.sectionTitle} ${ui.borderDivider}`}>
                  {formatMoney(totalPayable)}
                </div>

                <div className={ui.mutedText}>
                  {form.isInstallment ? `Estimasi Cicilan (${tenorCount} Bulan):` : `Pelunasan Akhir (${tenorCount} Bulan):`}
                </div>
                <div className={`text-right font-semibold ${ui.headingText}`}>
                  {formatMoney(perMonthEstimate)} {form.isInstallment ? '/ bulan' : ''}
                </div>

                {previewDueDateStr && (
                  <>
                    <div className={ui.mutedText}>Estimasi Jatuh Tempo Akhir:</div>
                    <div className={`text-right font-mono font-semibold ${ui.headingText}`}>
                      {previewDueDateStr}
                    </div>
                  </>
                )}
              </div>

              <div className={`p-3 rounded-lg border space-y-1 text-[11px] ${ui.subCardBg}`}>
                <div className={`font-semibold ${isDarkMode ? 'text-amber-300' : 'text-amber-700'}`}>
                  Skema Denda Berlaku: {penaltyInfo.tierName}
                </div>
                <div className={ui.softText}>• Grace Period: 1 hari kalender setelah jatuh tempo (denda mulai H+2).</div>
                <div className={ui.softText}>
                  - Periode Awal: {penaltyInfo.firstPeriod}{' '}
                  {numericAmount > 0 && (
                    <strong className={isDarkMode ? 'text-amber-200' : 'text-amber-800'}>
                      ({formatMoney(penaltyInfo.estFirstPenalty)})
                    </strong>
                  )}
                </div>
                <div className={ui.softText}>• Periode Lanjutan: {penaltyInfo.nextPeriod}</div>
                <div className={ui.softText}>
                  - Batas Maksimal Denda: {penaltyInfo.maxCap}{' '}
                  {numericAmount > 0 && (
                    <strong className={isDarkMode ? 'text-amber-200' : 'text-amber-800'}>
                      (Maks {formatMoney(penaltyInfo.estMaxPenalty)})
                    </strong>
                  )}
                </div>
                {numericAmount > 0 && previewSamplePenalty.amount > 0 && (
                  <div className={`pt-1 font-mono ${ui.mutedText}`}>
                    - Simulasi Telat 30 Hari ({previewSamplePenalty.percent}%):{' '}
                    <strong>{formatMoney(previewSamplePenalty.amount)}</strong>
                  </div>
                )}
                <div className={`pt-1 text-[10px] ${ui.mutedText}`}>
                  {tierTextsPreview.tierA3}
                </div>
              </div>
            </div>
          </div>

          {/* BAGIAN 4: JAMINAN (HANYA MUNCUL JIKA KONTRAK 3 DIPILIH) */}
          {selectedContract.requiresCollateral && (
            <div className={`space-y-3 pt-4 border-t ${ui.borderDivider}`}>
              <div className={`text-xs font-bold uppercase tracking-wider ${ui.sectionTitle}`}>
                4. Detail & Foto Barang Jaminan (Wajib untuk Kontrak 3)
              </div>

              <div>
                <label className={`block text-xs mb-1 ${ui.labelText}`}>
                  Rincian / Keterangan Barang Jaminan (Nilai Jaminan Wajib &gt; Pokok Pinjaman) *
                </label>
                <input
                  type="text"
                  required
                  value={form.collateralDesc}
                  onChange={(e) => setForm({ ...form, collateralDesc: e.target.value })}
                  placeholder="Contoh: HP Xiaomi Redmi Note 13 Pro+ 5G Fullset / BPKB Motor..."
                  className={`w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none ${ui.inputBg}`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className={`p-3.5 rounded-xl border border-dashed cursor-pointer flex flex-col gap-1 ${ui.dashedBoxAccent}`}>
                  <span className={`font-semibold ${ui.headingText}`}>Foto Barang Jaminan 1 (Tampak Depan/Utama) *</span>
                  <span className={`text-[11px] ${ui.sectionTitle}`}>
                    {form.photoCollateral1 ? '✓ Foto Jaminan 1 terlampir' : 'Klik untuk pilih / ambil foto'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoUpload('photoCollateral1', e)}
                    className="hidden"
                  />
                </label>

                <label className={`p-3.5 rounded-xl border border-dashed cursor-pointer flex flex-col gap-1 ${ui.dashedBoxAccent}`}>
                  <span className={`font-semibold ${ui.headingText}`}>Foto Barang Jaminan 2 (Nomor Seri/Detail) *</span>
                  <span className={`text-[11px] ${ui.sectionTitle}`}>
                    {form.photoCollateral2 ? '✓ Foto Jaminan 2 terlampir' : 'Klik untuk pilih / ambil foto'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoUpload('photoCollateral2', e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          )}

          {/* BAGIAN 5 (ATAU 4): 3 FOTO VERIFIKASI IDENTITAS WAJIB */}
          <div className={`space-y-3 pt-4 border-t ${ui.borderDivider}`}>
            <div className={`text-xs font-bold uppercase tracking-wider ${ui.sectionTitle}`}>
              {identitySectionNumber}. Lampiran Verifikasi Identitas Wajib (Otomatis &lt; 800 KB)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className={`p-3.5 rounded-xl border border-dashed cursor-pointer flex flex-col gap-1 ${ui.dashedBox}`}>
                <span className={`font-semibold ${ui.headingText}`}>1. Foto KTP / Identitas *</span>
                <span className={`text-[11px] ${ui.sectionTitle}`}>
                  {form.photoId ? '✓ Terlampir' : 'Pilih / ambil foto'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload('photoId', e)}
                  className="hidden"
                />
              </label>

              <label className={`p-3.5 rounded-xl border border-dashed cursor-pointer flex flex-col gap-1 ${ui.dashedBox}`}>
                <span className={`font-semibold ${ui.headingText}`}>2. Foto Wajah / Selfie *</span>
                <span className={`text-[11px] ${ui.sectionTitle}`}>
                  {form.photoSelfie ? '✓ Terlampir' : 'Pilih / ambil foto'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload('photoSelfie', e)}
                  className="hidden"
                />
              </label>

              <label className={`p-3.5 rounded-xl border border-dashed cursor-pointer flex flex-col gap-1 ${ui.dashedBox}`}>
                <span className={`font-semibold ${ui.headingText}`}>
                  3. Foto Selfie + KTP + Kertas (Cap Sidik Jari &amp; Nama Lengkap) *
                </span>
                <span className={`text-[10px] leading-snug ${ui.mutedText}`}>
                  Selfie memegang KTP beserta kertas berisi cap sidik jari &amp; nama lengkap.
                </span>
                <span className={`text-[11px] mt-auto pt-1 ${ui.sectionTitle}`}>
                  {form.photoSelfieId ? '✓ Terlampir' : 'Pilih / ambil foto'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload('photoSelfieId', e)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* BAGIAN 6 (ATAU 5): TANDA TANGAN & CAP SIDIK JARI DEBITUR */}
          <div className={`space-y-3 pt-4 border-t ${ui.borderDivider}`}>
            <div>
              <div className={`text-xs font-bold uppercase tracking-wider ${ui.sectionTitle}`}>
                {signatureSectionNumber}. Tanda Tangan &amp; Cap Sidik Jari Debitur (Wajib — Otomatis Terlampir di Kontrak)
              </div>
              <p className={`text-[11px] mt-1 ${ui.mutedText}`}>
                Kedua lampiran di bawah wajib diunggah dan akan otomatis disisipkan pada dokumen perjanjian pinjaman Anda:
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className={`p-3.5 rounded-xl border border-dashed cursor-pointer flex flex-col gap-1.5 ${ui.dashedBoxAccent}`}>
                <span className={`font-semibold ${ui.headingText}`}>
                  Debtor Fingerprint (Cap Sidik Jari Debitur) *
                </span>
                <span className={`text-[11px] leading-relaxed ${ui.mutedText}`}>
                  Buat <strong>cap sidik jari</strong> di atas kertas putih kosong, lalu foto dengan jelas dan unggah di sini.
                </span>
                <span className={`text-[11px] font-medium mt-auto pt-1 ${ui.sectionTitle}`}>
                  {form.debtorFingerprint
                    ? '✓ Foto Cap Sidik Jari terlampir'
                    : 'Pilih / ambil foto cap sidik jari'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload('debtorFingerprint', e)}
                  className="hidden"
                />
              </label>

              <label className={`p-3.5 rounded-xl border border-dashed cursor-pointer flex flex-col gap-1.5 ${ui.dashedBoxAccent}`}>
                <span className={`font-semibold ${ui.headingText}`}>
                  Debtor Signature (Tanda Tangan / Nama Lengkap Debitur) *
                </span>
                <span className={`text-[11px] leading-relaxed ${ui.mutedText}`}>
                  Tulis <strong>tanda tangan &amp; nama lengkap</strong> Anda di atas kertas putih kosong, lalu foto dengan jelas dan unggah di sini.
                </span>
                <span className={`text-[11px] font-medium mt-auto pt-1 ${ui.sectionTitle}`}>
                  {form.debtorSignature
                    ? '✓ Foto Tanda Tangan / Nama terlampir'
                    : 'Pilih / ambil foto tanda tangan'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePhotoUpload('debtorSignature', e)}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Catatan Opsional */}
          <div>
            <label className={`block text-xs mb-1 ${ui.labelText}`}>
              Catatan Tambahan / Bukti Pendukung Lainnya (Opsional)
            </label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Keterangan singkat kebutuhan pinjaman (opsional)..."
              className={`w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none ${ui.inputBg}`}
            />
          </div>

          <button
            type="submit"
            disabled={
              submitting ||
              !form.agreedIdentityTruth ||
              !form.agreedAllClauses ||
              isTenorInvalid
            }
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-sm transition-colors"
          >
            {submitting
              ? 'Mengirim Pengajuan...'
              : isTenorOverLimit
              ? 'Masukan Tenor realistis!'
              : !form.agreedIdentityTruth
              ? 'Centang Kebenaran Data Diri Terlebih Dahulu'
              : !form.agreedAllClauses
              ? 'Centang Persetujuan Pasal 1–5 Terlebih Dahulu'
              : 'Kirim Pengajuan Pinjaman'}
          </button>
        </form>
      </div>
    </div>
  );
}