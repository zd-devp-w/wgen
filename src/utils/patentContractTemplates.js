// src/utils/patentContractTemplates.js

const STORAGE_KEY = 'wgen_saved_contract_templates';

export const patentEditorTranslations = {
  id: {
    toggleLabel: 'Edit Kontrak Paten (Buat Versi Kustom Tanpa Ubah Asli)',
    toggleHintOff: 'Nonaktif: Dokumen cetak menggunakan kontrak paten bawaan (tidak berubah).',
    toggleHintOn: 'Aktif: Pasal hasil editan di bawah akan menggantikan kontrak paten pada pinjaman ini saja.',
    loadPatentBtn: 'Salin Ulang dari Paten',
    templateNamePlaceholder: 'Nama template (mis: Kontrak Rekan Bisnis)...',
    saveTemplateBtn: 'Simpan Template',
    savedTemplatesLabel: 'Pilih Template Tersimpan:',
    selectPlaceholder: '-- Pilih template tersimpan --',
    deleteTemplateBtn: 'Hapus',
    clauseTitlePlaceholder: 'Judul Pasal...',
    clauseBodyPlaceholder: 'Isi pasal (gunakan baris baru untuk poin)...',
    addClauseBtn: 'Tambah Pasal',
    savedSuccess: 'Template berhasil disimpan!',
    appliedSuccess: 'Template dimuat ke form!',
    patentCopied: 'Isi kontrak paten berhasil disalin untuk diedit!'
  },
  jp: {
    toggleLabel: '標準契約書を編集（原本を変更せずカスタム版を作成）',
    toggleHintOff: 'オフ：印刷時は標準契約書（変更なし）を使用します。',
    toggleHintOn: 'オン：下の編集済み条項がこの借入記録のみ標準契約書に代わって適用されます。',
    loadPatentBtn: '標準契約書から再コピー',
    templateNamePlaceholder: 'テンプレート名（例：ビジネス用契約）...',
    saveTemplateBtn: 'テンプレート保存',
    savedTemplatesLabel: '保存済みテンプレートを選択:',
    selectPlaceholder: '-- 保存済みテンプレートを選択 --',
    deleteTemplateBtn: '削除',
    clauseTitlePlaceholder: '条項タイトル...',
    clauseBodyPlaceholder: '条項本文（改行で箇条書き）...',
    addClauseBtn: '条項を追加',
    savedSuccess: 'テンプレートを保存しました！',
    appliedSuccess: 'テンプレートを読み込みました！',
    patentCopied: '標準契約書を編集用にコピーしました！'
  },
  en: {
    toggleLabel: 'Edit Standard Contract (Custom Copy Without Altering Original)',
    toggleHintOff: 'Off: Printed document uses the immutable standard contract.',
    toggleHintOn: 'On: Edited clauses below override the standard contract for this loan only.',
    loadPatentBtn: 'Re-copy from Standard',
    templateNamePlaceholder: 'Template name (e.g., Business Partner)...',
    saveTemplateBtn: 'Save Template',
    savedTemplatesLabel: 'Load Saved Template:',
    selectPlaceholder: '-- Select saved template --',
    deleteTemplateBtn: 'Delete',
    clauseTitlePlaceholder: 'Clause title...',
    clauseBodyPlaceholder: 'Clause body (new line per item)...',
    addClauseBtn: 'Add Clause',
    savedSuccess: 'Template saved!',
    appliedSuccess: 'Template loaded!',
    patentCopied: 'Standard contract copied for editing!'
  },
  ar: {
    toggleLabel: 'تعديل العقد الأساسي (نسخة مخصصة دون تغيير الأصل)',
    toggleHintOff: 'معطل: يستخدم المستند المطبوع العقد الأساسي الثابت.',
    toggleHintOn: 'مفعل: البنود المعدلة أدناه تحل محل العقد الأساسي لهذا القرض فقط.',
    loadPatentBtn: 'إعادة النسخ من الأساسي',
    templateNamePlaceholder: 'اسم القالب (مثال: عقد شريك)...',
    saveTemplateBtn: 'حفظ القالب',
    savedTemplatesLabel: 'اختيار قالب محفوظ:',
    selectPlaceholder: '-- اختر قالباً محفوظاً --',
    deleteTemplateBtn: 'حذف',
    clauseTitlePlaceholder: 'عنوان المادة...',
    clauseBodyPlaceholder: 'نص المادة (سطر جديد لكل بند)...',
    addClauseBtn: 'إضافة مادة',
    savedSuccess: 'تم حفظ القالب بنجاح!',
    appliedSuccess: 'تم تحميل القالب!',
    patentCopied: 'تم نسخ العقد الأساسي للتعديل!'
  },
  cn: {
    toggleLabel: '编辑标准合同（创建自定义副本，不修改原版）',
    toggleHintOff: '关闭：打印文档使用不可修改的标准合同。',
    toggleHintOn: '开启：下方编辑后的条款仅针对此笔借款覆盖标准合同。',
    loadPatentBtn: '从标准合同重新复制',
    templateNamePlaceholder: '模板名称（如：商业伙伴合同）...',
    saveTemplateBtn: '保存模板',
    savedTemplatesLabel: '选择已保存模板：',
    selectPlaceholder: '-- 选择已保存模板 --',
    deleteTemplateBtn: '删除',
    clauseTitlePlaceholder: '条款标题...',
    clauseBodyPlaceholder: '条款正文（每行一条）...',
    addClauseBtn: '添加条款',
    savedSuccess: '模板已保存！',
    appliedSuccess: '已加载模板！',
    patentCopied: '已复制标准合同供编辑！'
  }
};

