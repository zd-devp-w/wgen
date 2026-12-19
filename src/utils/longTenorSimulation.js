// src/utils/longTenorSimulation.js

export const LONG_TENOR_RANGES = [
  { key: '13-18', start: 13, end: 18 },
  { key: '19-24', start: 19, end: 24 },
  { key: '25-30', start: 25, end: 30 },
  { key: '31-36', start: 31, end: 36 },
  { key: '13-36', start: 13, end: 36 }
];

export const longTenorTranslations = {
  id: {
    toggleLabel: 'Aktifkan Simulasi Tenor Panjang (13 – 36 Bulan)',
    toggleHint: 'Menambahkan lampiran halaman khusus simulasi cicilan 13–36 bulan saat Download Detail (HTML).',
    rangeLabel: 'Pilih Rentang Tenor Panjang:',
    rangeAll: 'Semua (13–36 Bulan)',
    rangeUnit: 'Bulan',
    pageHeader: 'SIMULASI TENOR DAN ACUAN DENDA',
    noteTitle: 'CATATAN PERHITUNGAN TENOR & DENDA:',
    noteBody: 'Simulasi di atas melanjutkan tabel tenor 1–12 bulan dengan persentase imbalan/bonus aktual kontrak dari pokok awal. Skema denda tetap mengacu pada Pasal 2 kontrak.'
  },
  jp: {
    toggleLabel: '長期分割シミュレーションを有効にする（13〜36ヶ月）',
    toggleHint: '詳細ダウンロード（HTML）時に13〜36ヶ月の分割シミュレーション別紙を追加します。',
    rangeLabel: '長期期間の範囲を選択:',
    rangeAll: 'すべて（13〜36ヶ月）',
    rangeUnit: 'ヶ月',
    pageHeader: '返済期間と違約金基準のシミュレーション',
    noteTitle: ' 返済期間と違約金の計算に関する注記:',
    noteBody: '上記シミュレーションは1〜12ヶ月表の続きとして、契約上の実際の謝礼・利息率を当初元本に適用して算出しています。延滞損害金は第2条に基づきます。'
  },
  en: {
    toggleLabel: 'Enable Long-Term Tenor Simulation (13 – 36 Months)',
    toggleHint: 'Appends dedicated 13–36 month installment simulation page(s) to the downloaded HTML document.',
    rangeLabel: 'Select Long-Term Range:',
    rangeAll: 'All (13–36 Months)',
    rangeUnit: 'Months',
    pageHeader: 'TENOR SIMULATION AND PENALTY REFERENCE',
    noteTitle: 'TENOR & PENALTY CALCULATION NOTES:',
    noteBody: 'Simulations above extend the 1–12 month schedule using the contract’s actual reward/interest rate on the initial principal. Late penalties remain governed by Article 2.'
  },
  ar: {
    toggleLabel: 'تفعيل محاكاة الأقساط طويلة الأجل (13 – 36 شهراً)',
    toggleHint: 'إضافة صفحة/صفحات مخصصة لمحاكاة الأقساط من 13 إلى 36 شهراً عند تحميل التفاصيل (HTML).',
    rangeLabel: 'اختر نطاق المدة الطويلة:',
    rangeAll: 'الكل (13–36 شهر)',
    rangeUnit: 'شهر',
    pageHeader: 'محاكاة المدة ومرجع الغرامة',
    noteTitle: 'ملاحظات حساب المدة والغرامة:',
    noteBody: 'تستكمل المحاكاة أعلاه جدول 1–12 شهراً باستخدام نسبة المكافأة/الفائدة الفعلية للعقد على أصل القرض الأولي، وتطبق الغرامات وفق المادة 2.'
  },
  cn: {
    toggleLabel: '启用长期分期模拟（13 – 36 个月）',
    toggleHint: '在下载详情（HTML）时附加 13–36 个月长期分期模拟附件页。',
    rangeLabel: '选择长期期限范围：',
    rangeAll: '全部（13–36个月）',
    rangeUnit: '个月',
    pageHeader: '期限模拟与罚金参考',
    noteTitle: '期限与罚金计算说明:',
    noteBody: '以上模拟表衔接 1–12 个月方案，按合同实际约定的报酬/利息比例及初始本金计算；逾期滞纳金仍依据第二条执行。'
  }
};

