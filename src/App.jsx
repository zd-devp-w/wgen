import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform } from 'framer-motion';
import {
  Home,
  ReceiptText,
  Settings as SettingsIcon,
  PieChart,
  BarChart3,
  Vault,
  CreditCard,
  ShieldCheck,
  Calculator,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Download,
  ChevronLeft,
  ChevronRight,
  Building2
} from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  initAndroidNotifications,
  checkForcedAppUpdate,
  CURRENT_APP_VERSION
} from './lib/androidNotifier';
import ApkPortalPage from './ApkPortalPage';

// Firebase Auth, Biometric & Dialog Helper
import { auth } from './lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { authenticateAndroidBiometric } from './lib/biometric';
import { registerDialogHandler } from './lib/dialog';

// Import Assets & Components
import logoWGen from './assets/logo-wgen.png';
import logoHeader from './assets/logo-header.png';
import logoW from './assets/logo-w.png';
import logoPlus from './assets/logo-plus.png';
import SplitBillFloatingBubble from './SplitBillFloatingBubble';
import TransactionForm from './TransactionForm';
import Settings, { getThemeStyles } from './Settings';
import LoanApplyPage from './LoanApplyPage';
import { WgenNumpadProvider } from './WgenNumpad';
import { syncWidgetSettings } from './lib/widgetThemeSync';
import ServerSwitchBanner from './ServerSwitchBanner';
import HeaderLogo from './HeaderLogo';
import { isAccountFeatureEnabled, getActiveAccounts, adjustAccountBalance } from './components/AccountInfo';
import { E2EEProvider, useE2EE } from './context/E2EEContext';
import { TRANSLATIONS as E2EE_TRANSLATIONS } from './E2EEModal';

// Dynamic Import (Lazy Loading)
const Dashboard = lazy(() => import('./Dashboard'));
const TransactionList = lazy(() => import('./TransactionList'));
const Budgeting = lazy(() => import('./Budgeting'));
const Savings = lazy(() => import('./Savings'));
const SavingsPinGate = lazy(() => import('./SavingsPinGate'));
const Report = lazy(() => import('./Report'));
const DebtManager = lazy(() => import('./DebtManager'));
const CurrencyCalculator = lazy(() => import('./CurrencyCalculator'));
const AccountInfo = lazy(() => import('./components/AccountInfo'));
const macSpring = { type: 'spring', stiffness: 450, damping: 25 };
const MAIN_TABS = ['home', 'transaksi', 'calculator', 'settings'];
const SUB_TABS = ['none', 'budgeting', 'report', 'savings', 'debtmanager'];