export function getPatentEditorText(language = 'id') {
  return patentEditorTranslations[language] || patentEditorTranslations.id;
}

export function loadSavedContractTemplates() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveContractTemplate(name, clauses) {
  const list = loadSavedContractTemplates();
  const cleanName = String(name || '').trim();
  if (!cleanName || !Array.isArray(clauses)) return list;

  const newItem = {
    id: `tpl_${Date.now()}`,
    name: cleanName,
    updatedAt: new Date().toISOString(),
    clauses: clauses.map((c) => ({
      title: String(c.title || ''),
      body: String(c.body || '')
    }))
  };

  const next = [newItem, ...list.filter((item) => item.name.toLowerCase() !== cleanName.toLowerCase())];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function deleteContractTemplate(id) {
  const next = loadSavedContractTemplates().filter((item) => item.id !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

/**
 * Menyalin 5 Pasal kontrak paten bawaan dari kamus `t.contract`
 * menjadi array [{ title, body }] tanpa mengubah kontrak paten aslinya.
 */
export function generatePatentClausesSnapshot({
  t,
  hasCollateral = false,
  isMicro = false,
  isInstallment = false,
  installmentCount = 1,
  principalDisplay = '......',
  bonusPercent = 0,
  collateralDesc = '-'
}) {
  const c = t?.contract || {};

  const p1Items = [
    `1. ${c.p1_1} ${principalDisplay}`,
    `2. ${c.p1_2} ......`,
    `3. ${c.p1_3} ......`,
    `4. ${c.p1_4} ${isInstallment ? `${installmentCount} ${c.p1_4_installment}` : c.p1_4_single}`,
    `5. ${c.p1_5}`,
    `6. ${c.p1_6}`,
    `7. ${c.p1_7} ${bonusPercent}%`,
    `8. ${c.p1_8}`
  ].join('\n');

  const p2Items = isMicro
    ? [
        c.p2_intro,
        c.p2_micro_title,
        `1. ${c.p2_micro_1}`,
        `2. ${c.p2_micro_2}`,
        `3. ${c.p2_micro_3}`
      ].join('\n')
    : [
        c.p2_intro,
        c.p2_tierA_title,
        `1. ${c.p2_tierA_1}`,
        `2. ${c.p2_tierA_2}`,
        `3. ${c.p2_tierA_3}`,
        c.p2_tierB_title,
        `1. ${c.p2_tierB_1}`,
        `2. ${c.p2_tierB_2}`,
        `3. ${c.p2_tierB_3}`
      ].join('\n');

  const p3Title = hasCollateral ? c.pasal3TitleWith : c.pasal3TitleWithout;
  const p3Items = hasCollateral
    ? [
        `1. ${c.p3_with_1}`,
        `2. ${c.p3_with_2} ${collateralDesc || '-'}`,
        `3. ${c.p3_with_3}`,
        `4. ${c.p3_with_4}`
      ].join('\n')
    : [
        `1. ${c.p3_without_1}`,
        `2. ${c.p3_without_2}`,
        `3. ${c.p3_without_3}`
      ].join('\n');

  const p4Title = hasCollateral ? c.pasal4TitleWith : c.pasal4TitleWithout;
  const p4Items = hasCollateral
    ? [
        `1. ${c.p4_with_1}`,
        `2. ${c.p4_with_2}`,
        `3. ${c.p4_with_3}`,
        `4. ${c.p4_with_4}`,
        `5. ${c.p4_with_5}`,
        `6. ${c.p4_with_6}`,
        `7. ${c.p4_with_7}`
      ].join('\n')
    : [
        `1. ${c.p4_without_1}`,
        `2. ${c.p4_without_2}`,
        `3. ${c.p4_without_3}`,
        `4. ${c.p4_without_4}`,
        `5. ${c.p4_without_5}`
      ].join('\n');

  const p5Items = [
    `1. ${c.p5_1}`,
    `2. ${c.p5_2}`,
    `3. ${c.p5_3}`
  ].join('\n');

  return [
    { title: c.pasal1Title || 'PASAL 1', body: p1Items },
    { title: c.pasal2Title || 'PASAL 2', body: p2Items },
    { title: p3Title || 'PASAL 3', body: p3Items },
    { title: p4Title || 'PASAL 4', body: p4Items },
    { title: c.pasal5Title || 'PASAL 5', body: p5Items }
  ];
}