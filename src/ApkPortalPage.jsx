import React, { useState, useEffect, useMemo } from 'react';
import { Download, ShieldCheck, RefreshCw, CheckCircle2, Calculator, Lock, Landmark } from 'lucide-react';
import logoWGen from './assets/logo-w.png';

const GITHUB_API_URL = 'https://api.github.com/repos/zd-devp-w/wgen/releases/latest';
const FALLBACK_DOWNLOAD_URL = 'https://github.com/zd-devp-w/wgen/releases/latest/download/WGen.Note.apk';

const TRANSLATIONS = {
  id: {
    badge: 'Rilis Resmi Android',
    desc: 'Jurnal keuangan modern dengan akses offline, keamanan biometrik sidik jari, enkripsi end-to-end, dan pencatatan cepat.',
    versionLabel: 'Versi',
    sizeLabel: 'Ukuran File',
    downloadBtn: 'Download APK (Android)',
    feat1: 'Akses Offline & Auto-Sync: Catat tanpa sinyal, otomatis sinkron saat online',
    feat2: 'Kunci aplikasi aman dengan Fingerprint / Biometrik',
    feat3: 'Bebas iklan & ringan di perangkat Android',
    feat4: 'Widget & Kalkulator Mata Uang: 7+ mata uang dunia, emas, & crypto',
    feat5: 'Enkripsi End-to-End (E2EE): Data keuangan terenkripsi penuh & hanya bisa dibuka olehmu',
    feat6: 'Manajemen Rekening Cerdas: Pantau & kalkulasi saldo otomatis tanpa perlu koneksi API bank',
  },
  jp: {
    badge: 'Android 公式リリース',
    desc: 'オフライン記録、指紋認証セキュリティ、エンドツーエンド暗号化、スピーディーな家計管理を備えたモダンな財務ジャーナル。',
    versionLabel: 'バージョン',
    sizeLabel: 'ファイルサイズ',
    downloadBtn: 'APKをダウンロード (Android)',
    feat1: 'オフライン対応＆自動同期：圏外でも記録でき、オンライン時に自動バックアップ',
    feat2: '指紋・生体認証による安全なアプリロック',
    feat3: '広告なし＆Android端末で軽快に動作',
    feat4: 'ウィジェット＆通貨計算機：7以上の世界通貨・金・暗号資産に対応',
    feat5: 'エンドツーエンド暗号化 (E2EE)：財務データは完全に暗号化され、本人以外は閲覧不可',
    feat6: 'スマート口座管理：銀行API連携不要で、残高の自動計算と一括管理を実現',
  },
  en: {
    badge: 'Official Android Release',
    desc: 'Modern finance journal featuring offline access, fingerprint biometric security, end-to-end encryption, and fast expense tracking.',
    versionLabel: 'Version',
    sizeLabel: 'File Size',
    downloadBtn: 'Download APK (Android)',
    feat1: 'Offline Access & Auto-Sync: Track expenses offline, syncs automatically online',
    feat2: 'Secure app lock with Fingerprint / Biometrics',
    feat3: 'Ad-free & lightweight on Android devices',
    feat4: 'Widget & Currency Calculator: 7+ world currencies, gold, & crypto',
    feat5: 'End-to-End Encryption (E2EE): Financial data is fully encrypted & accessible only by you',
    feat6: 'Smart Account Management: Automated balance tracking and calculation with zero bank API access required',
  },
  ar: {
    badge: 'إصدار أندرويد الرسمي',
    desc: 'مجلة مالية حديثة توفر العمل بدون إنترنت، وأمان البصمة الحيوية، والتشفير التام بين الطرفين، وتسجيل المعاملات بسرعة.',
    versionLabel: 'الإصدار',
    sizeLabel: 'حجم الملف',
    downloadBtn: 'تحميل APK (أندرويد)',
    feat1: 'عمل بدون إنترنت ومزامنة تلقائية: سجل مصاريفك في أي وقت وتُحفظ تلقائياً عند الاتصال',
    feat2: 'قفل آمن للتطبيق ببصمة الإصبع / القياسات الحيوية',
    feat3: 'بدون إعلانات وخفيف على أجهزة أندرويد',
    feat4: 'ويدجت وحاسبة العملات: أكثر من 7 عملات عالمية، الذهب، والعملات الرقمية',
    feat5: 'تشفير تام بين الطرفين (E2EE): بياناتك المالية مشفرة بالكامل ولا يمكن لأحد غيرك فتحها',
    feat6: 'إدارة ذكية للحسابات: تتبع وحساب الأرصدة تلقائياً دون الحاجة لربط API البنكي',
  },
  cn: {
    badge: 'Android 官方发布',
    desc: '支持离线记账、指纹生物识别安全、端到端加密以及快速账单管理的现代财务日志应用。',
    versionLabel: '版本',
    sizeLabel: '文件大小',
    downloadBtn: '下载 APK (Android)',
    feat1: '离线记账与自动同步：无网络也能随时记账，联网后自动同步云端',
    feat2: '支持指纹 / 生物识别安全应用锁',
    feat3: '无广告，在 Android 设备上流畅运行',
    feat4: '小组件与货币计算器：支持7+多种世界货币、黄金及加密货币',
    feat5: '端到端加密 (E2EE)：财务数据全程加密，仅您本人可解锁查看',
    feat6: '智能账户管理：无需银行API授权，实现余额自动核算与实时追踪',
  },
};