const pageVariants = {
  enter: (direction) => ({
    x: direction > 0 ? 60 : -60,
    opacity: 0,
    scale: 0.98
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    transition: { type: 'spring', stiffness: 350, damping: 25 }
  },
  exit: (direction) => ({
    x: direction < 0 ? 60 : -60,
    opacity: 0,
    scale: 0.98,
    transition: { duration: 0.15 }
  })
};

const TRANSLATIONS = {
  id: {
    home: 'Utama', transaksi: 'Transaksi', calculator: 'Kalkulator', settings: 'Pengaturan',
    subDebt: 'Hutang / Piutang', subBudget: 'Anggaran', subReport: 'Laporan', subSavings: 'Tabungan',
    pleaseLogin: 'Harap Login', accessLocked: 'Akses Terkunci',
    lockedDesc: 'Kamu harus login dan mengisi Username terlebih dahulu di menu Settings.',
    goToSettings: 'Atur Profil & Login',
    journalTag: 'Jurnal Keuangan Modern',
    bioLockedTitle: 'WGen Note Terkunci',
    bioLockedDesc: 'Verifikasi sidik jari kamu untuk membuka aplikasi',
    bioUnlockBtn: 'Scan Sidik Jari / Unlock',
    addTitle: 'Transaksi Baru',
    welcomeTitle: 'Selamat Datang!',
    welcomeDesc: 'Silakan login terlebih dahulu untuk mengakses jurnal keuangan kamu.',
    updateTitle: 'Pembaruan Wajib',
    updateDesc: 'Versi baru aplikasi sudah tersedia di GitHub. Silakan update melalui browser untuk melanjutkan.',
    updateBtn: 'Update via Browser',
    defaultReleaseNotes: 'Pembaruan sistem dan peningkatan performa aplikasi.'
  },
  jp: {
    home: 'ホーム', transaksi: '取引', calculator: '計算機', settings: '設定',
    subDebt: '借入・貸付', subBudget: '予算', subReport: 'レポート', subSavings: '貯金',
    pleaseLogin: 'ログインしてください', accessLocked: 'アクセスロック',
    lockedDesc: '設定メニューでログインし、ユーザー名を入力してください。',
    goToSettings: '設定へ移動',
    journalTag: 'モダン金融ジャーナル',
    bioLockedTitle: 'WGen Note ロック中',
    bioLockedDesc: 'アプリを開くには指紋認証を行ってください',
    bioUnlockBtn: '指紋認証を行う',
    addTitle: '新規取引',
    welcomeTitle: 'ようこそ！',
    welcomeDesc: '財務ジャーナルにアクセスするには、まずログインしてください。',
    updateTitle: '必須アップデート',
    updateDesc: '新しいバージョンが公開されました。ブラウザからアップデートしてください。',
    updateBtn: 'ブラウザで更新',
    defaultReleaseNotes: 'システムの更新とパフォーマンスの改善。'
  },
  en: {
    home: 'Home', transaksi: 'Transactions', calculator: 'Calculator', settings: 'Settings',
    subDebt: 'Debts', subBudget: 'Budget', subReport: 'Report', subSavings: 'Savings',
    pleaseLogin: 'Please Login', accessLocked: 'Access Locked',
    lockedDesc: 'You must log in and set your Username first in the Settings menu.',
    goToSettings: 'Go to Settings',
    journalTag: 'Modern Finance Journal',
    bioLockedTitle: 'WGen Note Locked',
    bioLockedDesc: 'Verify your fingerprint to unlock the app',
    bioUnlockBtn: 'Scan Fingerprint / Unlock',
    addTitle: 'New Transaction',
    welcomeTitle: 'Welcome!',
    welcomeDesc: 'Please log in first to access your financial journal.',
    updateTitle: 'Mandatory Update',
    updateDesc: 'A new version is available on GitHub. Please update via browser to continue.',
    updateBtn: 'Update via Browser',
    defaultReleaseNotes: 'System updates and performance improvements.'
  },
  ar: {
    home: 'الرئيسية', transaksi: 'المعاملات', calculator: 'الحاسبة', settings: 'الإعدادات',
    subDebt: 'الديون', subBudget: 'الميزانية', subReport: 'التقارير', subSavings: 'المدخرات',
    pleaseLogin: 'الرجاء تسجيل الدخول', accessLocked: 'Access Locked',
    lockedDesc: 'يجب عليك تسجيل الدخول وتعيين اسم المستخدم في إعدادات.',
    goToSettings: 'الذهاب إلى الإعدادات',
    journalTag: 'مجلة المالية الحديثة',
    bioLockedTitle: 'WGen Note مقفل',
    bioLockedDesc: 'تحقق من بصمة الإصبع لفتح التطبيق',
    bioUnlockBtn: 'مسح البصمة / فتح',
    addTitle: 'معاملة جديدة',
    welcomeTitle: 'أهلاً بك!',
    welcomeDesc: 'يرجى تسجيل الدخول أولاً للوصول إلى السجل المالي الخاص بك.',
    updateTitle: 'تحديث إجباري',
    updateDesc: 'يتوفر إصدار جديد من التطبيق. يرجى التحديث عبر المتصفح للمتابعة.',
    updateBtn: 'التحديث عبر المتصفح',
    defaultReleaseNotes: 'تحديثات النظام وتحسينات الأداء.'
  },
  cn: {
    home: '首页', transaksi: '交易', calculator: '计算器', settings: '设置',
    subDebt: '债务', subBudget: '预算', subReport: '报告', subSavings: '储蓄',
    pleaseLogin: '请登录', accessLocked: '访问被锁定',
    lockedDesc: '您必须先在“设置”菜单中登录并设置用户名。',
    goToSettings: '前往设置',
    journalTag: '现代财务日志',
    bioLockedTitle: 'WGen Note 已锁定',
    bioLockedDesc: '验证指纹解锁应用',
    bioUnlockBtn: '扫描指纹 / 解锁',
    addTitle: '新增交易',
    welcomeTitle: '欢迎！',
    welcomeDesc: '请先登录以访问您的财务日志。',
    updateTitle: '强制更新',
    updateDesc: 'GitHub 上已发布新版本，请通过浏览器更新后继续使用。',
    updateBtn: '通过浏览器更新',
    defaultReleaseNotes: '系统更新与性能优化。'
  }
};

function getDeviceSystemLanguage() {
  const sysLang = (navigator.language || navigator.userLanguage || 'id').toLowerCase();
  if (sysLang.startsWith('ja')) return 'jp';
  if (sysLang.startsWith('en')) return 'en';
  if (sysLang.startsWith('ar')) return 'ar';
  if (sysLang.startsWith('zh') || sysLang.startsWith('cn')) return 'cn';
  return 'id';
}

export function MacDockIcon({ mouseX, icon: Icon, label, isActive, onClick, currentTheme, isSubMenu = false }) {
  const ref = useRef(null);

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - bounds.x - bounds.width / 2;
  });

  const minSize = isSubMenu ? 40 : 42;
  const maxSize = isSubMenu ? 54 : 60;

  const widthSync = useTransform(distance, [-100, 0, 100], [minSize, maxSize, minSize]);
  const width = useSpring(widthSync, { mass: 0.1, stiffness: 400, damping: 18 });

  return (
    <motion.button
      ref={ref}
      style={{ width, height: width }}
      onClick={onClick}
      whileTap={{ scale: 0.85, rotate: -4 }}
      whileHover={{ y: -5 }}
      transition={macSpring}
      className={`group relative flex flex-col items-center justify-center rounded-2xl transition-colors cursor-pointer shrink-0 ${
        isActive
          ? `bg-gradient-to-r ${currentTheme.btn} text-white shadow-lg border border-white/30`
          : 'bg-black/5 dark:bg-white/10 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-black/10 dark:hover:bg-white/20'
      }`}
    >
      <span className="hidden sm:block absolute -top-10 opacity-0 group-hover:opacity-100 transition-all duration-200 bg-gray-900/90 dark:bg-gray-100/90 border border-white/20 dark:border-gray-800 text-white dark:text-gray-900 text-[9px] font-bold px-2.5 py-1 rounded-lg shadow-2xl pointer-events-none whitespace-nowrap z-50">
        {label}
      </span>

      <Icon className={`${isSubMenu ? 'w-4 h-4' : 'w-5 h-5'} shrink-0`} />

      {isActive && (
        <motion.span
          layoutId={isSubMenu ? 'activeSubDot' : 'activeMainDot'}
          className="absolute -bottom-1 w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
        />
      )}
    </motion.button>
  );
}

