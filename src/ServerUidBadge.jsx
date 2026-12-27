import { useState, useEffect } from "react";
import { ServerPlus, BadgeCheck } from "lucide-react";
import { getActiveServerInfo } from "./lib/turso"; // Sesuaikan path kalau berbeda

export default function ServerUidBadge({ session, language, currentTheme }) {
  const currentUid = session?.uid || session?.user?.uid || "";

  const [info, setInfo] = useState(() => getActiveServerInfo(currentUid));

  useEffect(() => {
    const updateInfo = () => {
      setInfo(getActiveServerInfo(currentUid));
    };

    // Update saat pertama kali mount / saat session atau bahasa berubah
    updateInfo();

    // Dengarkan perubahan real-time dari Turso router atau perubahan storage
    window.addEventListener("turso-server-changed", updateInfo);
    window.addEventListener("storage", updateInfo);

    return () => {
      window.removeEventListener("turso-server-changed", updateInfo);
      window.removeEventListener("storage", updateInfo);
    };
  }, [currentUid, language]);

  if (!session) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1 text-xs font-semibold">
    {/* UID (7 karakter + ***) */}
    <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
      <BadgeCheck className={`w-3.5 h-3.5 shrink-0 ${currentTheme?.icon || "text-emerald-500"}`} />
      <span className="opacity-80">UID:</span>
      <span className="font-mono font-bold text-gray-900 dark:text-white tracking-wide">
        {info.uid}
      </span>
    </div>
    
      {/* Server Aktif Realtime */}
      <div className="flex items-center gap-1.5">
        <ServerPlus className={`w-3.5 h-3.5 ${currentTheme?.icon || "text-emerald-500"}`} />
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white bg-gradient-to-r ${
            info.slot === 2
              ? "from-cyan-500 to-blue-600"
              : currentTheme?.btn || "from-emerald-500 to-teal-600"
          }`}
        >
          {info.serverLabel}
        </span>
      </div>
    </div>
  );
}