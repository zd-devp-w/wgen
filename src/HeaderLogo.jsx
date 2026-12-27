import React, { useState, useEffect, useRef } from 'react';
import { ImagePlus, Trash2, X } from 'lucide-react';
import defaultLogoHeader from './assets/logo-header.png';

const STORAGE_KEY = 'wgen_user_photo';
const EVENT_NAME = 'wgen-user-photo-changed';

const PHOTO_TEXTS = {
  id: {
    title: 'Foto Profil',
    change: 'Ganti Foto',
    reset: 'Hapus & Pakai Logo W',
    cancel: 'Batal',
    errorType: 'File harus berupa gambar (JPG, PNG, WebP).',
    errorRead: 'Gagal membaca file gambar.'
  },
  jp: {
    title: 'プロフィール写真',
    change: '写真を変更',
    reset: '削除してWロゴに戻す',
    cancel: 'キャンセル',
    errorType: '画像ファイル（JPG、PNG、WebP）を選択してください。',
    errorRead: '画像の読み込みに失敗しました。'
  },
  en: {
    title: 'Profile Photo',
    change: 'Change Photo',
    reset: 'Remove & Use W Logo',
    cancel: 'Cancel',
    errorType: 'File must be an image (JPG, PNG, WebP).',
    errorRead: 'Failed to read image file.'
  },
  ar: {
    title: 'صورة الملف الشخصي',
    change: 'تغيير الصورة',
    reset: 'حذف واستخدام شعار W',
    cancel: 'إلغاء',
    errorType: 'يجب أن يكون الملف صورة (JPG أو PNG أو WebP).',
    errorRead: 'فشل في قراءة ملف الصورة.'
  },
  cn: {
    title: '头像',
    change: '更换照片',
    reset: '删除并使用 W 标志',
    cancel: '取消',
    errorType: '文件必须是图片（JPG、PNG、WebP）。',
    errorRead: '读取图片文件失败。'
  }
};

function compressImageToSquareBase64(file, size = 256, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('READ_ERROR'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('READ_ERROR'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export function useUserHeaderPhoto() {
  const [userPhoto, setUserPhoto] = useState(() => localStorage.getItem(STORAGE_KEY) || '');

  useEffect(() => {
    const syncPhoto = () => {
      setUserPhoto(localStorage.getItem(STORAGE_KEY) || '');
    };
    window.addEventListener(EVENT_NAME, syncPhoto);
    window.addEventListener('storage', syncPhoto);
    return () => {
      window.removeEventListener(EVENT_NAME, syncPhoto);
      window.removeEventListener('storage', syncPhoto);
    };
  }, []);

  const savePhoto = (base64) => {
    localStorage.setItem(STORAGE_KEY, base64);
    setUserPhoto(base64);
    window.dispatchEvent(new Event(EVENT_NAME));
  };

  const resetPhoto = () => {
    localStorage.removeItem(STORAGE_KEY);
    setUserPhoto('');
    window.dispatchEvent(new Event(EVENT_NAME));
  };

  return { userPhoto, savePhoto, resetPhoto };
}

export default function HeaderLogo({ className = 'w-9 h-9 sm:w-10 sm:h-10 object-cover rounded-xl shadow-md' }) {
  const { userPhoto } = useUserHeaderPhoto();

  return (
    <img
      src={userPhoto || defaultLogoHeader}
      alt={userPhoto ? 'User Profile' : 'WGen Note Logo'}
      className={className}
    />
  );
}

export function UserPhotoSetting({ language = 'id', currentTheme }) {
  const { userPhoto, savePhoto, resetPhoto } = useUserHeaderPhoto();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const fileInputRef = useRef(null);
  const t = PHOTO_TEXTS[language] || PHOTO_TEXTS.id;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert(t.errorType);
      e.target.value = '';
      return;
    }

    try {
      const compressed = await compressImageToSquareBase64(file);
      savePhoto(compressed);
      setIsMenuOpen(false);
    } catch {
      alert(t.errorRead);
    } finally {
      e.target.value = '';
    }
  };

  const handleAvatarClick = () => {
    if (!userPhoto) {
      // Kalau belum ada foto, 1x klik langsung buka galeri
      fileInputRef.current?.click();
    } else {
      // Kalau sudah ada foto, 1x klik buka menu rapi (Ganti / Hapus)
      setIsMenuOpen(true);
    }
  };

  return (
    <>
      <div className="flex justify-center py-2">
        <button
          type="button"
          onClick={handleAvatarClick}
          title={t.title}
          aria-label={t.title}
          className="relative rounded-2xl overflow-hidden shadow-md border border-gray-300/80 dark:border-gray-700/80 cursor-pointer active:scale-95 hover:opacity-90 transition focus:outline-none"
        >
          <img
            src={userPhoto || defaultLogoHeader}
            alt={userPhoto ? 'User Photo Preview' : 'Default Logo W'}
            className="w-20 h-20 object-cover block"
          />
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {/* Modal Pilihan Minimalis saat Foto diklik */}
      {isMenuOpen && (
        <div
          className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-xs flex items-center justify-center p-5"
          onClick={() => setIsMenuOpen(false)}
        >
          <div
            className="w-full max-w-[260px] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-3xl p-4 shadow-2xl flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-gray-900 dark:text-white">
                {t.title}
              </span>
              <button
                type="button"
                onClick={() => setIsMenuOpen(false)}
                className="p-1 rounded-full text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer"
                aria-label={t.cancel}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-center py-1">
              <img
                src={userPhoto}
                alt="Preview"
                className="w-20 h-20 rounded-2xl object-cover border border-gray-200 dark:border-gray-700 shadow-sm"
              />
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`w-full py-2.5 px-3 rounded-xl bg-gradient-to-r ${currentTheme?.btn || 'from-emerald-500 to-teal-600'} text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition`}
              >
                <ImagePlus className="w-4 h-4" />
                <span>{t.change}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  resetPhoto();
                  setIsMenuOpen(false);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer active:scale-95 transition"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t.reset}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}