import { useEffect, useState } from 'react';
import { Server } from 'lucide-react';

const getCurrentServerByTimezone = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const offset = new Date().getTimezoneOffset(); // Asia/Tokyo = -540 (UTC+9)
  const isJapan = tz.includes('Tokyo') || offset === -540;
  return isJapan ? 'Server JP1' : 'Server SG1';
};

export default function ServerSwitchBanner({ currentTheme, language = 'id' }) {
  const [activeNotice, setActiveNotice] = useState(null);

  // 1. Cek perpindahan server secara otomatis (tanpa perlu refresh)
  useEffect(() => {
    const checkServerSwitch = () => {
      const currentServer = getCurrentServerByTimezone();
      const lastServer = localStorage.getItem('wgen_last_notified_server');

      if (lastServer !== currentServer) {
        localStorage.setItem('wgen_last_notified_server', currentServer);
        // 1. Update ServerUidBadge & komponen lain DULUAN (instan 0ms)
        window.dispatchEvent(new Event('turso-server-changed'));

        // 2. Baru munculkan banner notifikasi
        const textByLang = {
          id: `Beralih ke ${currentServer}`,
          jp: `${currentServer} に切替`,
          en: `Switched to ${currentServer}`,
          ar: `التبديل إلى ${currentServer}`,
          cn: `已切换至 ${currentServer}`,
        };
        setActiveNotice(textByLang[language] || textByLang.id);
      }    
    };

    checkServerSwitch();
    const interval = setInterval(checkServerSwitch, 1500);

    const handleFocus = () => checkServerSwitch();
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [language]);

  // 2. Timer 10 detik untuk menghilangkan banner otomatis
  useEffect(() => {
    if (!activeNotice) return;

    const timer = setTimeout(() => {
      setActiveNotice(null);
    }, 10000);

    return () => clearTimeout(timer);
  }, [activeNotice]);

  if (!activeNotice) return null;

  // Mengikuti properti dari getThemeStyles() di Settings.jsx
  const iconClass = currentTheme?.icon || 'text-emerald-500';
  const gradTextClass = currentTheme?.gradText || 'from-emerald-500 to-teal-500';

  return (
    <div className="fixed top-[env(safe-area-inset-top)] left-0 right-0 w-full overflow-hidden py-1.5 px-3 z-[9999] pointer-events-none">
      <div className="animate-server-marquee inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-bold">
        <Server className={`w-3.5 h-3.5 shrink-0 ${iconClass}`} />
        <span className={`bg-gradient-to-r ${gradTextClass} bg-clip-text text-transparent`}>
          {activeNotice}
        </span>
      </div>
    </div>
  );
}