export function DockAddIcon({ mouseX, onClick, label }) {
  const ref = useRef(null);

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - bounds.x - bounds.width / 2;
  });

  const widthSync = useTransform(distance, [-100, 0, 100], [42, 60, 42]);
  const width = useSpring(widthSync, { mass: 0.1, stiffness: 400, damping: 18 });

  return (
    <motion.button
      ref={ref}
      style={{ width, height: width }}
      onClick={onClick}
      whileTap={{ scale: 0.85, rotate: 180 }}
      whileHover={{ y: -5 }}
      transition={macSpring}
      className="group relative flex items-center justify-center rounded-2xl cursor-pointer bg-transparent border-0 p-0 shrink-0"
    >
      <span className="hidden sm:block absolute -top-10 opacity-0 group-hover:opacity-100 transition-all duration-200 bg-gray-900/90 dark:bg-gray-100/90 border border-white/20 dark:border-gray-800 text-white dark:text-gray-900 text-[9px] font-bold px-2.5 py-1 rounded-lg shadow-2xl pointer-events-none whitespace-nowrap z-50">
        {label}
      </span>

      <motion.img
        src={logoPlus}
        alt="Tambah Transaksi"
        initial={{ scale: 1.65 }}
        animate={{ y: [0, -2, 0], scale: 1.65 }}
        transition={{ repeat: Infinity, duration: 0.8, ease: 'easeInOut' }}
        className="w-full h-full object-contain relative z-10 drop-shadow-sm group-hover:rotate-90 transition-transform duration-300"
      />
    </motion.button>
  );
}
function E2EEStatusBadge() {
  const e2ee = useE2EE();
  const isE2EEActive = Boolean(e2ee?.isE2EEActive);
  const lang = (typeof window !== 'undefined' && localStorage.getItem('wgen_lang')) || 'id';
  const e2eeT = E2EE_TRANSLATIONS[lang] || E2EE_TRANSLATIONS.id;

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold transition-colors ${
        isE2EEActive
          ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
          : 'bg-gray-500/10 border-gray-500/20 text-gray-500 dark:text-gray-400'
      }`}
    >
      <ShieldCheck className="w-3.5 h-3.5" />
      <span>{e2eeT.e2eeBadge}</span>
    </div>
  );
}
export default function App() {
  const hostname = window.location.hostname.toLowerCase();
  const pathname = window.location.pathname.toLowerCase();
  const searchParams = new URLSearchParams(window.location.search);

  // Deteksi mode Sub-App Kalkulator dari Android Widget (?mode=widget_calc)
  const isWidgetCalcMode = searchParams.get('mode') === 'widget_calc';

  // Baca parameter sinkronisasi dari URL (dikirim oleh CalculatorSubActivity.java)
  const urlDark = searchParams.get('dark');
  const urlTheme = searchParams.get('theme');
  const urlLang = searchParams.get('lang');

  // Deteksi mode local development (npm run dev)
  const isLocalDev =
    import.meta.env.DEV ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1';

  // Deteksi domain publik form-personloan (terisolasi penuh dari aplikasi utama WGen Note)
  const isFormOnlySite =
    import.meta.env.VITE_PUBLIC_PORTAL_ONLY === 'true' ||
    hostname === 'form-personloan.vercel.app' ||
    hostname.startsWith('form-personloan-') ||
    hostname.includes('form-personloan');

  const isPublicApplyRoute =
    isFormOnlySite ||
    pathname.startsWith('/apply') ||
    Boolean(searchParams.get('token')) ||
    Boolean(searchParams.get('ticket'));

  const isIsolatedMode = isPublicApplyRoute || isWidgetCalcMode;

  const mainMouseX = useMotionValue(Infinity);
  const subMouseX = useMotionValue(Infinity);

  const [activeTab, setActiveTab] = useState('home');
  const [transactionSubTab, setTransactionSubTab] = useState('none');
  const [slideDirection, setSlideDirection] = useState(0);
  const [showQuickAddModal, setShowQuickAddModal] = useState(false);

  // --- CUSTOM GLOBAL POPUP (ALERT & CONFIRM) ---
  const [customDialog, setCustomDialog] = useState(null);

  // --- STATE WAJIB UPDATE DARI GITHUB RELEASES ---
  const [forcedUpdateInfo, setForcedUpdateInfo] = useState(null);
  const openExternalChrome = () => {
    const targetUrl = 'https://wgen-psi.vercel.app/';

    if (window.AndroidNative && typeof window.AndroidNative.openUrl === 'function') {
      window.AndroidNative.openUrl(targetUrl);
    } else {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
  };

  useEffect(() => {
    const originalAlert = window.alert;

    window.alert = (message) => {
      setCustomDialog({
        type: 'alert',
        message: String(message),
        resolve: () => {}
      });
    };

    registerDialogHandler(({ type, message }) => {
      return new Promise((resolve) => {
        setCustomDialog({ type, message, resolve });
      });
    });

    return () => {
      window.alert = originalAlert;
    };
  }, []);

  // --- ANDROID LOCAL NOTIFICATIONS & GITHUB FORCED UPDATE CHECKER ---
  useEffect(() => {
    if (isIsolatedMode || !Capacitor.isNativePlatform()) return;

    initAndroidNotifications();

    checkForcedAppUpdate().then((updateData) => {
      if (updateData) {
        setForcedUpdateInfo(updateData);
        openExternalChrome();
      }
    });

    let notifListener;
    LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
      const targetRoute = action?.notification?.extra?.route;
      if (targetRoute === 'debtmanager') {
        setActiveTab('transaksi');
        setTransactionSubTab('debtmanager');
      }
    }).then((handle) => {
      notifListener = handle;
    });

    return () => {
      if (notifListener && typeof notifListener.remove === 'function') {
        notifListener.remove();
      }
    };
  }, [isIsolatedMode]);

  const handleDialogClose = (result) => {
    if (customDialog?.resolve) {
      customDialog.resolve(result);
    }
    setCustomDialog(null);
  };

  // Ref khusus alat bantu geser pada bilah Dock & Sub-Menu
  const dockTouchStartX = useRef(0);
  const dockTouchStartY = useRef(0);
  const subTouchStartX = useRef(0);
  const subTouchStartY = useRef(0);

  // --- STATE BIOMETRIK LOCKSCREEN ---
  const [isBiometricLocked, setIsBiometricLocked] = useState(() => {
    if (isIsolatedMode) return false;
    return localStorage.getItem('wgen_use_biometric') === 'true';
  });

  const isPromptingBio = useRef(false);
  const backgroundTime = useRef(0);
  const hasAutoOpened = useRef(false);

  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (urlDark !== null) return urlDark === 'true';
    const savedMode = localStorage.getItem('wgen_dark_mode');
    return savedMode !== null ? JSON.parse(savedMode) : true;
  });

  const [isInitializing, setIsInitializing] = useState(!isIsolatedMode);
  const [isResetMode, setIsResetMode] = useState(false);

  const [userName, setUserName] = useState(() => localStorage.getItem('wgen_username') || '');
  const [devBrandName, setDevBrandName] = useState(() => {
    const saved = localStorage.getItem('wgen_dev_brand');
    if (!saved || saved === 'Z.D Dev') {
      localStorage.setItem('wgen_dev_brand', 'Z.D Dev');
      return 'Z.D Dev';
    }
    return saved;
  });
  const [mainCurrency, setMainCurrency] = useState(() => localStorage.getItem('wgen_main_currency') || 'JPY');
  const [twoToneTheme, setTwoToneTheme] = useState(() => urlTheme || localStorage.getItem('wgen_theme') || 'emerald');
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [showAccountInfo, setShowAccountInfo] = useState(() => {
    return localStorage.getItem('wgen_show_account_info') === 'true';
  });

  useEffect(() => {
    const onAccToggle = () => {
      setShowAccountInfo(localStorage.getItem('wgen_show_account_info') === 'true');
    };
    window.addEventListener('account-info-setting-changed', onAccToggle);
    return () => window.removeEventListener('account-info-setting-changed', onAccToggle);
  }, []);
  const [showDebtManager, setShowDebtManager] = useState(() => {
    return localStorage.getItem('wgen_show_debt_manager') === 'true';
  });

  const [language, setLanguage] = useState(() => {
    return urlLang || localStorage.getItem('wgen_lang') || getDeviceSystemLanguage();
  });

  const [session, setSession] = useState(null);

  const currentTheme = getThemeStyles(twoToneTheme);
  const currentUserName = userName || localStorage.getItem('wgen_username') || '';
  const isLocked = (!session || (session && !currentUserName.trim())) && !isResetMode;
  const t = TRANSLATIONS[language] || TRANSLATIONS.id;
  const systemT = TRANSLATIONS[getDeviceSystemLanguage()] || TRANSLATIONS.id;

  const handleUnlockBiometric = async () => {
    if (isPromptingBio.current) return;
    isPromptingBio.current = true;
    try {
      const success = await authenticateAndroidBiometric();
      if (success) setIsBiometricLocked(false);
    } catch (error) {
      console.error('Biometric error:', error);
    } finally {
      isPromptingBio.current = false;
    }
  };

  // Biometric Startup & Background Resume Listener
  useEffect(() => {
    if (isIsolatedMode) return;

    let isMounted = true;
    let appStateListener;
    let resumeTimer;

    const triggerBioWhenReady = (delay = 600) => {
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        if (!isMounted) return;
        if (document.visibilityState === 'visible' && document.hasFocus()) {
          handleUnlockBiometric();
        } else {
          const onWindowFocus = () => {
            window.removeEventListener('focus', onWindowFocus);
            setTimeout(() => {
              if (isMounted) handleUnlockBiometric();
            }, 350);
          };
          window.addEventListener('focus', onWindowFocus);
        }
      }, delay);
    };

    const isBioActive = localStorage.getItem('wgen_use_biometric') === 'true';
    if (isBioActive) {
      setIsBiometricLocked(true);
      triggerBioWhenReady(600);
    }

    const setupAppStateListener = async () => {
      appStateListener = await CapApp.addListener('appStateChange', (state) => {
        if (!state.isActive) {
          backgroundTime.current = Date.now();
          isPromptingBio.current = false;
        } else {
          const isBioEnabled = localStorage.getItem('wgen_use_biometric') === 'true';
          const timeDiff = Date.now() - backgroundTime.current;
          if (isBioEnabled && backgroundTime.current > 0 && timeDiff > 2000) {
            backgroundTime.current = 0;
            setIsBiometricLocked(true);
            triggerBioWhenReady(650);
          }

          checkForcedAppUpdate().then((updateData) => {
            if (isMounted && updateData) {
              setForcedUpdateInfo(updateData);
              openExternalChrome();
            }
          });
        }
      });
    };

    setupAppStateListener();

    return () => {
      isMounted = false;
      clearTimeout(resumeTimer);
      if (appStateListener && typeof appStateListener.remove === 'function') {
        appStateListener.remove();
      }
    };
  }, [isIsolatedMode]);

  // Firebase Auth & Splash Timer
  useEffect(() => {
    if (isIsolatedMode) return;

    let isMounted = true;
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (!isMounted) return;
      setSession(currentUser);
      let savedUser = localStorage.getItem('wgen_username');

      if (currentUser && !savedUser && currentUser.displayName) {
        savedUser = currentUser.displayName;
        localStorage.setItem('wgen_username', savedUser);
        setUserName(savedUser);
      }
    });

    const timer = setTimeout(() => {
      if (isMounted) setIsInitializing(false);
    }, 800);

    return () => {
      isMounted = false;
      clearTimeout(timer);
      unsubscribeAuth();
    };
  }, [isIsolatedMode]);

  // --- RETENTION GUARD (AUTO-CLEANUP 1 TAHUN < 100 TX & 5 TAHUN KE BELAKANG) ---
  const hasCheckedRetention = useRef(false);

  useEffect(() => {
    if (isIsolatedMode || isInitializing || !session?.uid || hasCheckedRetention.current) return;
    hasCheckedRetention.current = true;

    const checkDataRetention = async () => {
      try {
        const { runRetentionGuard } = await import('./lib/retentionGuard');
        const {
          getAllAvailableServerSlots,
          countTransactionsLastYearBySlot,
          getOldestTransactionDateBySlot,
          deleteTransactionsBeforeBySlot,
          deleteAllUserDataBySlot,
        } = await import('./lib/turso');

        const slots = getAllAvailableServerSlots();
        console.log(
          `[Retention Guard] 🟢 AKTIF OTOMATIS | Mengecek ${slots.length} slot server (${slots.join(', ')})...`
        );

        const result = await runRetentionGuard({
          user: session,
          serverSlots: slots,
          countTxLastYear: countTransactionsLastYearBySlot,
          getOldestTxDate: getOldestTransactionDateBySlot,
          deleteOldTxBefore: deleteTransactionsBeforeBySlot,
          deleteAllUserData: deleteAllUserDataBySlot,
        });

        console.log(`[Retention Guard] ✅ Selesai | Action: "${result.action}"`, result.status || '');

        if (result.action === 'account_purged') {
          console.warn('[Retention Guard] 🗑️ Akun & semua data dihapus (1 tahun penuh < 100 transaksi)');
          alert(t.retentionPurgedMsg || 'Akun dan data telah dihapus otomatis karena kurang dari 100 transaksi dalam 1 tahun penuh.');
          setSession(null);
          setUserName('');
          setActiveTab('settings');
        } else if (result.action === 'old_data_pruned' && result.deletedCount > 0) {
          console.log(`[Retention Guard] 🧹 ${result.deletedCount} transaksi > 5 tahun dihapus otomatis.`);
          alert((t.retentionPrunedMsg || '{count} transaksi berusia lebih dari 5 tahun telah dihapus otomatis.').replace('{count}', String(result.deletedCount)));
          setRefreshTrigger((prev) => prev + 1);
        } else if (result.action === 'warning_near_purge') {
          console.warn(`[Retention Guard] ⚠️ Peringatan: ${result.status.daysLeftToPurge} hari lagi, butuh ${result.status.txNeeded} transaksi.`);
          alert(
            (t.retentionWarnDesc || 'Akun kamu akan terhapus dalam {days} hari jika belum mencapai 100 transaksi dalam 1 tahun. Butuh {needed} transaksi lagi.')
              .replace('{days}', String(result.status.daysLeftToPurge))
              .replace('{needed}', String(result.status.txNeeded))
          );
        }
      } catch (err) {
        console.warn('[Retention Guard] ⏸️ Dilewati (offline / error):', err);
      }
    };

    checkDataRetention();
  }, [isIsolatedMode, isInitializing, session]);
  // Auto-open Quick Add Modal setelah login siap
  useEffect(() => {
    if (!isIsolatedMode && !isInitializing && session && currentUserName.trim() && !hasAutoOpened.current) {
      setShowQuickAddModal(true);
      hasAutoOpened.current = true;
    }
  }, [isIsolatedMode, isInitializing, session, currentUserName]);

  // Redirect ke Settings jika akun belum login / username kosong
  useEffect(() => {
    if (!isIsolatedMode && !isInitializing && isLocked && activeTab !== 'settings') {
      const autoRedirect = setTimeout(() => {
        setActiveTab('settings');
      }, 350);
      return () => clearTimeout(autoRedirect);
    }
  }, [isIsolatedMode, isInitializing, isLocked, activeTab]);

  // 0. Sinkronisasi otomatis ikut tema HP/sistem saat mode 'auto'
  useEffect(() => {
    if (isWidgetCalcMode) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const syncTheme = () => {
      const mode = localStorage.getItem('wgen_theme_mode') || 'auto';
      if (mode === 'auto') setIsDarkMode(mq.matches);
    };
    syncTheme();
    mq.addEventListener('change', syncTheme);
    return () => mq.removeEventListener('change', syncTheme);
  }, [isWidgetCalcMode]);

  // 1. Sinkronisasi Dark Mode & Tema ke <html> (UNTUK MAIN APP)
  useEffect(() => {
    const root = document.documentElement;    
    root.className = '';
    if (isDarkMode) root.classList.add('dark');
    root.classList.add(`theme-${twoToneTheme}`);

    // Sinkronkan warna ikon jam/sinyal/baterai di Status Bar Android
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({ style: isDarkMode ? Style.Dark : Style.Light }).catch(() => {});
    }

    // Jika sedang buka Sub-App Widget, jangan timpa storage!
    if (isWidgetCalcMode) return;

    localStorage.setItem('wgen_dark_mode', JSON.stringify(isDarkMode));
    syncWidgetSettings({
      darkMode: isDarkMode,
      theme: twoToneTheme,
      mainCurrency,
      language
    });
  }, [isDarkMode, twoToneTheme, mainCurrency, language, isWidgetCalcMode]);
  
  // 2. Baca Tema & Dark Mode dari Main App saat Sub-App Widget dibuka
  useEffect(() => {
    if (!isWidgetCalcMode) return;

    const reloadThemeFromStorage = async () => {
      try {
        const { Preferences } = await import('@capacitor/preferences');
        const { value: darkPref } = await Preferences.get({ key: 'wgen_widget_dark_mode' });
        const { value: themePref } = await Preferences.get({ key: 'wgen_widget_theme' });
        const { value: langPref } = await Preferences.get({ key: 'wgen_widget_lang' });

        if (darkPref !== null) setIsDarkMode(darkPref === 'true');
        if (themePref) setTwoToneTheme(themePref);
        if (langPref) setLanguage(langPref);
      } catch (err) {
        console.error('Gagal load theme widget:', err);
      }
    };

    reloadThemeFromStorage();
    window.addEventListener('focus', reloadThemeFromStorage);
    document.addEventListener('visibilitychange', reloadThemeFromStorage);
    return () => {
      window.removeEventListener('focus', reloadThemeFromStorage);
      document.removeEventListener('visibilitychange', reloadThemeFromStorage);
    };
  }, [isWidgetCalcMode]);

 // =========================================================================
  // MODE SUB-APP KALKULATOR DARI WIDGET (?mode=widget_calc)
  // =========================================================================
  if (isWidgetCalcMode) {
    return (
      <WgenNumpadProvider twoToneTheme={twoToneTheme} isDarkMode={isDarkMode}>
        <div className="min-h-screen flex flex-col font-sans bg-gray-100 dark:bg-gray-950 text-gray-900 dark:text-gray-100 pb-6 relative transition-colors duration-300 overflow-x-hidden select-none">
          {/* Header disamakan persis dengan Aplikasi Utama */}
          <div className="px-3 sm:px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] sm:pt-4 max-w-7xl mx-auto w-full flex justify-between items-center z-10">
            <div className="flex items-center gap-2.5">
              <HeaderLogo
                key={`sub-logo-${twoToneTheme}-${isDarkMode}`}
                twoToneTheme={twoToneTheme}
                isDarkMode={isDarkMode}
                className="w-12 h-12 sm:w-14 sm:h-14 object-cover rounded-lg shadow-md"
              />
            </div>
            <span className={`text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded-full bg-gradient-to-r ${currentTheme.btn} text-white shadow-sm`}>
              WGEN Sub-App
            </span>
          </div>

          {/* Main Content disamakan persis dengan Aplikasi Utama */}
          <main className="flex-1 px-3 sm:px-4 py-2 sm:py-4 max-w-7xl mx-auto w-full mt-1 flex flex-col gap-4 sm:gap-6 relative">
            <Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center p-12">
                  <div className={`animate-spin rounded-full h-8 w-8 border-b-2 ${currentTheme.icon}`} />
                </div>
              }
            >
              <CurrencyCalculator
                twoToneTheme={twoToneTheme}
                language={language}
                isDarkMode={isDarkMode}
              />
            </Suspense>
          </main>
        </div>
      </WgenNumpadProvider>
    );
  }
  // Render halaman formulir pengajuan pinjaman publik (tanpa login)
  if (isPublicApplyRoute) {
    return <LoanApplyPage />;
  }

  // Jika dibuka lewat browser publik (bukan localhost dev & bukan Android native), tampilkan portal download APK
  if (!Capacitor.isNativePlatform() && !isLocalDev) {
    return <ApkPortalPage />;
  }

  const handleLanguageChange = (newLang) => {
    setLanguage(newLang);
    localStorage.setItem('wgen_lang', newLang);
  };

  const handleTabChange = (tab, subTab = 'none') => {
    const isProfileIncomplete = session && !currentUserName.trim();
    if ((!session || isProfileIncomplete) && tab !== 'settings' && !isResetMode) {
      setActiveTab('settings');
      return;
    }

    const oldIndex = MAIN_TABS.indexOf(activeTab);
    const newIndex = MAIN_TABS.indexOf(tab);
    setSlideDirection(newIndex > oldIndex ? 1 : -1);

    setActiveTab(tab);
    setTransactionSubTab(subTab);
  };

  const handleStepMainTab = (step) => {
    const currentIndex = MAIN_TABS.indexOf(activeTab);
    const nextIndex = currentIndex + step;
    if (nextIndex >= 0 && nextIndex < MAIN_TABS.length) {
      handleTabChange(MAIN_TABS[nextIndex]);
    }
  };

  const handleOpenQuickAdd = () => {
    if (isLocked) {
      setActiveTab('settings');
    } else {
      setShowQuickAddModal(true);
    }
  };

  // Geser HANYA aktif jika disentuh langsung pada alat bantu bilah Dock bawah
  const handleDockTouchStart = (e) => {
    dockTouchStartX.current = e.touches[0].clientX;
    dockTouchStartY.current = e.touches[0].clientY;
  };

  const handleDockTouchEnd = (e) => {
    const diffX = dockTouchStartX.current - e.changedTouches[0].clientX;
    const diffY = dockTouchStartY.current - e.changedTouches[0].clientY;

    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 36) {
      if (diffX > 0) {
        handleStepMainTab(1);
      } else {
        handleStepMainTab(-1);
      }
    }
  };

  // Geser khusus pada Sub-Menu Transaksi
  const handleSubTouchStart = (e) => {
    subTouchStartX.current = e.touches[0].clientX;
    subTouchStartY.current = e.touches[0].clientY;
  };

  const handleSubTouchEnd = (e) => {
    const diffX = subTouchStartX.current - e.changedTouches[0].clientX;
    const diffY = subTouchStartY.current - e.changedTouches[0].clientY;

    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 45) {
      const currentIndex = SUB_TABS.indexOf(transactionSubTab);
      if (diffX > 0 && currentIndex < SUB_TABS.length - 1) {
        setTransactionSubTab(SUB_TABS[currentIndex + 1]);
      } else if (diffX < 0 && currentIndex > 0) {
        setTransactionSubTab(SUB_TABS[currentIndex - 1]);
      }
    }
  };

  if (isInitializing) {
    return (
      <div className="fixed inset-0 bg-gray-950 flex flex-col items-center justify-center z-[999]">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: [0.95, 1.05, 1], opacity: 1 }}
          transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
          className="flex flex-col items-center"
        >
          <img src={logoWGen} alt="WGen Note Logo" className="w-40 h-40 sm:w-48 sm:h-48 object-contain rounded-3xl shadow-2xl" />
        </motion.div>
      </div>
    );
  }

  if (isBiometricLocked) {
    return (
      <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center p-6 text-center gap-6 z-[999]">
        <motion.div
          whileHover={{ y: -6, scale: 1.08 }}
          transition={macSpring}
          className={`p-6 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 ${currentTheme.icon} shadow-2xl backdrop-blur-xl cursor-pointer`}
          onClick={handleUnlockBiometric}
        >
          <ShieldCheck className="w-16 h-16" />
        </motion.div>
        <div>
          <h2 className="text-xl font-black tracking-wide">{t.bioLockedTitle}</h2>
          <p className="text-xs text-gray-400 mt-1 max-w-xs">{t.bioLockedDesc}</p>
        </div>
        <motion.button
          whileHover={{ y: -4, scale: 1.05, boxShadow: '0px 15px 30px rgba(16, 185, 129, 0.3)' }}
          whileTap={{ scale: 0.95 }}
          transition={macSpring}
          onClick={handleUnlockBiometric}
          className={`px-6 py-3.5 bg-gradient-to-r ${currentTheme.btn} text-white font-extrabold rounded-2xl text-xs shadow-lg cursor-pointer`}
        >
          {t.bioUnlockBtn}
        </motion.button>
      </div>
    );
  }

 const currentMainIndex = MAIN_TABS.indexOf(activeTab);

  return (
    <E2EEProvider user={session}>
      <WgenNumpadProvider twoToneTheme={twoToneTheme} isDarkMode={isDarkMode}>
        <div className="min-h-screen flex flex-col font-sans bg-gray-100 dark:bg-gray-950 text-gray-900 dark:text-gray-100 pb-28 sm:pb-24 relative transition-colors duration-300 overflow-x-hidden select-none">
          
          <ServerSwitchBanner currentTheme={currentTheme} language={language} />
          <SplitBillFloatingBubble mainCurrency={mainCurrency} language={language} twoToneTheme={twoToneTheme} />       {/* GLOBAL MANDATORY UPDATE MODAL */}
        <AnimatePresence>
          {forcedUpdateInfo && (
            <div className="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-md flex items-center justify-center p-5">
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 15 }}
                transition={macSpring}
                className="w-full max-w-xs bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl p-6 shadow-2xl text-center flex flex-col items-center gap-4"
              >
                <div className={`p-3.5 rounded-2xl bg-emerald-500/10 ${currentTheme.icon}`}>
                  <Download className="w-8 h-8" />
                </div>

                <div className="space-y-1.5 w-full">
                  <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    v{CURRENT_APP_VERSION} → v{forcedUpdateInfo.latestVersion}
                  </span>
                  <h3 className="text-sm font-black tracking-wide text-gray-900 dark:text-white pt-1">
                    {systemT.updateTitle}
                  </h3>
                  <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed break-words">
                    {systemT.updateDesc}
                  </p>
                  <div className="mt-2 p-2.5 rounded-2xl bg-gray-100 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700/60 text-[11px] text-gray-700 dark:text-gray-300 text-left max-h-24 overflow-y-auto">
                    {!forcedUpdateInfo.releaseNotes ||
                    forcedUpdateInfo.releaseNotes.includes('Pembaruan sistem dan perbaikan bug')
                      ? systemT.defaultReleaseNotes
                      : forcedUpdateInfo.releaseNotes}
                  </div>
                </div>

                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={openExternalChrome}
                  className={`w-full py-3 rounded-2xl bg-gradient-to-r ${currentTheme.btn} text-white font-bold text-xs shadow-lg cursor-pointer mt-1`}
                >
                  {systemT.updateBtn}
                </motion.button>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* GLOBAL CUSTOM MODAL (ALERT & CONFIRM) */}
        <AnimatePresence>
          {customDialog && (
            <div className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-5">
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 15 }}
                transition={macSpring}
                className="w-full max-w-xs bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl p-6 shadow-2xl text-center flex flex-col items-center gap-4"
              >
                <div
                  className={`p-3.5 rounded-2xl ${
                    customDialog.type === 'confirm' ||
                    customDialog.message.toLowerCase().includes('failed') ||
                    customDialog.message.toLowerCase().includes('gagal') ||
                    customDialog.message.toLowerCase().includes('error') ||
                    customDialog.message.toLowerCase().includes('delete') ||
                    customDialog.message.toLowerCase().includes('hapus')
                      ? 'bg-rose-500/10 text-rose-500'
                      : `bg-emerald-500/10 ${currentTheme.icon}`
                  }`}
                >
                  {customDialog.type === 'confirm' ||
                  customDialog.message.toLowerCase().includes('failed') ||
                  customDialog.message.toLowerCase().includes('gagal') ||
                  customDialog.message.toLowerCase().includes('error') ||
                  customDialog.message.toLowerCase().includes('delete') ||
                  customDialog.message.toLowerCase().includes('hapus') ? (
                    <AlertCircle className="w-8 h-8" />
                  ) : (
                    <CheckCircle2 className="w-8 h-8" />
                  )}
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-sm font-black tracking-wide text-gray-900 dark:text-white">
                    WGen Note
                  </h3>
                  <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed break-words">
                    {customDialog.message}
                  </p>
                </div>

                {customDialog.type === 'confirm' ? (
                  <div className="flex gap-2.5 w-full mt-1">
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleDialogClose(false)}
                      className="flex-1 py-3 rounded-2xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-bold text-xs cursor-pointer"
                    >
                      Batal
                    </motion.button>
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleDialogClose(true)}
                      className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-rose-500 to-red-600 text-white font-bold text-xs shadow-lg cursor-pointer"
                    >
                      Oke
                    </motion.button>
                  </div>
                ) : (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleDialogClose(true)}
                    className={`w-full py-3 rounded-2xl bg-gradient-to-r ${currentTheme.btn} text-white font-bold text-xs shadow-lg cursor-pointer mt-1`}
                  >
                    Oke
                  </motion.button>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {!isLocked && showQuickAddModal && (
          <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex flex-col justify-end touch-none overscroll-none">
            <div className="w-full max-w-md mx-auto bg-white dark:bg-gray-900 rounded-t-l flex flex-col overflow-hidden shadow-2xl h-[calc(100vh)] mt-auto touch-auto">
              <div className="sticky top-0 bg-white dark:bg-gray-900 p-3 px-4 flex justify-between items-center z-10 shrink-0" />
              <div className="p-4 overflow-y-auto flex-1 custom-scrollbar overscroll-contain">
                <TransactionForm
                  onSuccess={() => {
                    setShowQuickAddModal(false);
                    setRefreshTrigger((prev) => prev + 1);
                    window.dispatchEvent(new Event('transaction-added'));
                  }}
                  mainCurrency={mainCurrency}
                  language={language}
                  twoToneTheme={twoToneTheme}
                />
              </div>
            </div>
          </div>
        )}

        {/* Header */}
        <div className="px-3 sm:px-4 pt-[calc(env(safe-area-inset-top)+1.5rem)] sm:pt-4 max-w-7xl mx-auto w-full flex justify-between items-center z-10">          <motion.div
            whileHover={{ y: -3, scale: 1.05 }}
            transition={macSpring}
            onClick={() => handleTabChange('home')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
          <HeaderLogo
            key={`main-logo-${twoToneTheme}-${isDarkMode}`}
            twoToneTheme={twoToneTheme}
            isDarkMode={isDarkMode}
            className="w-12 h-12 sm:w-14 sm:h-14 object-cover rounded-lg shadow-md"
          />        
            </motion.div>
          {isLocked && (
            <span className="text-xs bg-amber-500/10 text-amber-500 font-medium px-3 py-1 rounded-full border border-amber-500/20">
              {!session ? t.pleaseLogin : 'Atur Username'}
            </span>
          )}
        </div>

         {/* Main Content */}
        <main className="flex-1 px-3 sm:px-4 py-2 sm:py-4 max-w-7xl mx-auto w-full mt-1 flex flex-col gap-4 sm:gap-6 relative">
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center p-12">
                <div className={`animate-spin rounded-full h-8 w-8 border-b-2 ${currentTheme.icon}`} />
              </div>
            }
          >
            {isLocked && activeTab !== 'settings' ? (
              <AnimatePresence>
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="flex-1 flex flex-col items-center justify-center text-center p-6 sm:p-8 bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl rounded-3xl border border-gray-200 dark:border-gray-800 shadow-xl my-auto gap-4"
                >
                  <motion.div
                    animate={{ y: [0, -6, 0] }}
                    transition={{ repeat: Infinity, duration: 2.5, ease: 'easeInOut' }}
                    className="relative flex items-center justify-center"
                  >
                    <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-xl scale-125" />
                    <img src={logoW} alt="Welcome Logo W" className="w-24 h-24 sm:w-28 sm:h-28 object-contain relative z-10 drop-shadow-lg" />
                  </motion.div>

                  <div className="max-w-xs">
                    <h2 className={`text-2xl font-black bg-gradient-to-r ${currentTheme.gradText} bg-clip-text text-transparent`}>
                      {t.welcomeTitle}
                    </h2>
                    <p className="text-gray-500 dark:text-gray-400 mt-2 text-xs leading-relaxed font-medium">
                      {t.welcomeDesc}
                    </p>
                  </div>

                  <motion.button
                    whileHover={{ y: -4, scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    transition={macSpring}
                    onClick={() => setActiveTab('settings')}
                    className={`mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r ${currentTheme.btn} text-white font-bold text-xs shadow-lg flex items-center gap-2 cursor-pointer`}
                  >
                    <span>{t.goToSettings}</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </motion.div>
              </AnimatePresence>
            ) : (
              <AnimatePresence mode="wait" custom={slideDirection}>
                <motion.div
                  key={activeTab}
                  custom={slideDirection}
                  variants={pageVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  className="w-full flex-1 flex flex-col"
                >
                  {activeTab === 'home' && (
                    <Dashboard
                      key={refreshTrigger}
                      onNavigateTab={(targetTab) => {
                        if (['budgeting', 'report', 'savings', 'debtmanager'].includes(targetTab)) {
                          handleTabChange('transaksi', targetTab);
                        } else {
                          handleTabChange(targetTab);
                        }
                      }}
                      userName={currentUserName}
                      mainCurrency={mainCurrency}
                      language={language}
                      twoToneTheme={twoToneTheme}
                    />
                  )}

                  {activeTab === 'transaksi' && (
                    <div className="flex flex-col gap-3 sm:gap-4 max-w-xl md:max-w-2xl mx-auto w-full">
                      {/* Sub-Menu Dock */}
                      <div
                        onMouseMove={(e) => subMouseX.set(e.pageX)}
                        onMouseLeave={() => subMouseX.set(Infinity)}
                        onTouchStart={handleSubTouchStart}
                        onTouchEnd={handleSubTouchEnd}
                        className="flex items-center justify-center gap-2 sm:gap-3 p-1.5 sm:p-2 bg-white/75 dark:bg-gray-900/75 backdrop-blur-2xl border border-gray-200/80 dark:border-gray-800/80 rounded-3xl shadow-lg dark:shadow-[0_20px_40px_rgba(0,0,0,0.5)] w-fit max-w-full mx-auto transition-colors duration-300"
                      >
                       {[
                            { key: 'budgeting', label: t.subBudget, Icon: PieChart },
                            { key: 'report', label: t.subReport, Icon: BarChart3 },
                            ...(showAccountInfo ? [{ key: 'accounts', label: 'Info Akun', Icon: Building2 }] : []),
                            { key: 'savings', label: t.subSavings, Icon: Vault },
                            { key: 'debtmanager', label: t.subDebt, Icon: CreditCard }
                          ].map(({ key, label, Icon }) => (
                          <MacDockIcon
                            key={key}
                            mouseX={subMouseX}
                            icon={Icon}
                            label={label}
                            isActive={transactionSubTab === key}
                            onClick={() => setTransactionSubTab(transactionSubTab === key ? 'none' : key)}
                            currentTheme={currentTheme}
                            isSubMenu={true}
                          />
                        ))}
                      </div>

                      {/* Area Konten Sub-Menu */}
                      <div
                        onTouchStart={handleSubTouchStart}
                        onTouchEnd={handleSubTouchEnd}
                        className="w-full flex flex-col"
                      >
                        <AnimatePresence mode="wait">
                          <motion.div
                            key={transactionSubTab}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.2 }}
                          >
                            {transactionSubTab === 'none' && (
                              <TransactionList
                                key={refreshTrigger}
                                allowEdit={true}
                                mainCurrency={mainCurrency}
                                language={language}
                                twoToneTheme={twoToneTheme}
                              />
                            )}

                            {transactionSubTab === 'budgeting' && (
                              <Budgeting
                                mainCurrency={mainCurrency}
                                language={language}
                                twoToneTheme={twoToneTheme}
                              />
                            )}

                            {transactionSubTab === 'report' && (
                              <Report
                                mainCurrency={mainCurrency}
                                language={language}
                                twoToneTheme={twoToneTheme}
                              />
                            )}

                            {transactionSubTab === 'savings' && (
                              <SavingsPinGate language={language} twoToneTheme={twoToneTheme}>
                                <Savings mainCurrency={mainCurrency} language={language} twoToneTheme={twoToneTheme} />
                              </SavingsPinGate>
                            )}

                            {transactionSubTab === 'debtmanager' && (
                              <DebtManager
                                language={language}
                                mainCurrency={mainCurrency}
                                currentUser={session}
                              />
                            )}
                            {transactionSubTab === 'accounts' && showAccountInfo && (
                              <AccountInfo
                                language={language}
                                userId={session?.uid || null}
                                currentTheme={currentTheme}
                              />
                            )}
                          </motion.div>
                        </AnimatePresence>
                      </div>
                    </div>
                  )}

                  {activeTab === 'calculator' && (
                    <CurrencyCalculator
                      twoToneTheme={twoToneTheme}
                      language={language}
                      isDarkMode={isDarkMode}
                    />
                  )}

                  {activeTab === 'settings' && (
                    <Settings
                      userName={currentUserName}
                      setUserName={setUserName}
                      devBrandName={devBrandName}
                      setDevBrandName={setDevBrandName}
                      isDarkMode={isDarkMode}
                      setIsDarkMode={setIsDarkMode}
                      mainCurrency={mainCurrency}
                      setMainCurrency={setMainCurrency}
                      twoToneTheme={twoToneTheme}
                      setTwoToneTheme={setTwoToneTheme}
                      language={language}
                      setLanguage={handleLanguageChange}
                      session={session}
                      isResetMode={isResetMode}
                      setIsResetMode={setIsResetMode}
                      showDebtManager={showDebtManager}
                      setShowDebtManager={setShowDebtManager}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </Suspense>
        </main>

        {/* Footer */}
        <div className="w-full flex flex-col justify-center items-center py-2 text-center gap-0.5">
          <p className={`text-[10px] font-semibold ${currentTheme.icon} flex items-center justify-center gap-1`}>
            © 2026 WGen Note<sup className="text-[5px] mt-0.5 -ml-0.5">ZD</sup> — <span className={`font-bold ${currentTheme.icon}`}>{devBrandName}</span>
          </p>
          <p className={`text-[8px] font-medium tracking-widest ${currentTheme.icon}`}>
            {t.journalTag}
          </p>
          <div className="mt-1">
          <E2EEStatusBadge />
        </div>
        </div>

        {/* Bottom Dock Navigation + Alat Bantu Geser / Stepper Khusus Main Menu */}
        <div className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 flex items-center justify-center w-full max-w-[96vw] px-2 z-50 pointer-events-none">
          <nav
            onMouseMove={(e) => mainMouseX.set(e.pageX)}
            onMouseLeave={() => mainMouseX.set(Infinity)}
            onTouchStart={handleDockTouchStart}
            onTouchEnd={handleDockTouchEnd}
            className="pointer-events-auto bg-white/80 dark:bg-gray-950/85 backdrop-blur-2xl border border-gray-200/80 dark:border-white/10 py-1.5 sm:py-2 px-2 sm:px-3 rounded-3xl shadow-[0_15px_30px_rgba(0,0,0,0.12)] dark:shadow-[0_25px_50px_-12px_rgba(0,0,0,0.7)] transition-colors duration-300 max-w-full"
          >
            <div className="flex items-center gap-1.5 sm:gap-2.5 h-11 sm:h-12">
              <button
                type="button"
                onClick={() => handleStepMainTab(-1)}
                disabled={isLocked || currentMainIndex <= 0}
                aria-label="Menu Sebelumnya"
                className="w-6 h-8 sm:w-7 sm:h-9 rounded-xl flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <MacDockIcon
                mouseX={mainMouseX}
                icon={Home}
                label={t.home}
                isActive={activeTab === 'home'}
                onClick={() => handleTabChange('home')}
                currentTheme={currentTheme}
              />
              <MacDockIcon
                mouseX={mainMouseX}
                icon={ReceiptText}
                label={t.transaksi}
                isActive={activeTab === 'transaksi'}
                onClick={() => handleTabChange('transaksi')}
                currentTheme={currentTheme}
              />

              <DockAddIcon
                mouseX={mainMouseX}
                onClick={handleOpenQuickAdd}
                label={t.addTitle}
              />

              <MacDockIcon
                mouseX={mainMouseX}
                icon={Calculator}
                label={t.calculator}
                isActive={activeTab === 'calculator'}
                onClick={() => handleTabChange('calculator')}
                currentTheme={currentTheme}
              />
              <MacDockIcon
                mouseX={mainMouseX}
                icon={SettingsIcon}
                label={t.settings}
                isActive={activeTab === 'settings'}
                onClick={() => handleTabChange('settings')}
                currentTheme={currentTheme}
              />

              <button
                type="button"
                onClick={() => handleStepMainTab(1)}
                disabled={isLocked || currentMainIndex >= MAIN_TABS.length - 1}
                aria-label="Menu Berikutnya"
                className="w-6 h-8 sm:w-7 sm:h-9 rounded-xl flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </nav>
        </div>
      </div>
      </WgenNumpadProvider>
    </E2EEProvider>
  );
}