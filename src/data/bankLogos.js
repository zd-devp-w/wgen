// src/data/bankLogos.js
// Database 140 Bank / E-Wallet / CC (20 per negara × 7 negara)
// 100% Offline-first (Flat 2D SVG Data URI)

const makeLogo = (code, bg, fg = '#FFFFFF') => {
  const safeCode = String(code || '').toUpperCase();
  const len = safeCode.length;

  // Skala font otomatis biar nama panjang tetap muat rapi di dalam kotak 64x64
  let fontSize = 19;
  if (len >= 8) fontSize = 9.5;
  else if (len === 7) fontSize = 10.5;
  else if (len === 6) fontSize = 11.5;
  else if (len === 5) fontSize = 12.5;
  else if (len === 4) fontSize = 14;
  else if (len === 3) fontSize = 16.5;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <rect width="64" height="64" rx="14" fill="${bg}"/>
    <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="${fg}" font-family="system-ui, -apple-system, sans-serif" font-weight="800" font-size="${fontSize}">${safeCode}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

export const COUNTRY_LABELS = {
  ID: { id: 'Indonesia', jp: 'インドネシア', en: 'Indonesia', ar: 'إندونيسيا', cn: '印度尼西亚' },
  JP: { id: 'Jepang', jp: '日本', en: 'Japan', ar: 'اليابان', cn: '日本' },
  US: { id: 'Amerika Serikat', jp: 'アメリカ', en: 'United States', ar: 'الولايات المتحدة', cn: '美国' },
  CN: { id: 'China', jp: '中国', en: 'China', ar: 'الصين', cn: '中国' },
  KR: { id: 'Korea Selatan', jp: '韓国', en: 'South Korea', ar: 'كوريا الجنوبية', cn: '韩国' },
  SG: { id: 'Singapura', jp: 'シンガポール', en: 'Singapore', ar: 'سنغافورة', cn: '新加坡' },
  MY: { id: 'Malaysia', jp: 'マレーシア', en: 'Malaysia', ar: 'ماليزيا', cn: '马来西亚' },
};

const createEntry = (id, name, country, code, bg, type = 'bank', fg = '#FFFFFF') => ({
  id,
  name,
  country,
  type, // 'bank' | 'ewallet' | 'cc'
  code,
  color: bg,
  logo: makeLogo(code, bg, fg),
});

export const BANK_LOGOS = [
  // ================= 1. INDONESIA (25) =================
  createEntry('id-bca', 'BCA', 'ID', 'BCA', '#00529C'),
  createEntry('id-mandiri', 'Bank Mandiri', 'ID', 'MANDIRI', '#003D79'),
  createEntry('id-bri', 'BRI', 'ID', 'BRI', '#00529B'),
  createEntry('id-bni', 'BNI', 'ID', 'BNI', '#F15A22'),
  createEntry('id-bsi', 'BSI', 'ID', 'BSI', '#00A39D'),
  createEntry('id-btn', 'BTN', 'ID', 'BTN', '#0066B3'),
  createEntry('id-cimb', 'CIMB Niaga', 'ID', 'CIMB', '#ED1C24'),
  createEntry('id-danamon', 'Bank Danamon', 'ID', 'DANAMON', '#F7941D'),
  createEntry('id-permata', 'PermataBank', 'ID', 'PERMATA', '#009E49'),
  createEntry('id-ocbc', 'OCBC Indonesia', 'ID', 'OCBC', '#E60012'),
  createEntry('id-panin', 'PaninBank', 'ID', 'PANIN', '#0033A0'),
  createEntry('id-maybank', 'Maybank ID', 'ID', 'MAYBANK', '#FFC72C', 'bank', '#111827'),
  createEntry('id-mega', 'Bank Mega', 'ID', 'MEGA', '#F37021'),
  createEntry('id-jago', 'Bank Jago', 'ID', 'JAGO', '#6C2BD9'),
  createEntry('id-seabank', 'SeaBank', 'ID', 'SEABANK', '#EE4D2D'),
  createEntry('id-jenius', 'Jenius (BTPN)', 'ID', 'JENIUS', '#00AEEF'),
  createEntry('id-gopay', 'GoPay', 'ID', 'GOPAY', '#00AED6', 'ewallet'),
  createEntry('id-ovo', 'OVO', 'ID', 'OVO', '#4C3494', 'ewallet'),
  createEntry('id-dana', 'DANA', 'ID', 'DANA', '#118EEA', 'ewallet'),
  createEntry('id-shopeepay', 'ShopeePay', 'ID', 'SHOPEE', '#EE4D2D', 'ewallet'),
  // +5 Populer Indonesia
  createEntry('id-linkaja', 'LinkAja', 'ID', 'LINKAJA', '#E82127', 'ewallet'),
  createEntry('id-blu', 'blu by BCA Digital', 'ID', 'BLU', '#00AEEF'),
  createEntry('id-neobank', 'Bank Neo Commerce', 'ID', 'NEO', '#FFD100', 'bank', '#111827'),
  createEntry('id-allo', 'Allo Bank', 'ID', 'ALLO', '#d7e20c'),
  createEntry('id-dbs', 'Digibank (DBS)', 'ID', 'DBS', '#FF3333'),
  createEntry('id-yup', 'Yup', 'ID', 'YUP', '#ec1c53', 'cc'),
  createEntry('id-honest', 'Honest Card', 'ID', 'HONEST', '#641785', 'cc'),
  
  // ================= 2. JEPANG (25) =================
  createEntry('jp-mufg', 'MUFG Bank', 'JP', 'MUFG', '#E60012'),
  createEntry('jp-smbc', 'SMBC (三井住友)', 'JP', 'SMBC', '#004831'),
  createEntry('jp-mizuho', 'Mizuho Bank (みずほ)', 'JP', 'MIZUHO', '#001E62'),
  createEntry('jp-jpbank', 'Japan Post (ゆうちょ)', 'JP', 'JPBANK', '#009944'),
  createEntry('jp-resona', 'Resona Bank (りそな)', 'JP', 'RESONA', '#008A5E'),
  createEntry('jp-rakuten', 'Rakuten Bank (楽天)', 'JP', 'RAKUTEN', '#BF0000'),
  createEntry('jp-sbi', 'SBI Sumishin Net', 'JP', 'SBI', '#003C88'),
  createEntry('jp-paypaybank', 'PayPay Bank', 'JP', 'PPBANK', '#FF0033'),
  createEntry('jp-seven', 'Seven Bank (セブン)', 'JP', 'SEVEN', '#F37021'),
  createEntry('jp-aeon', 'AEON Bank (イオン)', 'JP', 'AEON', '#A61C78'),
  createEntry('jp-shinsei', 'SBI Shinsei (新生)', 'JP', 'SHINSEI', '#005BAC'),
  createEntry('jp-aozora', 'Aozora Bank (あおぞら)', 'JP', 'AOZORA', '#0072BC'),
  createEntry('jp-yokohama', 'Bank of Yokohama', 'JP', 'YOKOHAMA', '#004B97'),
  createEntry('jp-chiba', 'Chiba Bank (ちばぎん)', 'JP', 'CHIBA', '#004098'),
  createEntry('jp-fukuoka', 'Bank of Fukuoka', 'JP', 'FUKUOKA', '#0080C6'),
  createEntry('jp-sony', 'Sony Bank', 'JP', 'SONY', '#111827'),
  createEntry('jp-paypay', 'PayPay', 'JP', 'PAYPAY', '#FF0033', 'ewallet'),
  createEntry('jp-linepay', 'LINE Pay', 'JP', 'LINEPAY', '#06C755', 'ewallet'),
  createEntry('jp-suica', 'Mobile Suica', 'JP', 'SUICA', '#00A650', 'ewallet'),
  createEntry('jp-jcb', 'JCB Card', 'JP', 'JCB', '#0E4C96', 'cc'),
  // +5 Populer Jepang
  createEntry('jp-rakutencard', 'Rakuten Card (楽天カード)', 'JP', 'RCARD', '#BF0000', 'cc'),
  createEntry('jp-epos', 'EPOS Card (エポス)', 'JP', 'EPOS', '#E60012', 'cc'),
  createEntry('jp-pasmo', 'PASMO', 'JP', 'PASMO', '#FF66AA', 'ewallet'),
  createEntry('jp-dbarai', 'd払い (d Barai)', 'JP', 'dBARAI', '#CC0033', 'ewallet'),
  createEntry('jp-aupay', 'au PAY', 'JP', 'auPAY', '#EB5505', 'ewallet'),

  // ================= 3. AMERIKA SERIKAT (25) =================
  createEntry('us-chase', 'JPMorgan Chase', 'US', 'CHASE', '#117ACA'),
  createEntry('us-bofa', 'Bank of America', 'US', 'BOFA', '#E31837'),
  createEntry('us-wells', 'Wells Fargo', 'US', 'WELLS', '#D71E28'),
  createEntry('us-citi', 'Citibank', 'US', 'CITI', '#003B70'),
  createEntry('us-gs', 'Goldman Sachs', 'US', 'GS', '#6BA4B8'),
  createEntry('us-ms', 'Morgan Stanley', 'US', 'MS', '#002F6C'),
  createEntry('us-capone', 'Capital One', 'US', 'CAPONE', '#004977'),
  createEntry('us-usbank', 'U.S. Bank', 'US', 'USBANK', '#0C2074'),
  createEntry('us-pnc', 'PNC Bank', 'US', 'PNC', '#F58025'),
  createEntry('us-td', 'TD Bank', 'US', 'TD', '#008A00'),
  createEntry('us-truist', 'Truist Bank', 'US', 'TRUIST', '#2E1A47'),
  createEntry('us-bny', 'BNY Mellon', 'US', 'BNY', '#005A70'),
  createEntry('us-schwab', 'Charles Schwab', 'US', 'SCHWAB', '#00A0DF'),
  createEntry('us-ally', 'Ally Bank', 'US', 'ALLY', '#650360'),
  createEntry('us-discover', 'Discover', 'US', 'DISCOVER', '#FF6000', 'cc'),
  createEntry('us-amex', 'American Express', 'US', 'AMEX', '#006FCF', 'cc'),
  createEntry('us-visa', 'Visa', 'US', 'VISA', '#1A1F71', 'cc'),
  createEntry('us-mc', 'Mastercard', 'US', 'MASTER', '#EB001B', 'cc'),
  createEntry('us-paypal', 'PayPal', 'US', 'PAYPAL', '#003087', 'ewallet'),
  createEntry('us-venmo', 'Venmo', 'US', 'VENMO', '#008CFF', 'ewallet'),
  // +5 Populer Amerika Serikat
  createEntry('us-cashapp', 'Cash App', 'US', 'CASHAPP', '#00D632', 'ewallet', '#111827'),
  createEntry('us-applepay', 'Apple Pay', 'US', 'APPLE', '#111827', 'ewallet'),
  createEntry('us-zelle', 'Zelle', 'US', 'ZELLE', '#6D1ED4', 'ewallet'),
  createEntry('us-chime', 'Chime', 'US', 'CHIME', '#1EC677', 'bank', '#111827'),
  createEntry('us-sofi', 'SoFi', 'US', 'SOFI', '#00A2C7'),

  // ================= 4. CHINA (25) =================
  createEntry('cn-icbc', 'ICBC (工商银行)', 'CN', 'ICBC', '#C7000B'),
  createEntry('cn-ccb', 'CCB (建设银行)', 'CN', 'CCB', '#003B8F'),
  createEntry('cn-abc', 'ABC (农业银行)', 'CN', 'ABC', '#009174'),
  createEntry('cn-boc', 'BOC (中国银行)', 'CN', 'BOC', '#B81C22'),
  createEntry('cn-bocom', 'BoCom (交通银行)', 'CN', 'BOCOM', '#00367A'),
  createEntry('cn-cmb', 'CMB (招商银行)', 'CN', 'CMB', '#C41230'),
  createEntry('cn-psbc', 'PSBC (邮储银行)', 'CN', 'PSBC', '#007E41'),
  createEntry('cn-spdb', 'SPDB (浦发银行)', 'CN', 'SPDB', '#003366'),
  createEntry('cn-citic', 'CITIC Bank (中信银行)', 'CN', 'CITIC', '#D7000F'),
  createEntry('cn-cib', 'Industrial Bank (兴业)', 'CN', 'CIB', '#00428D'),
  createEntry('cn-cmbc', 'CMBC (民生银行)', 'CN', 'CMBC', '#009944'),
  createEntry('cn-ceb', 'CEB (光大银行)', 'CN', 'CEB', '#6A1B9A'),
  createEntry('cn-pab', 'Ping An Bank (平安)', 'CN', 'PINGAN', '#FF6600'),
  createEntry('cn-hxb', 'Huaxia Bank (华夏银行)', 'CN', 'HUAXIA', '#E60012'),
  createEntry('cn-cgb', 'CGB (广发银行)', 'CN', 'CGB', '#C8102E'),
  createEntry('cn-bob', 'Bank of Beijing', 'CN', 'BOB', '#E60012'),
  createEntry('cn-bos', 'Bank of Shanghai', 'CN', 'BOS', '#004A98'),
  createEntry('cn-alipay', 'Alipay (支付宝)', 'CN', 'ALIPAY', '#1677FF', 'ewallet'),
  createEntry('cn-wechat', 'WeChat Pay (微信支付)', 'CN', 'WECHAT', '#07C160', 'ewallet'),
  createEntry('cn-unionpay', 'UnionPay (银联)', 'CN', 'UNION', '#E21836', 'cc'),
  // +5 Populer China
  createEntry('cn-webank', 'WeBank (微众银行)', 'CN', 'WEBANK', '#0066CC'),
  createEntry('cn-mybank', 'MYbank (网商银行)', 'CN', 'MYBANK', '#00A0E9'),
  createEntry('cn-ecny', 'e-CNY (数字人民币)', 'CN', 'e-CNY', '#D7000F', 'ewallet'),
  createEntry('cn-jdpay', 'JD Pay (京东支付)', 'CN', 'JDPAY', '#E1251B', 'ewallet'),
  createEntry('cn-czbank', 'CZBank (浙商银行)', 'CN', 'CZBANK', '#D9261C'),

  // ================= 5. KOREA SELATAN (25) =================
  createEntry('kr-kb', 'KB Kookmin (국민은행)', 'KR', 'KB', '#FFBC00', 'bank', '#111827'),
  createEntry('kr-shinhan', 'Shinhan Bank (신한)', 'KR', 'SHINHAN', '#0046FF'),
  createEntry('kr-hana', 'Hana Bank (하나은행)', 'KR', 'HANA', '#009591'),
  createEntry('kr-woori', 'Woori Bank (우리은행)', 'KR', 'WOORI', '#0067AC'),
  createEntry('kr-nh', 'NH NongHyup (농협)', 'KR', 'NH', '#009A44'),
  createEntry('kr-ibk', 'IBK Bank (기업은행)', 'KR', 'IBK', '#005BAC'),
  createEntry('kr-kdb', 'KDB Bank (산업은행)', 'KR', 'KDB', '#003F87'),
  createEntry('kr-sc', 'SC First Bank (제일)', 'KR', 'SC', '#0072AA'),
  createEntry('kr-citi', 'Citibank Korea', 'KR', 'CITI', '#003B70'),
  createEntry('kr-kakao', 'KakaoBank (카카오뱅크)', 'KR', 'KAKAO', '#FEE500', 'bank', '#111827'),
  createEntry('kr-toss', 'Toss Bank (토스뱅크)', 'KR', 'TOSS', '#0064FF'),
  createEntry('kr-kbank', 'Kbank (케이뱅크)', 'KR', 'KBANK', '#001E5A'),
  createEntry('kr-busan', 'BNK Busan Bank', 'KR', 'BUSAN', '#D71920'),
  createEntry('kr-daegu', 'iM Bank (구 대구은행)', 'KR', 'iMBANK', '#00C795'),
  createEntry('kr-kyongnam', 'BNK Kyongnam Bank', 'KR', 'KNB', '#C8102E'),
  createEntry('kr-kwangju', 'Kwangju Bank', 'KR', 'KWANGJU', '#0055A5'),
  createEntry('kr-kakaopay', 'KakaoPay', 'KR', 'KPAY', '#FFEB00', 'ewallet', '#111827'),
  createEntry('kr-naverpay', 'Naver Pay', 'KR', 'NAVER', '#03C75A', 'ewallet'),
  createEntry('kr-samsungpay', 'Samsung Pay', 'KR', 'SAMSUNG', '#1428A0', 'ewallet'),
  createEntry('kr-hyundaicard', 'Hyundai Card', 'KR', 'HYUNDAI', '#111827', 'cc'),
  // +5 Populer Korea Selatan
  createEntry('kr-tosspay', 'Toss Pay', 'KR', 'TOSSPAY', '#0064FF', 'ewallet'),
  createEntry('kr-payco', 'PAYCO', 'KR', 'PAYCO', '#FA2828', 'ewallet'),
  createEntry('kr-shinhancard', 'Shinhan Card (신한카드)', 'KR', 'SCARD', '#0046FF', 'cc'),
  createEntry('kr-samsungcard', 'Samsung Card (삼성카드)', 'KR', 'SSCARD', '#1428A0', 'cc'),
  createEntry('kr-lottecard', 'Lotte Card (롯데카드)', 'KR', 'LOTTE', '#ED1C24', 'cc'),

  // ================= 6. SINGAPURA (25) =================
  createEntry('sg-dbs', 'DBS Bank', 'SG', 'DBS', '#FF3333'),
  createEntry('sg-posb', 'POSB', 'SG', 'POSB', '#0070B8'),
  createEntry('sg-ocbc', 'OCBC Bank', 'SG', 'OCBC', '#E60012'),
  createEntry('sg-uob', 'UOB', 'SG', 'UOB', '#00377B'),
  createEntry('sg-hsbc', 'HSBC Singapore', 'SG', 'HSBC', '#DB0011'),
  createEntry('sg-sc', 'Standard Chartered SG', 'SG', 'SC', '#0072AA'),
  createEntry('sg-citi', 'Citibank SG', 'SG', 'CITI', '#003B70'),
  createEntry('sg-maybank', 'Maybank SG', 'SG', 'MAYBANK', '#FFC72C', 'bank', '#111827'),
  createEntry('sg-cimb', 'CIMB SG', 'SG', 'CIMB', '#ED1C24'),
  createEntry('sg-rhb', 'RHB SG', 'SG', 'RHB', '#0067B1'),
  createEntry('sg-hlf', 'Hong Leong Finance', 'SG', 'HLF', '#0033A0'),
  createEntry('sg-boc', 'BOC Singapore', 'SG', 'BOC', '#B81C22'),
  createEntry('sg-icbc', 'ICBC Singapore', 'SG', 'ICBC', '#C7000B'),
  createEntry('sg-gxs', 'GXS Bank', 'SG', 'GXS', '#6E3AFF'),
  createEntry('sg-maribank', 'MariBank', 'SG', 'MARI', '#FF5722'),
  createEntry('sg-trust', 'Trust Bank', 'SG', 'TRUST', '#0066FF'),
  createEntry('sg-paylah', 'DBS PayLah!', 'SG', 'PAYLAH', '#E60012', 'ewallet'),
  createEntry('sg-grabpay', 'GrabPay SG', 'SG', 'GRABPAY', '#00B14F', 'ewallet'),
  createEntry('sg-paynow', 'PayNow', 'SG', 'PAYNOW', '#7C2B83', 'ewallet'),
  createEntry('sg-wise', 'Wise SG', 'SG', 'WISE', '#9FE870', 'ewallet', '#163300'),
  // +5 Populer Singapura
  createEntry('sg-revolut', 'Revolut SG', 'SG', 'REVOLUT', '#191C1F', 'ewallet'),
  createEntry('sg-youtrip', 'YouTrip', 'SG', 'YOUTRIP', '#5B2D90', 'ewallet'),
  createEntry('sg-shopeepay', 'ShopeePay SG', 'SG', 'SHOPEE', '#EE4D2D', 'ewallet'),
  createEntry('sg-dash', 'Singtel Dash', 'SG', 'DASH', '#E2001A', 'ewallet'),
  createEntry('sg-amex', 'Amex Singapore', 'SG', 'AMEX', '#006FCF', 'cc'),

  // ================= 7. MALAYSIA (25) =================
  createEntry('my-maybank', 'Maybank', 'MY', 'MAYBANK', '#FFC72C', 'bank', '#111827'),
  createEntry('my-cimb', 'CIMB Bank', 'MY', 'CIMB', '#ED1C24'),
  createEntry('my-public', 'Public Bank', 'MY', 'PUBLIC', '#D91C24'),
  createEntry('my-rhb', 'RHB Bank', 'MY', 'RHB', '#0067B1'),
  createEntry('my-hlb', 'Hong Leong Bank', 'MY', 'HLB', '#0033A0'),
  createEntry('my-ambank', 'AmBank', 'MY', 'AMBANK', '#E31837'),
  createEntry('my-bankislam', 'Bank Islam', 'MY', 'ISLAM', '#B5121B'),
  createEntry('my-bankrakyat', 'Bank Rakyat', 'MY', 'RAKYAT', '#005BAC'),
  createEntry('my-bsn', 'BSN', 'MY', 'BSN', '#00A896'),
  createEntry('my-affin', 'Affin Bank', 'MY', 'AFFIN', '#003087'),
  createEntry('my-alliance', 'Alliance Bank', 'MY', 'ALLIANCE', '#0055A5'),
  createEntry('my-muamalat', 'Bank Muamalat', 'MY', 'MUAMALAT', '#F58220'),
  createEntry('my-hsbc', 'HSBC Malaysia', 'MY', 'HSBC', '#DB0011'),
  createEntry('my-ocbc', 'OCBC Malaysia', 'MY', 'OCBC', '#E60012'),
  createEntry('my-uob', 'UOB Malaysia', 'MY', 'UOB', '#00377B'),
  createEntry('my-sc', 'Standard Chartered MY', 'MY', 'SC', '#0072AA'),
  createEntry('my-gxbank', 'GXBank', 'MY', 'GXBANK', '#5E2CED'),
  createEntry('my-tng', 'Touch \'n Go eWallet', 'MY', 'TNG', '#005ABB', 'ewallet'),
  createEntry('my-grabpay', 'GrabPay MY', 'MY', 'GRABPAY', '#00B14F', 'ewallet'),
  createEntry('my-boost', 'Boost eWallet', 'MY', 'BOOST', '#EE2E24', 'ewallet'),
  // +5 Populer Malaysia
  createEntry('my-mae', 'MAE by Maybank', 'MY', 'MAE', '#FFC72C', 'ewallet', '#111827'),
  createEntry('my-shopeepay', 'ShopeePay MY', 'MY', 'SHOPEE', '#EE4D2D', 'ewallet'),
  createEntry('my-setel', 'Setel', 'MY', 'SETEL', '#00A19C', 'ewallet'),
  createEntry('my-bigpay', 'BigPay', 'MY', 'BIGPAY', '#0066FF', 'ewallet'),
  createEntry('my-aeonbank', 'AEON Bank MY', 'MY', 'AEON', '#A61C78'),
];
export const getBankById = (id) => BANK_LOGOS.find((b) => b.id === id) || null;