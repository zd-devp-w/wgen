import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import packageJson from '../../package.json';

// Otomatis mengambil versi langsung dari package.json (tidak perlu ubah manual lagi)
export const CURRENT_APP_VERSION = packageJson.version;

// Endpoint GitHub Releases API milikmu
const GITHUB_RELEASES_API_URL =
  'https://api.github.com/repos/zd-devp-w/wgen/releases/latest';

// URL Portal Download Resmi
const WEB_PORTAL_URL = 'https://wgen-psi.vercel.app/';

const DEFAULT_RELEASE_NOTES = {
  id: 'Pembaruan sistem dan perbaikan bug terbaru telah tersedia.',
  jp: '最新のシステムアップデートと不具合修正が利用可能です。',
  en: 'Latest system updates and bug fixes are now available.',
  ar: 'تتوفر الآن أحدث تحديثات النظام وإصلاحات الأخطاء.',
  cn: '最新的系统更新和错误修复现已推出。'
};

function getSystemReleaseNote() {
  const sysLang = (navigator.language || navigator.userLanguage || 'id').toLowerCase();
  if (sysLang.startsWith('ja')) return DEFAULT_RELEASE_NOTES.jp;
  if (sysLang.startsWith('en')) return DEFAULT_RELEASE_NOTES.en;
  if (sysLang.startsWith('ar')) return DEFAULT_RELEASE_NOTES.ar;
  if (sysLang.startsWith('zh') || sysLang.startsWith('cn')) return DEFAULT_RELEASE_NOTES.cn;
  return DEFAULT_RELEASE_NOTES.id;
}

export async function initAndroidNotifications() {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      return req.display === 'granted';
    }
    return true;
  } catch (err) {
    console.warn('Gagal meminta izin notifikasi:', err);
    return false;
  }
}

export async function sendAndroidLocalNotif({ id, title, body, route = 'debtmanager' }) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const granted = await initAndroidNotifications();
    if (!granted) return;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: Math.abs(id) % 2147483647 || Math.floor(Math.random() * 100000),
          title,
          body,
          schedule: { at: new Date(Date.now() + 300) },
          extra: { route }
        }
      ]
    });
  } catch (err) {
    console.warn('Gagal menampilkan notifikasi Android:', err);
  }
}

// === CEK WAJIB UPDATE LANGSUNG DARI GITHUB RELEASES ===
function isVersionOlder(current, latest) {
  const cleanCurrent = String(current).replace(/^v/i, '').trim();
  const cleanLatest = String(latest).replace(/^v/i, '').trim();

  const c = cleanCurrent.split('.').map(Number);
  const l = cleanLatest.split('.').map(Number);

  for (let i = 0; i < Math.max(c.length, l.length); i++) {
    const numC = c[i] || 0;
    const numL = l[i] || 0;
    if (numC < numL) return true;
    if (numC > numL) return false;
  }
  return false;
}

export async function checkForcedAppUpdate() {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const res = await fetch(`${GITHUB_RELEASES_API_URL}?t=${Date.now()}`, {
      headers: {
        Accept: 'application/vnd.github+json'
      },
      cache: 'no-store'
    });
    if (!res.ok) return null;
    const data = await res.json();

    const latestTag = data?.tag_name;
    if (latestTag && isVersionOlder(CURRENT_APP_VERSION, latestTag)) {
      return {
        latestVersion: String(latestTag).replace(/^v/i, ''),
        downloadUrl: WEB_PORTAL_URL,
        releaseNotes: data.body?.trim() || getSystemReleaseNote(),
        forceUpdate: true
      };
    }
    return null;
  } catch (err) {
    console.warn('Gagal memeriksa versi GitHub Releases:', err);
    return null;
  }
} 