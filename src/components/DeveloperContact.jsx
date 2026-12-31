import { useEffect, useState, useMemo, useRef } from 'react';
import {
  Mail,
  MessageCircle,
  Camera,
  Globe,
  ExternalLink,
  Edit3,
  Save,
  X,
  UserCheck,
  CheckCircle2,
  Loader2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { turso } from '../lib/turso';
import { auth } from '../lib/firebase';
import { getThemeStyles } from '../Settings';

// 🔒 DAFTAR EMAIL ADMIN/DEVELOPER (Hanya email ini yang bisa melihat tombol Edit)
const DEV_ADMIN_EMAILS = ['rezamhndra.id@gmail.com', 'wealthgen.id@gmail.com'];
const CACHE_KEY = 'wgen_dev_contact_cache_v1';
const CONFIG_KEY = 'developer_contact';

// Deteksi bahasa sistem HP: hanya dukung id, jp, cn, en (selain itu default ke en)
function detectSystemLang(propLang) {
  if (propLang && ['id', 'jp', 'cn', 'en'].includes(propLang)) {
    return propLang;
  }
  const sys = (typeof navigator !== 'undefined' ? navigator.language || navigator.userLanguage : 'en') || 'en';
  const lower = sys.toLowerCase();
  if (lower.startsWith('id') || lower.startsWith('ms')) return 'id';
  if (lower.startsWith('ja')) return 'jp';
  if (lower.startsWith('zh')) return 'cn';
  return 'en';
}

const DEFAULT_NOTES = {
  id: 'Hubungi kami melalui email untuk laporan bug, saran fitur, atau pertanyaan akun.',
  en: 'Contact us via email for bug reports, feature requests, or account inquiries.',
  jp: '不具合報告、機能のご要望、アカウントに関するお問い合わせはメールにてご連絡ください。',
  cn: '如需反馈问题、提出功能建议或咨询账户事宜，请通过电子邮件联系我们。',
};

// Fallback awal jika user pertama kali buka aplikasi dalam kondisi offline
const DEFAULT_CONTACT = {
  dev_name: 'Z.D Dev',
  email: 'wealthgen.id@gmail.com',
  whatsapp: '', // Format internasional tanpa +, contoh: 6281234567890
  instagram: '',
  website: 'https://wgen-psi.vercel.app',
  notes: { ...DEFAULT_NOTES },
};

const T_MAP = {
  id: {
    title: 'Dev Contact',
    subtitle: 'Butuh bantuan, saran fitur, atau lapor bug?',
    emailLabel: 'Email',
    waLabel: 'WhatsApp',
    igLabel: 'Instagram',
    webLabel: 'Website',
    editBtn: 'Ubah Kontak',
    saveBtn: 'Simpan ke Server',
    cancelBtn: 'Batal',
    savedMsg: 'Kontak developer berhasil diperbarui!',
    failMsg: 'Gagal menyimpan: ',
    adminBadge: 'Mode Developer',
    noteLabel: 'Pesan / Jam Operasional (otomatis ikut bahasa HP user)',
    waHint: 'Gunakan kode negara tanpa + (cth: 62812...)',
    igHint: 'Username tanpa @',
    emptyContact: 'Belum ada kontak yang diatur.',
  },
  jp: {
    title: 'Dev Contact',
    subtitle: 'サポート、ご要望、不具合報告はこちらまで。',
    emailLabel: 'メール',
    waLabel: 'WhatsApp',
    igLabel: 'Instagram',
    webLabel: 'ウェブサイト',
    editBtn: '連絡先を編集',
    saveBtn: 'サーバーに保存',
    cancelBtn: 'キャンセル',
    savedMsg: '開発者の連絡先を更新しました！',
    failMsg: '保存に失敗しました: ',
    adminBadge: '開発者モード',
    noteLabel: 'メッセージ / 対応時間（端末の言語に合わせて表示）',
    waHint: '+なしの国番号付き (例: 62812...)',
    igHint: '@なしのユーザー名',
    emptyContact: '連絡先が未設定です。',
  },
  en: {
    title: 'Dev Contact',
    subtitle: 'Need help, feature requests, or bug reports?',
    emailLabel: 'Email',
    waLabel: 'WhatsApp',
    igLabel: 'Instagram',
    webLabel: 'Website',
    editBtn: 'Edit Contact',
    saveBtn: 'Save to Server',
    cancelBtn: 'Cancel',
    savedMsg: 'Developer contact updated successfully!',
    failMsg: 'Failed to save: ',
    adminBadge: 'Developer Mode',
    noteLabel: "Message / Support Hours (matches user's device language)",
    waHint: 'Include country code without + (e.g. 62812...)',
    igHint: 'Username without @',
    emptyContact: 'No contact details configured yet.',
  },
  cn: {
    title: 'Dev Contact',
    subtitle: '需要帮助、功能建议或反馈问题？',
    emailLabel: '电子邮箱',
    waLabel: 'WhatsApp',
    igLabel: 'Instagram',
    webLabel: '官方网站',
    editBtn: '编辑联系方式',
    saveBtn: '保存到服务器',
    cancelBtn: '取消',
    savedMsg: '开发者联系方式已更新！',
    failMsg: '保存失败：',
    adminBadge: '开发者模式',
    noteLabel: '留言 / 服务时间（自动匹配用户系统语言）',
    waHint: '请带国家区号且不含 +（如 62812...）',
    igHint: '不含 @ 的用户名',
    emptyContact: '暂未设置联系方式。',
  },
};

function normalizeContact(raw) {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const existingNotes = safe.notes && typeof safe.notes === 'object' ? safe.notes : {};
  return {
    dev_name: String(safe.dev_name ?? DEFAULT_CONTACT.dev_name).trim() || DEFAULT_CONTACT.dev_name,
    email: String(safe.email ?? DEFAULT_CONTACT.email).trim(),
    whatsapp: String(safe.whatsapp ?? '').replace(/\D/g, ''),
    instagram: String(safe.instagram ?? '').replace(/^@/, '').trim(),
    website: String(safe.website ?? DEFAULT_CONTACT.website).trim(),
    notes: {
      id: existingNotes.id || (typeof safe.note === 'string' && safe.note.trim() ? safe.note.trim() : DEFAULT_NOTES.id),
      en: existingNotes.en || DEFAULT_NOTES.en,
      jp: existingNotes.jp || DEFAULT_NOTES.jp,
      cn: existingNotes.cn || DEFAULT_NOTES.cn,
    },
  };
}

export default function DeveloperContact({ language, twoToneTheme = 'emerald' }) {
  const activeLang = useMemo(() => detectSystemLang(language), [language]);
  const t = T_MAP[activeLang] || T_MAP.en;
  const currentTheme = getThemeStyles(twoToneTheme || 'emerald');

  const [contact, setContact] = useState(() => {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      return cached ? normalizeContact(JSON.parse(cached)) : DEFAULT_CONTACT;
    } catch {
      return DEFAULT_CONTACT;
    }
  });

  const [currentUser, setCurrentUser] = useState(() => auth.currentUser || null);
  const [isOpen, setIsOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(contact);
  const [editNoteLang, setEditNoteLang] = useState('id');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const autoCloseTimerRef = useRef(null);

  const clearAutoClose = () => {
    if (autoCloseTimerRef.current) {
      clearTimeout(autoCloseTimerRef.current);
      autoCloseTimerRef.current = null;
    }
  };

  // Pantau status login Firebase
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user || null);
    });
    return () => unsub();
  }, []);

  // Aturan Auto-Minimize:
  // - Belum login -> selalu minimize
  // - Sudah login -> buka selama 5 detik, lalu otomatis tutup di detik ke-6
  useEffect(() => {
    clearAutoClose();

    if (!currentUser) {
      setIsOpen(false);
      setIsEditing(false);
      return;
    }

    setIsOpen(true);
    autoCloseTimerRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 5500);

    return () => clearAutoClose();
  }, [currentUser?.uid]);

  // Kalau sedang mode edit, jangan auto-tutup
  useEffect(() => {
    if (isEditing) {
      clearAutoClose();
      setIsOpen(true);
    }
  }, [isEditing]);

  const userEmail = (currentUser?.email || '').toLowerCase();
  const isAdmin = DEV_ADMIN_EMAILS.map((e) => e.toLowerCase()).includes(userEmail);

  const fetchRemoteContact = async () => {
    if (!navigator.onLine) return;
    setLoading(true);
    try {
      await turso.execute(`
        CREATE TABLE IF NOT EXISTS app_config (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT
        )
      `);

      const res = await turso.execute({
        sql: `SELECT value FROM app_config WHERE key = ? LIMIT 1`,
        args: [CONFIG_KEY],
      });

      if (res.rows && res.rows.length > 0 && res.rows[0].value) {
        const merged = normalizeContact(JSON.parse(res.rows[0].value));
        setContact(merged);
        setForm(merged);
        localStorage.setItem(CACHE_KEY, JSON.stringify(merged));
      }
    } catch (err) {
      console.warn('DeveloperContact fetch warning:', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRemoteContact();
  }, []);

  const handleSave = async () => {
    if (!isAdmin) return;
    setSaving(true);
    try {
      const cleanData = normalizeContact(form);

      await turso.execute({
        sql: `
          INSERT INTO app_config (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at
        `,
        args: [CONFIG_KEY, JSON.stringify(cleanData), new Date().toISOString()],
      });

      setContact(cleanData);
      setForm(cleanData);
      localStorage.setItem(CACHE_KEY, JSON.stringify(cleanData));
      setIsEditing(false);
      setToast(t.savedMsg);
      setTimeout(() => setToast(''), 2500);
    } catch (err) {
      alert(t.failMsg + err.message);
    } finally {
      setSaving(false);
    }
  };

  const displayNote =
    contact.notes?.[activeLang] ||
    contact.notes?.en ||
    DEFAULT_NOTES[activeLang] ||
    DEFAULT_NOTES.en;

  const hasAnyLink =
    contact.email || contact.whatsapp || contact.instagram || contact.website;

  const websiteHref = contact.website
    ? contact.website.startsWith('http')
      ? contact.website
      : `https://${contact.website}`
    : '';

  const handleToggleOpen = () => {
    clearAutoClose();
    setIsOpen((prev) => !prev);
  };

  return (
    <div className="flex justify-center w-full">
      <div
        className={`bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden transition-all duration-300 ease-out ${
          isOpen ? 'w-full rounded-2xl' : 'w-fit rounded-full'
        }`}
      >
        {/* Header (menyusut pas seukuran "Dev Contact" saat minimize, melebar penuh saat dibuka) */}
        <div
          onClick={handleToggleOpen}
          className={`flex items-center justify-between cursor-pointer select-none transition-all duration-300 ${
            isOpen
              ? 'gap-2 px-4 py-3 border-b border-gray-100 dark:border-gray-800'
              : 'gap-2 px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-800/60'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`rounded-xl bg-gradient-to-br ${currentTheme.btn} text-white shrink-0 transition-all duration-300 ${
                isOpen ? 'p-1.5' : 'p-1 rounded-full'
              }`}
            >
              <UserCheck className={isOpen ? 'w-4 h-4' : 'w-3.5 h-3.5'} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-white whitespace-nowrap">
                  {t.title}
                </h3>
                {isAdmin && isOpen && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                    {t.adminBadge}
                  </span>
                )}
                {loading && isOpen && <Loader2 className="w-3 h-3 animate-spin text-gray-400" />}
              </div>
              {isOpen && (
                <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-snug">
                  {contact.dev_name} • {t.subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {isAdmin && isOpen && !isEditing && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  clearAutoClose();
                  setForm(normalizeContact(contact));
                  setIsEditing(true);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>{t.editBtn}</span>
              </button>
            )}
            <span className="p-0.5 text-gray-400">
              {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </span>
          </div>
        </div>

        {/* Isi (hanya tampil saat terbuka dengan transisi halus) */}
        {isOpen && (
          <div className="transition-all duration-300 ease-out overflow-hidden">
            <div className="p-4 flex flex-col gap-3">
            {/* Toast Sukses */}
            {toast && (
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{toast}</span>
              </div>
            )}

            {/* Mode Tampil */}
            {!isEditing ? (
              <div className="flex flex-col gap-2">
                {displayNote && (
                  <p className="text-[11px] text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-800/50 border border-gray-200/70 dark:border-gray-700/50 rounded-xl px-3 py-2 leading-relaxed">
                    {displayNote}
                  </p>
                )}

                {!hasAnyLink ? (
                  <p className="text-xs text-gray-400 text-center py-2">{t.emptyContact}</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {contact.email && (
                      <a
                        href={`mailto:${contact.email}`}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 hover:border-emerald-500/50 transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Mail className="w-4 h-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[9px] font-bold text-gray-400 uppercase">{t.emailLabel}</p>
                            <p className="text-xs font-bold text-gray-800 dark:text-gray-100 truncate">
                              {contact.email}
                            </p>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      </a>
                    )}

                    {contact.whatsapp && (
                      <a
                        href={`https://wa.me/${contact.whatsapp}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 hover:border-emerald-500/50 transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <MessageCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[9px] font-bold text-gray-400 uppercase">{t.waLabel}</p>
                            <p className="text-xs font-bold text-gray-800 dark:text-gray-100 truncate">
                              +{contact.whatsapp}
                            </p>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      </a>
                    )}

                    {contact.instagram && (
                      <a
                        href={`https://instagram.com/${contact.instagram}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 hover:border-emerald-500/50 transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Camera className="w-4 h-4 text-pink-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[9px] font-bold text-gray-400 uppercase">{t.igLabel}</p>
                            <p className="text-xs font-bold text-gray-800 dark:text-gray-100 truncate">
                              @{contact.instagram}
                            </p>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      </a>
                    )}

                    {contact.website && (
                      <a
                        href={websiteHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 hover:border-emerald-500/50 transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Globe className="w-4 h-4 text-blue-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[9px] font-bold text-gray-400 uppercase">{t.webLabel}</p>
                            <p className="text-xs font-bold text-gray-800 dark:text-gray-100 truncate">
                              {contact.website}
                            </p>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      </a>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* Mode Edit (Hanya Developer) */
              <div className="flex flex-col gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-gray-400 block mb-1">Developer Name</label>
                  <input
                    type="text"
                    value={form.dev_name}
                    onChange={(e) => setForm({ ...form, dev_name: e.target.value })}
                    className="w-full p-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs font-semibold focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-gray-400 block mb-1">{t.emailLabel}</label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="support@domain.com"
                      className="w-full p-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs font-semibold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 block mb-1">{t.waLabel}</label>
                    <input
                      type="tel"
                      value={form.whatsapp}
                      onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                      placeholder={t.waHint}
                      className="w-full p-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs font-semibold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 block mb-1">{t.igLabel}</label>
                    <input
                      type="text"
                      value={form.instagram}
                      onChange={(e) => setForm({ ...form, instagram: e.target.value })}
                      placeholder={t.igHint}
                      className="w-full p-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs font-semibold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-gray-400 block mb-1">{t.webLabel}</label>
                    <input
                      type="url"
                      value={form.website}
                      onChange={(e) => setForm({ ...form, website: e.target.value })}
                      placeholder="https://..."
                      className="w-full p-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs font-semibold focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="text-[10px] font-bold text-gray-400">{t.noteLabel}</label>
                    <div className="flex gap-1">
                      {['id', 'en', 'jp', 'cn'].map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setEditNoteLang(code)}
                          className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase cursor-pointer transition ${
                            editNoteLang === code
                              ? 'bg-emerald-500 text-white'
                              : 'bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                          }`}
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={form.notes?.[editNoteLang] || ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        notes: { ...(form.notes || {}), [editNoteLang]: e.target.value },
                      })
                    }
                    className="w-full p-2 rounded-xl border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-xs font-semibold focus:outline-none resize-none"
                  />
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-br ${currentTheme.btn} flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60`}
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{t.saveBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{t.cancelBtn}</span>
                  </button>
                </div>
              </div>
            )}
      </div>
        </div>
        )}
      </div>
    </div>
  );
}