export function getLongTenorText(language = 'id') {
  return longTenorTranslations[language] || longTenorTranslations.id;
}

/**
 * Membangun HTML halaman simulasi tenor 13 - 36 bulan
 * dengan class CSS yang sama persis dengan Halaman 3 di DebtManager.jsx
 */
export function buildLongTenorPagesHtml({
  debt,
  rangeKey = '13-24',
  language = 'id',
  c, // t.contract
  t, // translations[language]
  dSym,
  principalVal,
  rewardLabel,
  actualBonusPct,
  samplePenalty1to28,
  samplePenaltyMax,
  isRtl,
  addMonthsSafely,
  formatLocalDateStr,
  buildTenorCardHtml
}) {
  const lt = getLongTenorText(language);

  // Pecah range menjadi batch maksimal 12 kartu per halaman A4 (6 kiri, 6 kanan)
  let startMonth = 13;
  let endMonth = 36;

  if (rangeKey === '13-18') {
    startMonth = 13;
    endMonth = 18;
  } else if (rangeKey === '19-24') {
    startMonth = 19;
    endMonth = 24;
  } else if (rangeKey === '25-30') {
    startMonth = 25;
    endMonth = 30;
  } else if (rangeKey === '31-36') {
    startMonth = 31;
    endMonth = 36;
  } else if (rangeKey === '13-24') {
    startMonth = 13;
    endMonth = 24;
  } else if (rangeKey === '25-36') {
    startMonth = 25;
    endMonth = 36;
  } else {
    startMonth = 13;
    endMonth = 36;
  }

  const allMonths = [];
  for (let m = startMonth; m <= endMonth; m++) {
    allMonths.push(m);
  }

  const pages = [];
  for (let i = 0; i < allMonths.length; i += 12) {
    const chunk = allMonths.slice(i, i + 12);
    const half = Math.ceil(chunk.length / 2);
    const leftMonths = chunk.slice(0, half);
    const rightMonths = chunk.slice(half);

    const leftCards = leftMonths.map(buildTenorCardHtml).join('');
    const rightCards = rightMonths.map(buildTenorCardHtml).join('');

    const chunkStart = chunk[0];
    const chunkEnd = chunk[chunk.length - 1];

    pages.push(`
      <!-- ==================== HALAMAN TAMBAHAN: SIMULASI TENOR ${chunkStart} s.d. ${chunkEnd} BULAN ==================== -->
      <div class="page-sheet page-break" dir="${isRtl ? 'rtl' : 'ltr'}">
        <div class="doc-header" style="margin-bottom: 7px;">
          <span>${lt.pageHeader} (${chunkStart} – ${chunkEnd} ${lt.rangeUnit})</span>
          <span class="badge">${c.page3PrincipalBadge}: ${dSym} ${principalVal.toLocaleString()}</span>
        </div>

        <div class="tenor-two-cols">
          <div class="tenor-col">
            ${leftCards}
          </div>
          <div class="tenor-col">
            ${rightCards}
          </div>
        </div>

        <div class="disclaimer-box" style="margin-bottom: 6px; padding: 5px 8px; font-size: 6.9pt;">
          <strong>${lt.noteTitle}</strong>
          <span>${lt.noteBody} (<strong>${actualBonusPct}%</strong> | <strong>${dSym} ${principalVal.toLocaleString()}</strong>).</span>
        </div>

        <div class="footer">
          <span>${t.footerText} — #${debt.id} (${debt.name})</span>
        </div>
      </div>
    `);
  }

  return pages.join('');
}