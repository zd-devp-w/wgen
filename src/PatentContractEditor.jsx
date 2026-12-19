// src/PatentContractEditor.jsx
import React, { useState, useEffect } from 'react';
import { FileEdit, Save, Trash2, RotateCcw, Plus, Check } from 'lucide-react';
import {
  getPatentEditorText,
  loadSavedContractTemplates,
  saveContractTemplate,
  deleteContractTemplate,
  generatePatentClausesSnapshot
} from './utils/patentContractTemplates';

export default function PatentContractEditor({
  language = 'id',
  t,
  clauses = [],
  onChangeClauses,
  hasCollateral = false,
  isMicro = false,
  isInstallment = false,
  installmentCount = 1,
  principalDisplay = '......',
  bonusPercent = 0,
  collateralDesc = '-',
  boxClass = '',
  inputBg = '',
  buttonClass = '',
  isDarkMode = true
}) {
  const lt = getPatentEditorText(language);
  const [isEnabled, setIsEnabled] = useState(() => Array.isArray(clauses) && clauses.length > 0);
  const [savedTemplates, setSavedTemplates] = useState(() => loadSavedContractTemplates());
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setIsEnabled(Array.isArray(clauses) && clauses.length > 0);
  }, [clauses]);

  const showMsg = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 2500);
  };

  const handleToggle = (checked) => {
    setIsEnabled(checked);
    if (checked) {
      if (!clauses || clauses.length === 0) {
        const snapshot = generatePatentClausesSnapshot({
          t,
          hasCollateral,
          isMicro,
          isInstallment,
          installmentCount,
          principalDisplay,
          bonusPercent,
          collateralDesc
        });
        onChangeClauses(snapshot);
        showMsg(lt.patentCopied);
      }
    } else {
      // Toggle OFF -> kosongkan override sehingga cetak HTML kembali ke kontrak paten bawaan
      onChangeClauses([]);
      setSelectedTemplateId('');
    }
  };

  const handleRecopyFromPatent = () => {
    const snapshot = generatePatentClausesSnapshot({
      t,
      hasCollateral,
      isMicro,
      isInstallment,
      installmentCount,
      principalDisplay,
      bonusPercent,
      collateralDesc
    });
    onChangeClauses(snapshot);
    setSelectedTemplateId('');
    showMsg(lt.patentCopied);
  };

  const handleSaveTemplate = () => {
    if (!templateName.trim() || !clauses.length) return;
    const updated = saveContractTemplate(templateName, clauses);
    setSavedTemplates(updated);
    setTemplateName('');
    showMsg(lt.savedSuccess);
  };

  const handleSelectTemplate = (tplId) => {
    setSelectedTemplateId(tplId);
    const found = savedTemplates.find((item) => item.id === tplId);
    if (found && Array.isArray(found.clauses)) {
      onChangeClauses(found.clauses.map((c) => ({ ...c })));
      showMsg(lt.appliedSuccess);
    }
  };

  const handleDeleteTemplate = () => {
    if (!selectedTemplateId) return;
    const updated = deleteContractTemplate(selectedTemplateId);
    setSavedTemplates(updated);
    setSelectedTemplateId('');
  };

  const handleUpdateClause = (idx, field, value) => {
    const next = clauses.map((c, i) => (i === idx ? { ...c, [field]: value } : c));
    onChangeClauses(next);
  };

  const handleRemoveClause = (idx) => {
    onChangeClauses(clauses.filter((_, i) => i !== idx));
  };

  const handleAddClause = () => {
    onChangeClauses([
      ...clauses,
      { title: `Pasal ${clauses.length + 1}`, body: '' }
    ]);
  };

  return (
    <div className={`p-3.5 rounded-xl border ${boxClass}`}>
      <label className="flex items-start gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={isEnabled}
          onChange={(e) => handleToggle(e.target.checked)}
          className="w-4 h-4 mt-0.5 accent-emerald-500 rounded cursor-pointer"
        />
        <div className="flex-1 min-w-0">
          <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
            <FileEdit className="w-4 h-4 shrink-0" />
            {lt.toggleLabel}
          </span>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {isEnabled ? lt.toggleHintOn : lt.toggleHintOff}
          </p>
        </div>
      </label>

      {isEnabled && (
        <div className="mt-3 pt-3 border-t border-slate-700/60 space-y-3">
          {feedback && (
            <div className="px-2.5 py-1.5 rounded-lg bg-emerald-950/70 border border-emerald-700 text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Pilih Template Tersimpan */}
          {savedTemplates.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-400">
                {lt.savedTemplatesLabel}
              </span>
              <select
                value={selectedTemplateId}
                onChange={(e) => handleSelectTemplate(e.target.value)}
                className={`flex-1 min-w-[160px] rounded-lg px-2.5 py-1.5 text-xs border ${inputBg}`}
              >
                <option value="">{lt.selectPlaceholder}</option>
                {savedTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} ({tpl.clauses.length})
                  </option>
                ))}
              </select>
              {selectedTemplateId && (
                <button
                  type="button"
                  onClick={handleDeleteTemplate}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800 text-xs flex items-center gap-1"
                  title={lt.deleteTemplateBtn}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Simpan sebagai Template + Salin Ulang Paten */}
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder={lt.templateNamePlaceholder}
              className={`flex-1 min-w-[160px] rounded-lg px-2.5 py-1.5 text-xs border ${inputBg}`}
            />
            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={!templateName.trim() || !clauses.length}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition disabled:opacity-40 ${buttonClass}`}
            >
              <Save className="w-3.5 h-3.5" /> {lt.saveTemplateBtn}
            </button>
            <button
              type="button"
              onClick={handleRecopyFromPatent}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1 transition ${
                isDarkMode
                  ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" /> {lt.loadPatentBtn}
            </button>
          </div>

          {/* Daftar Pasal Editable */}
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {clauses.map((clause, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl border space-y-1.5 ${
                  isDarkMode ? 'bg-slate-900/60 border-slate-700' : 'bg-white border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={clause.title}
                    onChange={(e) => handleUpdateClause(idx, 'title', e.target.value)}
                    placeholder={lt.clauseTitlePlaceholder}
                    className={`flex-1 rounded-lg px-2.5 py-1 text-xs font-bold border ${inputBg}`}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveClause(idx)}
                    className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/60"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={clause.body}
                  onChange={(e) => handleUpdateClause(idx, 'body', e.target.value)}
                  placeholder={lt.clauseBodyPlaceholder}
                  className={`w-full rounded-lg px-2.5 py-1.5 text-xs border leading-relaxed ${inputBg}`}
                />
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAddClause}
            className={`w-full py-1.5 rounded-lg border border-dashed text-xs font-semibold flex items-center justify-center gap-1 transition ${
              isDarkMode
                ? 'border-slate-600 text-slate-300 hover:border-emerald-400 hover:text-emerald-300'
                : 'border-slate-400 text-slate-700 hover:border-emerald-500 hover:text-emerald-600'
            }`}
          >
            <Plus className="w-3.5 h-3.5" /> {lt.addClauseBtn}
          </button>
        </div>
      )}
    </div>
  );
}