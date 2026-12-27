import { useState, useEffect } from "react";
import { ServerPlus, BadgeCheck, Eye, EyeOff } from "lucide-react";
import { getActiveServerInfo } from "./lib/turso";

const getLiveServerByTimezone = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  const offset = new Date().getTimezoneOffset(); // Asia/Tokyo = -540 (UTC+9)
  const isJapan = tz.includes("Tokyo") || offset === -540;
  return {
    slot: isJapan ? 2 : 1,
    serverLabel: isJapan ? "Server JP1" : "Server SG1",
  };
};

export default function ServerUidBadge({ session, language, currentTheme, mode = "both" }) {
  const currentUid = session?.uid || session?.user?.uid || "";

  const [info, setInfo] = useState(() => ({
    ...getActiveServerInfo(currentUid),
    ...getLiveServerByTimezone(),
  }));
  const [showUid, setShowUid] = useState(false);

  useEffect(() => {
    const updateInfo = () => {
      setInfo({
        ...getActiveServerInfo(currentUid),
        ...getLiveServerByTimezone(),
      });
    };

    updateInfo();
    window.addEventListener("turso-server-changed", updateInfo);
    window.addEventListener("storage", updateInfo);
    window.addEventListener("focus", updateInfo);
    document.addEventListener("visibilitychange", updateInfo);

    return () => {
      window.removeEventListener("turso-server-changed", updateInfo);
      window.removeEventListener("storage", updateInfo);
      window.removeEventListener("focus", updateInfo);
      document.removeEventListener("visibilitychange", updateInfo);
    };
  }, [currentUid, language]);

  if (!session) return null;

  return (
    <div className="flex flex-col items-start gap-2.5 text-xs font-semibold">
      {/* Bagian UID */}
      {(mode === "both" || mode === "uid") && (
        <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
          <BadgeCheck className={`w-3.5 h-3.5 shrink-0 ${currentTheme?.icon || "text-emerald-500"}`} />
          <span className="opacity-80">UID:</span>
          <span className="font-mono font-bold text-gray-900 dark:text-white tracking-wider min-w-[4.5rem]">
            {showUid ? info.uid : "•••••••"}
          </span>
          <button
            type="button"
            onClick={() => setShowUid((prev) => !prev)}
            aria-label={showUid ? "Sembunyikan UID" : "Tampilkan UID"}
            className="ml-1.5 p-1 rounded-md text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-gray-800/70 transition-colors cursor-pointer"
          >
            {showUid ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {/* Bagian Server Aktif */}
      {(mode === "both" || mode === "server") && (
        <div className="flex items-center gap-2">
          <ServerPlus className={`w-3.5 h-3.5 shrink-0 ${currentTheme?.icon || "text-emerald-500"}`} />
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-white bg-gradient-to-r ${
              info.slot === 2
                ? "from-cyan-500 to-blue-600"
                : currentTheme?.btn || "from-emerald-500 to-teal-600"
            }`}
          >
            {info.serverLabel}
          </span>
        </div>
      )}
    </div>
  );
}