function detectSystemLanguage() {
  const sysLang = (navigator.language || navigator.userLanguage || 'en').toLowerCase();
  if (sysLang.startsWith('id') || sysLang.startsWith('ms')) return 'id';
  if (sysLang.startsWith('ja')) return 'jp';
  if (sysLang.startsWith('ar')) return 'ar';
  if (sysLang.startsWith('zh')) return 'cn';
  return 'en';
}

export default function ApkPortalPage() {
  const lang = useMemo(() => detectSystemLanguage(), []);
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const isRTL = lang === 'ar';

  const [isDark, setIsDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setIsDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [releaseInfo, setReleaseInfo] = useState({
    version: 'v1.0.0',
    size: '23 MB',
    downloadUrl: FALLBACK_DOWNLOAD_URL,
  });

  useEffect(() => {
    async function fetchLatestRelease() {
      try {
        const response = await fetch(GITHUB_API_URL);
        if (!response.ok) return;

        const data = await response.json();
        const apkAsset = data.assets?.find((asset) => asset.name.endsWith('.apk'));

        if (apkAsset) {
          const sizeInMB = (apkAsset.size / (1000 * 1000)).toFixed(1) + ' MB';

          setReleaseInfo({
            version: data.tag_name || 'v1.0.0',
            size: sizeInMB,
            downloadUrl: apkAsset.browser_download_url || FALLBACK_DOWNLOAD_URL,
          });
        }
      } catch (error) {
        console.error('Gagal mengambil data rilis GitHub:', error);
      }
    }

    fetchLatestRelease();
  }, []);

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className={`min-h-screen flex flex-col items-center justify-center p-6 font-sans transition-colors duration-200 ${
        isDark ? 'bg-gray-950 text-white' : 'bg-gray-50 text-gray-900'
      }`}
    >
      <div
        className={`w-full max-w-md border rounded-3xl p-8 text-center flex flex-col items-center gap-6 transition-colors duration-200 ${
          isDark
            ? 'bg-gray-900 border-gray-800 shadow-2xl'
            : 'bg-white border-gray-200 shadow-xl'
        }`}
      >
        <img
          src={logoWGen}
          alt="WGen Note"
          className="w-24 h-24 object-contain rounded-2xl shadow-lg"
        />

        <div>
          <span
            className={`text-[10px] uppercase tracking-widest border px-3 py-1 rounded-full font-bold ${
              isDark
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {t.badge}
          </span>
          <h1 className="text-2xl font-black mt-3">WGen Note</h1>
          <p className={`text-xs mt-1.5 leading-relaxed ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
            {t.desc}
          </p>
        </div>

        {/* Info Versi & Ukuran Otomatis */}
        <div
          className={`w-full border rounded-2xl p-4 flex justify-around text-xs transition-colors duration-200 ${
            isDark ? 'bg-gray-950/60 border-gray-800' : 'bg-gray-50 border-gray-200'
          }`}
        >
          <div>
            <p className="text-gray-500">{t.versionLabel}</p>
            <p className={`font-bold mt-0.5 ${isDark ? 'text-gray-200' : 'text-gray-900'}`}>
              {releaseInfo.version}
            </p>
          </div>
          <div className={`border-l ${isDark ? 'border-gray-800' : 'border-gray-200'}`} />
          <div>
            <p className="text-gray-500">{t.sizeLabel}</p>
            <p className={`font-bold mt-0.5 ${isDark ? 'text-gray-200' : 'text-gray-900'}`}>
              {releaseInfo.size}
            </p>
          </div>
        </div>

        {/* Tombol Download Langsung */}
        <a
          href={releaseInfo.downloadUrl}
          className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-extrabold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2.5 transition-all"
        >
          <Download className="w-5 h-5" />
          <span>{t.downloadBtn}</span>
        </a>

        {/* Fitur Keunggulan */}
        <div
          className={`w-full ${isRTL ? 'text-right' : 'text-left'} space-y-2.5 pt-2 border-t text-xs ${
            isDark ? 'border-gray-800/80 text-gray-400' : 'border-gray-200 text-gray-600'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <RefreshCw className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span>{t.feat1}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Landmark className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span>{t.feat6}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Calculator className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span>{t.feat4}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Lock className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span>{t.feat5}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span>{t.feat2}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span>{t.feat3}</span>
          </div>
        </div>
      </div>
      <div dir="ltr" className={`flex flex-col items-center gap-1.5 text-[10px] mt-6 ${isDark ? 'text-gray-600' : 'text-gray-400'}`}>
        <a
          href="/privacy"
          className={`underline transition-colors ${
            isDark ? 'text-emerald-400 hover:text-emerald-300' : 'text-emerald-600 hover:text-emerald-700'
          }`}
        >
          Privacy Policy
        </a>
        <p>© 2026 WGen Note — Z.D Dev</p>
      </div>
    </div>
  );
}