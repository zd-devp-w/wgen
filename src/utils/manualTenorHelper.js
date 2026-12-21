// src/utils/manualTenorHelper.js

export const getManualDateText = (language = 'id') => {
  const dict = {
    id: {
      toggleLabel: 'Tanggal Jatuh Tempo Manual',
      toggleHint: 'Aktifkan tenor/cicilan tanpa tanggal otomatis. Isi tanggal mulai & jatuh tempo secara manual.',
      badge: 'Manual'
    },
    jp: {
      toggleLabel: '返済期日を手動入力',
      toggleHint: '自動計算を使わず、借入日・返済期日を手動で設定します。',
      badge: '手動'
    },
    en: {
      toggleLabel: 'Manual Due Date Mode',
      toggleHint: 'Enable tenor/installments without auto-calculated dates. Set start and due dates manually.',
      badge: 'Manual'
    },
    ar: {
      toggleLabel: 'وضع تاريخ الاستحقاق اليدوي',
      toggleHint: 'تفعيل الأقساط بدون حساب تلقائي للتاريخ. أدخل التواريخ يدوياً.',
      badge: 'يدوي'
    },
    cn: {
      toggleLabel: '手动设置到期日模式',
      toggleHint: '启用分期但不自动计算日期，由您手动填写借款日与到期日。',
      badge: '手动'
    }
  };
  return dict[language] || dict.id;
};

// Otomatis tambah kolom is_manual_date di semua akun Turso aktif (aman kalau sudah ada)
export const ensureManualDateColumn = async (tursoClient) => {
  if (!tursoClient) return;
  try {
    await tursoClient.execute(`ALTER TABLE debts ADD COLUMN is_manual_date INTEGER DEFAULT 0`);
  } catch {
    // Abaikan kalau kolom sudah ada
  }
};

// Helper tunggal untuk hitung jatuh tempo (mendukung mode manual)
export const resolveTermDueDate = (debt, termIndex, addMonthsSafelyFn) => {
  if (!debt) return null;

  if (debt.isManualDate) {
    return debt.dueDate ? new Date(`${debt.dueDate}T00:00:00`) : null;
  }

  const totalTerms = Number(debt.installmentCount) || 1;
  if (debt.isInstallment && debt.startDate && totalTerms > 1) {
    if (termIndex === totalTerms && debt.dueDate) {
      return new Date(`${debt.dueDate}T00:00:00`);
    }
    return addMonthsSafelyFn(debt.startDate, termIndex);
  }

  if (debt.dueDate) {
    return new Date(`${debt.dueDate}T00:00:00`);
  }

  return null;
};