// Metne sadakat ölçümü: EN kaynak <-> TR çeviri, sayfa sayfa.
// Ölçütler: diyalog satırı sayısı, Rusça {…} blokları, özel adlar, sayılar,
// uzunluk oranı ve paragraf oranı (yapısal sadakat göstergeleri).
// node scripts/qc/fidelity.js [--vol 4] [--top 8] [--md]
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const PAIRS = {
  '4': ['data/source.json', 'data/paragraphs_final.json'],
  '4.5': ['data45/source.json', 'data45/paragraphs_final.json'],
  '5': ['data5/source.json', 'data5/paragraphs_final.json'],
  '6': ['data6/source.json', 'data6/paragraphs_final.json'],
  '7': ['data7/source.json', 'data7/paragraphs_final.json'],
  '8': ['data8/source.json', 'data8/paragraphs_final.json'],
  '9': ['data9/source.json', 'data9/paragraphs_final.json'],
  '9.5': ['data95/source.json', 'data95/paragraphs_final.json'],
  '10': ['data10/source.json', 'data10/paragraphs_final.json'],
  '11': ['data11/source.json', 'data11/paragraphs_final.json'],
  '12': ['data12/source.json', 'data12/paragraphs_final.json'],
};

const NAMES = [
  'Alya', 'Alisa', 'Masachika', 'Yuki', 'Ayano', 'Maria', 'Sayaka', 'Nonoa',
  'Chisaki', 'Touya', 'Masha', 'Takeshi', 'Kenzaki', 'Suou', 'Kuze', 'Yumi',
  'Kinjou', 'Sarashina', 'Miyamae', 'Kimishima', 'Elena', 'Hikaru', 'Rir',
  'Kyotarou', 'Roshidere',
];
// TR metinde geçebilecek karşılıklar
const VARIANTS = {
  Chisaki: ['Chisaki', 'Çisaki'],
  Masha: ['Masha', 'Maşa'],
  Touya: ['Touya', 'Toya'],
  Kyotarou: ['Kyotarou', 'Kyotaro'],
  Roshidere: ['Roshidere'],
};

const args = process.argv.slice(2);
const only = args.includes('--vol') ? args[args.indexOf('--vol') + 1] : null;
const topN = args.includes('--top') ? Number(args[args.indexOf('--top') + 1]) : 6;
const md = args.includes('--md');

function unwrapEN(t) {
  return String(t || '')
    .replace(/Page\s+\d+\s*Goldenagato[^\n]*/giu, ' ')
    .replace(/Goldenagato\s*\|\s*mp4directs\.\s*com/giu, ' ')
    .replace(/-\n/g, '')
    .replace(/\n(?!\n)/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

// OCR çöp satırlarını (sembol yığını, yarım kelimeler) ayıklar; kısa replikleri ve {…} fısıltılarını korur.
function cleanLines(t) {
  return String(t)
    .split(/\n+/)
    .filter((line) => {
      const s = line.trim();
      if (!s) return false;
      const toks = s.split(/\s+/).filter(Boolean);
      const letters = (s.match(/[\p{L}]/gu) || []).length;
      const symbols = (s.match(/[^\p{L}\p{N}\s.,!?;:'"’”‘“(){}\[\]\/~—–…『』「」【】♪]/gu) || []).length;
      const isDlgOrWhisper = /[\u201c\u201d"\u2018\u2019『』「」{}【】]/u.test(s);
      if (toks.length < 4) {
        return isDlgOrWhisper && (letters >= 1 || /[?!…]/u.test(s)) && symbols / s.length <= 0.35;
      }
      if (letters / s.length < 0.55) return false;
      if (symbols / s.length > 0.15) return false;
      const short = toks.filter((w) => w.length <= 2).length / toks.length;
      return short < 0.4;
    })
    .join('\n');
}

function trText(page) {
  const e = page;
  const arr = Array.isArray(e) ? e : (e && (e.p || e.paragraphs)) || [];
  return arr.filter((t) => !String(t).startsWith('ÇN:')).map(String).join('\n');
}

function words(t) {
  return t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

// En dış (depth 1) tırnak yayılımlarını sayar; iç içe alıntılar tek sayılır.
function spanCount(text, open = '“', close = '”') {
  let depth = 0;
  let count = 0;
  for (const ch of String(text)) {
    if (ch === open) {
      if (open === close) {
        // aynı karakter: çift/tek olarak ilerle
        depth = depth ? 0 : 1;
        if (depth === 1) count++;
        continue;
      }
      if (depth === 0) count++;
      depth++;
    } else if (ch === close && depth > 0) {
      depth--;
    }
  }
  return count;
}

const SOURCE_WATERMARK_PAGE_RE =
  /(?:^(?:About\s+the\s+Translators|Fan\s+Translator['’]?s?\s+Note|References|Translation\s+Notes?)\b|TLed\s+and\s+Edited\s+by\s*:\s*NaCl|I['’]m\s+NaCl,\s+one\s+of\s+the\s+fan\s+translators|Translation\s*,\s*(?:EPUB|PDF)\s*:\s*NaCl|solely\s+non-profit|do\s+not\s+reupload|reprint\s+or\s+resell|ad-link\s+shorteners|other\s+series\s+we\s+fan\s+translate|fandom\s+discord|KADOKAWA\s+CORPORATION|All\s+rights\s+reserved)/imu;

function isWatermarkSourcePage(rawText) {
  return SOURCE_WATERMARK_PAGE_RE.test(String(rawText || ''));
}

function stripNonStoryLines(t) {
  return String(t || '')
    .split(/\n+/)
    .filter((ln) => {
      const s = ln.trim();
      if (!s) return false;
      if (/^\[\d+\]\s*:/.test(s) || /^(?:TN|T\/N|TL\s*Note)\s*:/i.test(s)) return false;
      if (/^(?:HEMERE|HMERE)\s+TIS\s+S+/i.test(s) || /^MMLC\s+S+/i.test(s)) return false;
      // Çok kelimeli illüstrasyon çizgisi OCR çöp satırlarını ele (kısa replikleri koru)
      const toks = s.split(/\s+/).filter(Boolean);
      const weirdSymbols = (s.match(/[\\/|<>+=@^_§«»]/g) || []).length;
      const unmatchedParen = (s.match(/\(/g) || []).length !== (s.match(/\)/g) || []).length;
      const letters = (s.match(/[\p{L}]/gu) || []).length;
      if (toks.length >= 4 && (weirdSymbols >= 2 || (unmatchedParen && letters / s.length < 0.55))) {
        return false;
      }
      return true;
    })
    .join('\n\n');
}

function countPairedSingleQuotes(text) {
  const normalized = String(text || '').replace(
    /\u2018(?=(?:cause|em|kay|til|bout|tis|twas|scuse)\b)/giu,
    '\u2019'
  );
  return (normalized.match(/\u2018[^\u2018\u2019\n]{1,280}\u2019/gu) || []).length;
}

const TR_ONES = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'];
const TR_TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];

function turkishCardinalParts(num) {
  if (!Number.isInteger(num) || num < 0 || num > 9999) return null;
  if (num === 0) return ['sıfır'];
  const parts = [];
  const thousands = Math.floor(num / 1000);
  const hundreds = Math.floor((num % 1000) / 100);
  const tens = Math.floor((num % 100) / 10);
  const ones = num % 10;
  if (thousands > 0) {
    if (thousands > 1) parts.push(TR_ONES[thousands]);
    parts.push('bin');
  }
  if (hundreds > 0) {
    if (hundreds > 1) parts.push(TR_ONES[hundreds]);
    parts.push('yüz');
  }
  if (tens > 0) parts.push(TR_TENS[tens]);
  if (ones > 0) parts.push(TR_ONES[ones]);
  return parts;
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasTurkishNumberMatch(trTextRaw, numStr) {
  const tr = String(trTextRaw || '');
  if (tr.includes(numStr)) return true;
  const n = Number(numStr);
  if (!Number.isInteger(n) || n < 0 || n > 9999) return false;
  const lower = tr.toLocaleLowerCase('tr');

  // Özel tekil/sıra/kesir/saat karşılıkları
  if (n === 1 && /(?<!\p{L})(?:bir|ilk|tek|yarım|buçuk)(?:inci|er|i|isi|de|den|lik|li)?(?!\p{L})/u.test(lower)) {
    return true;
  }
  if (n === 2 && /(?<!\p{L})(?:iki|çift)\p{L}*(?!\p{L})/u.test(lower)) return true;
  if (n === 4 && /(?<!\p{L})(?:dört|dörd)\p{L}*(?!\p{L})/u.test(lower)) return true;
  if (n === 30 && /(?<!\p{L})yarım\s+saat/u.test(lower)) return true;
  if (n >= 1 && n <= 11 && tr.includes(String(n + 12))) return true;

  const parts = turkishCardinalParts(n);
  if (!parts || parts.length === 0) return false;

  const last = parts[parts.length - 1];
  const lastAlternates = last === 'dört' ? '(?:dört|dörd)' : escapeRegExp(last);
  const prefix = parts.slice(0, -1).map(escapeRegExp);
  const joinedPattern = [...prefix, lastAlternates].join('\\s*');

  // "on" ve "üç" gibi kısa tekil köklerde yanlış pozitifleri önlemek için kontrollü ek sınırı
  if (parts.length === 1 && last.length <= 2) {
    const shortSuffixRe = new RegExp(
      `(?<!\\p{L})${lastAlternates}(?:uncu|üncü|larca|lerce|lar|ler|ar|er|da|de|dan|den|ta|te|tan|ten|u|ü|un|ün|a|e|luk|lük|lu|lü)?(?!\\p{L})`,
      'u'
    );
    return shortSuffixRe.test(lower);
  }

  const compoundRe = new RegExp(`(?<!\\p{L})${joinedPattern}\\p{L}*`, 'u');
  return compoundRe.test(lower);
}

function isEllipsisOnlyParagraph(text) {
  const s = String(text || '').trim();
  if (!s || s.startsWith('ÇN:')) return false;
  return /(?:\.{2,}|…)/.test(s) && !/[\p{L}\p{N}]/u.test(s);
}

function isBareEllipsisParagraph(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  return /^(?:…|\.{2,})+$/.test(s);
}

const EN_QUOTED_ELLIPSIS_RE = /[“"「『]+\s*(?:…|\.{2,})+[?!….\s]*[”"」』]+/gu;

function countSourceEllipsisStats(enRaw) {
  const lines = stripNonStoryLines(enRaw).split(/\n+/);
  let bare = 0;
  let total = 0;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (isEllipsisOnlyParagraph(line)) {
      total++;
      if (isBareEllipsisParagraph(line)) bare++;
      continue;
    }
    const quoted = line.match(EN_QUOTED_ELLIPSIS_RE);
    if (quoted) total += quoted.length;
  }
  return { bare, total };
}

function scorePage(enRaw, trRaw) {
  // Çevirmen notları ve OCR çöp/dipnot satırları sadakat hesabına girmez.
  const enWithoutHeading = String(enRaw || '').replace(
    /^\s*(?:Chapter|Bölüm|Prologue|Epilogue)\s+[^\n]+/imu,
    ' '
  );
  const enStory = stripNonStoryLines(enRaw);
  const enStoryNoHeading = stripNonStoryLines(enWithoutHeading);
  const en = unwrapEN(enRaw)
    .replace(/\(TN:[\s\S]*?\)/giu, ' ')
    .replace(/\(TN:[\s\S]*$/giu, ' ')
    .replace(/\s*\[\d+\]\s*:\s+[^\n]+$/gu, ' ');
  const tr = String(trRaw || '').replace(/\{[^}]*\}/gu, (m) => m);
  const notes = [];

  const enTranslationGlosses =
    (en.match(/\bThis translates to\s+[\u201c"][^\u201d"\n]{1,120}[\u201d"]/giu) || []).length;

  // Diyalog sayısı: eksik replik tırnağında (enDlg > trDlg) tolerans sıfırdır.
  // Ev stilinde Kiril alfabesindeki Rusça replikler (“Благодаря…”) ve “This translates to ‘…’”
  // dipnotları TR'de tırnak yerine {…} süslü parantezle verildiğinden tırnak hesabından düşülür.
  const enForQuotes = unwrapEN(enStory)
    .replace(/\(TN:[\s\S]*?\)/giu, ' ')
    .replace(/\(TN:[\s\S]*$/giu, ' ')
    .replace(/\s*\[\d+\]\s*:\s+[^\n]+$/gu, ' ')
    .replace(/[\u201c"][^\u201d"\n]*[\u0400-\u04FF][^\u201d"\n]*[\u201d"]/gu, ' ')
    .replace(/\bThis translates to\s+[\u201c"][^\u201d"\n]{1,120}[\u201d"]\.?/giu, ' ')
    .replace(/([—–~\-])\u201c(?=\s|$|[.,!?…)~\]])/gu, '$1\u201d');
  const enQ = enForQuotes.replace(/[\u201c\u201d"\u2018\u2019]{2,}/gu, (m) => m[0]);
  const trQ = tr.replace(/[\u201c\u201d]{2,}/gu, (m) => m[0]);
  const enSingles = countPairedSingleQuotes(enQ);
  const enDlg = Math.max(
    (enQ.match(/\u201c/gu) || []).length + enSingles,
    Math.round((enQ.match(/"/gu) || []).length / 2) + enSingles,
    (enQ.match(/『/gu) || []).length,
    (enQ.match(/「/gu) || []).length
  );
  // TR'de iç içe alıntılar eşleşmiş kıvrık tek tırnakla (‘…’) verildiği için onlar da sayılır.
  const trDlg =
    (trQ.match(/\u201c/gu) || []).length + countPairedSingleQuotes(trQ);
  const dlgLoss = Math.max(0, enDlg - trDlg);
  const dlgExcess = Math.max(0, trDlg - enDlg - 3);
  const dlgDelta = dlgLoss + dlgExcess;

  const enRu = Math.max(
    (en.match(/\{[^}]{1,200}\}/gu) || []).length,
    (en.match(/【[^】]{1,200}】/gu) || []).length,
    (en.match(/\{/gu) || []).length,
    // Kaynakta süslü parantez yoksa Kiril alfabesindeki uzun bloklar veya fısıltı çeviri notu sayılır
    (en.match(/[\u0400-\u04FF][\u0400-\u04FFaaceopxyABCEHKMOPTXY\s,.!?\u2026-]{7,}/gu) || []).length,
    enTranslationGlosses
  );
  const trRu = (tr.match(/\{[^}]{1,200}\}/gu) || []).length;
  // Eksik {…} Rusça fısıltısında (trRu < enRu) tolerans sıfırdır; fazladan {…} (ev stili) kusur sayılmaz.
  const ruDelta = Math.max(0, enRu - trRu);

  const enBodyForNames = unwrapEN(enStoryNoHeading)
    .replace(/\(TN:[\s\S]*?\)/giu, ' ')
    .replace(/\(TN:[\s\S]*$/giu, ' ')
    .replace(/\s*\[\d+\]\s*:\s+[^\n]+$/gu, ' ');
  const enNames = NAMES.filter((n) => new RegExp(`\\b${n}`, 'u').test(enBodyForNames));
  const missingNames = enNames.filter((n) => {
    const forms = VARIANTS[n] || [n];
    return !forms.some((f) => new RegExp(f, 'u').test(tr));
  });

  // PDF satır kırmalarını (hard-wrap) birleştirdikten sonra temizle ki 1-3 kelimelik satır sonları düşmesin.
  const enUnwrappedStory = unwrapEN(enStory)
    .replace(/\(TN:[\s\S]*?\)/giu, ' ')
    .replace(/\(TN:[\s\S]*$/giu, ' ')
    .replace(/\s*\[\d+\]\s*:\s+[^\n]+$/gu, ' ');
  const enClean = cleanLines(enUnwrappedStory) || cleanLines(en) || en;
  // "Chapter 8" / "Page 74" gibi başlık sayıları ve "1'll" gibi OCR rakam-harf kaymaları sayı sayılmaz.
  const enBody = enWithoutHeading
    .replace(/\b(?:Chapter|Page|Volume|Bölüm|Sayfa)\s+\d{1,4}/giu, ' ')
    .replace(/\(\d{1,2}\)/gu, ' ')
    .replace(/\b1['’](?:ll|m|d|ve)\b/giu, ' ');
  const enNums = [...new Set((enBody.match(/\b\d{1,4}\b/g) || []))].filter((n) =>
    enClean.includes(n)
  );
  const missingNums = enNums.filter((n) => !hasTurkishNumberMatch(tr, n));

  const ew = words(enClean);
  const tw = words(tr);
  if (ew > 0 && tw === 0) {
    return {
      score: 0,
      notes: ['TR metin boş'],
      ratio: 0,
      enDlg,
      trDlg,
      enRu,
      trRu,
      ruDelta,
      ew,
      tw,
    };
  }
  const ratio = ew ? tw / ew : 1;

  const enParas = unwrapEN(enStory).split(/\n{2,}/).filter(Boolean).length;
  const trLines = tr.split('\n').filter((s) => s.trim());
  const trParas = trLines.length;
  const paraRatio = enParas ? trParas / enParas : 1;

  const enEllStats = countSourceEllipsisStats(enRaw);
  let trBareEll = 0;
  let trEll = 0;
  for (const line of trLines) {
    if (isEllipsisOnlyParagraph(line)) {
      trEll++;
      if (isBareEllipsisParagraph(line)) trBareEll++;
    }
  }
  const excessEll = Math.max(0, trBareEll - enEllStats.bare) + Math.max(0, trEll - trBareEll - Math.max(0, enEllStats.total - enEllStats.bare));

  let s = 100;
  s -= Math.min(48, dlgLoss * 12 + dlgExcess * 8);
  s -= Math.min(40, ruDelta * 20);
  s -= Math.min(30, missingNames.length * 6);
  s -= Math.min(12, missingNums.length * 4);
  s -= Math.min(30, excessEll * 15);
  // Sondan eklemeli (aglütinatif) Türkçe kelime oranı kalibrasyonu
  if (ratio < 0.4 || ratio > 2.1) s -= 30;
  else if (ratio < 0.5 || ratio > 1.85) s -= 15;
  else if (ratio < 0.58 || ratio > 1.65) s -= 6;
  // Paragraf oranı yalnızca kaynakta gerçek paragraf yapısı varsa anlamlıdır.
  if (enParas >= 3 && (paraRatio < 0.25 || paraRatio > 4)) s -= 10;

  if (dlgLoss) notes.push(`diyalog -${dlgLoss}`);
  else if (dlgExcess) notes.push(`diyalog +${dlgExcess}`);
  if (ruDelta) notes.push(`rusça -${ruDelta}`);
  if (missingNames.length) notes.push(`ad yok: ${missingNames.join('/')}`);
  if (missingNums.length) notes.push(`sayı yok: ${missingNums.join('/')}`);
  if (excessEll) notes.push(`kaynaksız üç nokta +${excessEll}`);
  if (ratio < 0.58) notes.push(`kısa x${ratio.toFixed(2)}`);
  if (ratio > 1.65) notes.push(`uzun x${ratio.toFixed(2)}`);

  return {
    score: Math.max(0, Math.round(s)),
    notes,
    ratio,
    enDlg,
    trDlg,
    enRu,
    trRu,
    ruDelta,
    enEll: enEllStats.total,
    trEll,
    excessEll,
    ew,
    tw,
  };
}

function normalizeSourcePageMap(sourceData) {
  const map = new Map();
  if (!sourceData) return map;
  const list = Array.isArray(sourceData)
    ? sourceData
    : Array.isArray(sourceData.pages)
      ? sourceData.pages
      : null;
  if (list) {
    list.forEach((entry, idx) => {
      if (typeof entry === 'string') {
        map.set(String(idx + 1), entry);
      } else if (entry && typeof entry === 'object') {
        const p = entry.page !== undefined ? String(entry.page) : String(idx + 1);
        map.set(p, String(entry.text || ''));
      }
    });
    return map;
  }
  if (typeof sourceData === 'object') {
    for (const [k, v] of Object.entries(sourceData)) {
      if (typeof v === 'string') {
        map.set(String(k), v);
      } else if (v && typeof v === 'object') {
        const p = v.page !== undefined ? String(v.page) : String(k);
        map.set(p, String(v.text || ''));
      }
    }
  }
  return map;
}

function normalizeTrDuplicateText(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.startsWith('ÇN:')) return '';
  return raw
    .replace(/[\u201c\u201d\u2018\u2019"'{}()\[\]….,!?;:—–~\-♪☆♡⋆⋅《》【】]/gu, ' ')
    .toLocaleLowerCase('tr')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeEnDuplicateText(text) {
  return String(text || '')
    .replace(/(?<=\p{L})['’](?=\p{L})/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasEnglishRepetitionBacking(enWindowRaw, trWordCount) {
  const cleaned = unwrapEN(stripNonStoryLines(enWindowRaw))
    .replace(/\(TN:[\s\S]*?\)/giu, ' ')
    .replace(/\(TN:[\s\S]*$/giu, ' ')
    .replace(/\s*\[\d+\]\s*:\s+[^\n]+$/gu, ' ')
    .trim();
  if (!cleaned) return false;

  // 1. Kısa replikler / fısıltılar için kaynakta yinelenen tırnak veya {…} ifadesi var mı?
  if (trWordCount <= 4) {
    const spans = [
      ...(cleaned.match(/[\u201c"][^\u201d"\n]{1,140}[\u201d"]/gu) || []),
      ...(cleaned.match(/\{[^}\n]{1,140}\}/gu) || []),
    ];
    const seenQuotes = new Set();
    for (const sp of spans) {
      const nq = normalizeEnDuplicateText(sp);
      if (nq.length < 3) continue;
      if (seenQuotes.has(nq)) return true;
      seenQuotes.add(nq);
    }
  }

  // 2. Kaynak pencerede yinelenen tam cümle / yan cümle (>= 3 kelime) var mı?
  const clauses = cleaned.split(/[\n.!?…\u201c\u201d"{}]+/u);
  const seenClauses = new Set();
  for (const cl of clauses) {
    const nc = normalizeEnDuplicateText(cl);
    if (!nc) continue;
    const wc = nc.split(' ').filter(Boolean).length;
    if (wc < 3) continue;
    if (seenClauses.has(nc)) return true;
    seenClauses.add(nc);
  }

  // 3. Kaynak pencerede örtüşmeyen en az 4-5 kelimelik yinelenen n-gram var mı?
  const enNorm = normalizeEnDuplicateText(cleaned);
  const enWords = enNorm ? enNorm.split(' ').filter(Boolean) : [];
  const k = Math.max(4, Math.min(5, trWordCount));
  if (enWords.length >= k * 2) {
    const firstPos = new Map();
    for (let i = 0; i <= enWords.length - k; i++) {
      const gram = enWords.slice(i, i + k).join(' ');
      const prev = firstPos.get(gram);
      if (prev !== undefined) {
        if (i - prev >= k) return true;
      } else {
        firstPos.set(gram, i);
      }
    }
  }

  return false;
}

function findUnbackedDuplicateParagraphs(sourceData, trData, opts = {}) {
  const maxPageGap = opts.maxPageGap ?? 2;
  const minWords = opts.minWords ?? 3;
  const srcMap = normalizeSourcePageMap(sourceData);
  const issues = [];
  if (!trData || typeof trData !== 'object') return issues;

  const pageNums = Object.keys(trData)
    .filter((k) => /^\d+$/.test(k))
    .map(Number)
    .sort((a, b) => a - b);

  const entriesByPage = new Map();
  for (const p of pageNums) {
    const rawPage = trData[String(p)];
    const arr = Array.isArray(rawPage)
      ? rawPage
      : (rawPage && (rawPage.p || rawPage.paragraphs)) || [];
    const items = [];
    arr.forEach((rawText, idx) => {
      const norm = normalizeTrDuplicateText(rawText);
      if (!norm) return;
      const wCount = norm.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
      if (wCount < minWords) return;
      items.push({ page: p, index: idx, key: `${p}.${idx}`, raw: String(rawText), norm, wCount });
    });
    entriesByPage.set(p, items);
  }

  const flaggedSecondKeys = new Set();
  for (let a = 0; a < pageNums.length; a++) {
    const pA = pageNums[a];
    const itemsA = entriesByPage.get(pA) || [];
    for (let b = a; b < pageNums.length; b++) {
      const pB = pageNums[b];
      if (pB - pA > maxPageGap) break;
      const itemsB = entriesByPage.get(pB) || [];
      for (let i = 0; i < itemsA.length; i++) {
        const itemA = itemsA[i];
        const startJ = pA === pB ? i + 1 : 0;
        for (let j = startJ; j < itemsB.length; j++) {
          const itemB = itemsB[j];
          if (itemA.norm !== itemB.norm) continue;
          if (flaggedSecondKeys.has(itemB.key)) continue;

          const enParts = [];
          for (let p = pA; p <= pB; p++) {
            if (srcMap.has(String(p))) enParts.push(srcMap.get(String(p)));
          }
          const enWindow = enParts.join('\n\n');
          if (!hasEnglishRepetitionBacking(enWindow, itemA.wCount)) {
            flaggedSecondKeys.add(itemB.key);
            issues.push({
              firstKey: itemA.key,
              secondKey: itemB.key,
              pageA: pA,
              pageB: pB,
              indexA: itemA.index,
              indexB: itemB.index,
              text: itemB.raw,
            });
          }
        }
      }
    }
  }

  return issues;
}

function findSourceAbsentEllipses(sourceData, trData) {
  const srcMap = normalizeSourcePageMap(sourceData);
  const issues = [];
  if (!trData || typeof trData !== 'object') return issues;

  const pageNums = Object.keys(trData)
    .filter((k) => /^\d+$/.test(k))
    .map(Number)
    .sort((a, b) => a - b);

  for (const p of pageNums) {
    const rawPage = trData[String(p)];
    const arr = Array.isArray(rawPage)
      ? rawPage
      : (rawPage && (rawPage.p || rawPage.paragraphs)) || [];
    if (!arr.length) continue;

    const bareItems = [];
    const quotedItems = [];
    for (let idx = 0; idx < arr.length; idx++) {
      const rawText = String(arr[idx] || '');
      if (!isEllipsisOnlyParagraph(rawText)) continue;
      const entry = { page: p, index: idx, key: `${p}.${idx}`, text: rawText.trim() };
      if (isBareEllipsisParagraph(rawText)) bareItems.push(entry);
      else quotedItems.push(entry);
    }
    if (!bareItems.length && !quotedItems.length) continue;

    const enRaw = srcMap.get(String(p)) || '';
    const enStats = countSourceEllipsisStats(enRaw);
    const enQuoted = Math.max(0, enStats.total - enStats.bare);

    if (bareItems.length > enStats.bare) {
      const excessBare = bareItems.slice(enStats.bare);
      for (const item of excessBare) {
        issues.push({
          ...item,
          kind: 'bare',
          enCount: enStats.bare,
          trCount: bareItems.length,
        });
      }
    }
    if (quotedItems.length > enQuoted) {
      const excessQuoted = quotedItems.slice(enQuoted);
      for (const item of excessQuoted) {
        issues.push({
          ...item,
          kind: 'quoted',
          enCount: enQuoted,
          trCount: quotedItems.length,
        });
      }
    }
  }

  return issues;
}

const SCENE_DIVIDER_ONLY_RE = /^[◇⋆☆*\-—─=⋅\s]+$/u;
const HEADING_START_RE =
  /^(?:Chapter|Prologue|Epilogue|Interlude|Afterword|Side Story|Short Story|Bölüm|Önsöz|Sonsöz|Ara Bölüm|Ek Hikâye|Kısa Hikâye)\b/i;
const CN_PREFIX_RE = /^\s*\(?ÇN\s*:/iu;

// Kapsam dışı ciltlerde (4, 4.5, 5, 8, 9, 10) önceden var olan bilinen sayfa bölünmesi istisnaları.
// Cilt 6, 7, 9.5, 11 ve 12 için sıfır istisna uygulanır; yeni hiçbir regresyona izin verilmez.
const KNOWN_CROSS_PAGE_SPLIT_EXCEPTIONS = {
  '4': new Set([
    '23.15->24.0',
    '29.12->30.0',
    '47.7->48.0',
    '49.15->50.0',
    '62.6->63.0',
    '72.4->73.0',
    '121.7->122.0',
    '140.13->141.0',
    '224.11->225.0',
    '265.10->266.0',
    '274.6->275.0',
  ]),
  '4.5': new Set([
    '18.7->19.0',
    '20.5->21.0',
    '25.7->26.0',
    '41.10->42.0',
    '50.4->51.0',
    '53.3->54.0',
    '58.8->59.0',
    '60.9->61.0',
    '72.8->73.0',
    '86.10->87.0',
    '94.8->95.0',
    '109.9->110.0',
    '126.7->127.0',
    '134.10->135.0',
    '135.6->136.0',
    '139.7->140.0',
    '142.7->143.0',
    '148.9->149.0',
    '234.10->235.0',
    '247.7->248.0',
    '279.11->280.0',
    '299.6->300.0',
    '301.11->302.0',
    '311.9->312.0',
    '325.12->326.0',
  ]),
  '5': new Set([
    '9.10->10.0',
    '29.14->30.0',
    '71.18->72.0',
    '86.13->87.0',
    '98.11->99.0',
    '111.16->112.0',
    '209.8->210.0',
    '227.9->228.0',
    '230.7->231.0',
    '233.9->234.0',
    '245.10->246.0',
    '253.2->254.0',
  ]),
  '8': new Set([
    '8.8->9.0',
    '20.12->21.0',
    '26.11->27.0',
    '38.17->39.0',
    '39.14->40.0',
    '60.10->61.0',
    '61.13->62.0',
    '74.12->75.0',
    '80.11->81.0',
    '81.15->82.0',
    '109.13->110.0',
    '115.11->116.0',
    '125.17->126.0',
    '126.12->127.0',
    '133.12->134.0',
    '142.11->143.0',
    '148.5->149.0',
    '153.7->154.0',
    '169.18->170.0',
    '198.14->199.0',
    '199.17->200.0',
    '228.12->229.0',
    '234.11->235.0',
    '242.13->243.0',
    '251.14->252.0',
    '266.3->267.0',
    '267.1->268.0',
    '268.1->269.0',
    '269.4->270.0',
  ]),
  '9': new Set(['55.1->56.0', '220.2->221.0']),
  '10': new Set(['227.2->228.0', '243.2->244.0', '245.5->246.0']),
};

function detectEnglishCrossPageSplit(lastEnRaw, firstEnRaw) {
  const lastEn = String(lastEnRaw || '').trim();
  const firstEn = String(firstEnRaw || '').trim();
  if (!lastEn || !firstEn) return { isSplit: false, isQuoteSplit: false };
  if (SCENE_DIVIDER_ONLY_RE.test(lastEn) || SCENE_DIVIDER_ONLY_RE.test(firstEn)) {
    return { isSplit: false, isQuoteSplit: false };
  }
  if (HEADING_START_RE.test(firstEn)) {
    return { isSplit: false, isQuoteSplit: false };
  }

  const openCurly = (lastEn.match(/“/g) || []).length;
  const closeCurly = (lastEn.match(/”/g) || []).length;
  const curlyQuoteSplit = openCurly > closeCurly && /^[^“]*”/.test(firstEn);

  const straightLast = (lastEn.match(/"/g) || []).length;
  const straightFirst = (firstEn.match(/"/g) || []).length;
  const straightQuoteSplit =
    !curlyQuoteSplit &&
    straightLast % 2 === 1 &&
    straightFirst % 2 === 1 &&
    /^[^"]*"/.test(firstEn);

  const isQuoteSplit = curlyQuoteSplit || straightQuoteSplit;
  const endsWithTerminal = /[.!?…\u2026”"'’\)\]\}]$/u.test(lastEn) && !/,\s*[”"']?$/.test(lastEn);
  const startsLower = /^[a-z]/.test(firstEn);
  const endsComma = /,\s*$/.test(lastEn);
  const endsMidWord = /[a-zA-Z]$/.test(lastEn);
  const isSplit =
    isQuoteSplit ||
    (!endsWithTerminal && (startsLower || endsComma || endsMidWord)) ||
    (endsComma && startsLower);

  return {
    isSplit,
    isQuoteSplit,
    closeChar: curlyQuoteSplit ? '”' : '"',
  };
}

function findCrossPageSplitIssues(sourceData, trData, opts = {}) {
  const {
    extractCleanSourceParagraphs,
    isCoveredByPrevStoryTail,
  } = require('../translate_llm');
  const srcMap = normalizeSourcePageMap(sourceData);
  const issues = [];
  if (!trData || typeof trData !== 'object') return issues;

  const allowlist =
    opts.ignoreAllowlist
      ? new Set()
      : opts.allowlist instanceof Set
        ? opts.allowlist
        : opts.vol && KNOWN_CROSS_PAGE_SPLIT_EXCEPTIONS[String(opts.vol)]
          ? KNOWN_CROSS_PAGE_SPLIT_EXCEPTIONS[String(opts.vol)]
          : new Set();

  const pageNums = Object.keys(trData)
    .filter((k) => /^\d+$/.test(k))
    .map(Number)
    .sort((a, b) => a - b);

  const enCache = new Map();
  const getEnParas = (pNum) => {
    const key = String(pNum);
    if (enCache.has(key)) return enCache.get(key);
    const raw = srcMap.get(key);
    if (!raw || isWatermarkSourcePage(raw)) {
      enCache.set(key, null);
      return null;
    }
    const paras = extractCleanSourceParagraphs(raw);
    enCache.set(key, paras);
    return paras;
  };

  for (const p1 of pageNums) {
    const p2 = p1 + 1;
    if (!trData[String(p2)]) continue;
    const en1 = getEnParas(p1);
    const en2 = getEnParas(p2);
    if (!en1 || !en2 || !en1.length || !en2.length) continue;

    const lastEn = en1[en1.length - 1].trim();
    const firstEn = en2[0].trim();
    const splitInfo = detectEnglishCrossPageSplit(lastEn, firstEn);
    if (!splitInfo.isSplit) continue;

    const rawPage1 = trData[String(p1)];
    const rawPage2 = trData[String(p2)];
    const arr1 = Array.isArray(rawPage1)
      ? rawPage1
      : (rawPage1 && (rawPage1.p || rawPage1.paragraphs)) || [];
    const arr2 = Array.isArray(rawPage2)
      ? rawPage2
      : (rawPage2 && (rawPage2.p || rawPage2.paragraphs)) || [];

    let idx1 = arr1.length - 1;
    while (idx1 >= 0 && CN_PREFIX_RE.test(String(arr1[idx1] || ''))) idx1--;
    let idx2 = 0;
    while (idx2 < arr2.length && CN_PREFIX_RE.test(String(arr2[idx2] || ''))) idx2++;
    if (idx1 < 0 || idx2 >= arr2.length) continue;

    const tr1 = String(arr1[idx1] || '').trim();
    const tr2 = String(arr2[idx2] || '').trim();
    if (!tr1 || !tr2) continue;
    if (SCENE_DIVIDER_ONLY_RE.test(tr1) || SCENE_DIVIDER_ONLY_RE.test(tr2)) continue;

    const tr1LastLine = tr1.split('\n').map((s) => s.trim()).filter(Boolean).pop() || tr1;
    const tr2FirstLine = tr2.split('\n').map((s) => s.trim()).filter(Boolean)[0] || tr2;

    const headCoveredByPrev =
      en2.length > 1 &&
      isCoveredByPrevStoryTail(firstEn, tr1, lastEn, tr2, en2[1] || '');

    const reasons = [];

    if (splitInfo.isQuoteSplit && !headCoveredByPrev) {
      const closeIdx = firstEn.indexOf(splitInfo.closeChar);
      const quotedPart = closeIdx >= 0 ? firstEn.slice(0, closeIdx).trim() : firstEn;
      const afterQuote = closeIdx >= 0 ? firstEn.slice(closeIdx + 1).trim() : '';
      const quotedWords = quotedPart.split(/\s+/).filter(Boolean).length;
      const afterWords = afterQuote.split(/\s+/).filter(Boolean).length;

      if (/^\([\s\S]+\)$/.test(tr2FirstLine)) {
        reasons.push('dialogue-to-thought');
      } else if (
        !/[“”]/.test(tr2FirstLine) &&
        !/^\{/.test(tr2FirstLine) &&
        quotedWords >= 4 &&
        quotedWords > afterWords
      ) {
        reasons.push('dialogue-dropped-quote');
      } else if (/^[^“”]+“/.test(tr2FirstLine) && quotedWords >= 1) {
        reasons.push('dialogue-garbled-quote');
      }
    }

    if (/[,;]\s*$/.test(tr1LastLine)) {
      reasons.push('dangling-comma');
    } else if (!/[.!?…\u2026”’\)\]\}:—–\-♪☆♡~]$/.test(tr1LastLine)) {
      reasons.push('incomplete-ending');
    }

    const tr2Lead = tr2FirstLine.replace(/^[“‘(\[\s]+/, '');
    if (/^\p{Ll}/u.test(tr2Lead) && !/^[….\-—–~]/.test(tr2Lead)) {
      reasons.push('lowercase-start');
    }

    if (reasons.length > 0) {
      const prevKey = `${p1}.${idx1}`;
      const nextKey = `${p2}.${idx2}`;
      const boundaryKey = `${prevKey}->${nextKey}`;
      if (allowlist.has(boundaryKey)) continue;
      issues.push({
        boundaryKey,
        prevKey,
        nextKey,
        pageA: p1,
        pageB: p2,
        indexA: idx1,
        indexB: idx2,
        reasons,
        trPrev: tr1LastLine,
        trNext: tr2FirstLine,
      });
    }
  }

  return issues;
}

function analyze(vol) {
  const {
    extractCleanSourceParagraphs,
    extractStoryParagraphsOnly,
    isCoveredByPrevStoryTail,
  } = require('../translate_llm');
  const [srcRel, trRel] = PAIRS[vol];
  const srcPath = path.join(ROOT, srcRel);
  const trPath = path.join(ROOT, trRel);
  if (!fs.existsSync(srcPath) || !fs.existsSync(trPath)) return null;
  const src = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
  const tr = JSON.parse(fs.readFileSync(trPath, 'utf8'));
  const srcArr = Array.isArray(src) ? src : Array.isArray(src.pages) ? src.pages : Object.values(src);
  const unbackedDuplicates = findUnbackedDuplicateParagraphs(src, tr);
  const sourceAbsentEllipses = findSourceAbsentEllipses(src, tr);
  const crossPageSplits = findCrossPageSplitIssues(src, tr, { vol });
  const dupPages = new Map();
  for (const dup of unbackedDuplicates) {
    const list = dupPages.get(dup.pageB) || [];
    list.push(dup);
    dupPages.set(dup.pageB, list);
  }
  const rows = [];
  for (let i = 0; i < srcArr.length; i++) {
    const enRaw = srcArr[i] && srcArr[i].text;
    if (!enRaw || isWatermarkSourcePage(enRaw)) continue;
    const stripped = unwrapEN(stripNonStoryLines(enRaw))
      .replace(/\(TN:[\s\S]*?\)/giu, ' ')
      .replace(/\(TN:[\s\S]*$/giu, ' ')
      .trim();
    if (stripped.length < 20) continue;
    // Salt okunur kaynaklarda tamamen OCR çöpünden ibaret olan (ör. C4 s.3) kapak sayfalarını atla
    const cleaned = cleanLines(enRaw);
    if (!cleaned && words(stripped) < 8) continue;
    const pageKey = String(i + 1);
    const trPage = tr[pageKey];
    if (!trPage) {
      rows.push({
        page: i + 1,
        score: 0,
        notes: ['TR sayfa yok'],
        ratio: 0,
        enDlg: 0,
        trDlg: 0,
        enRu: 0,
        trRu: 0,
        ruDelta: 0,
        ew: words(cleaned || stripped),
        tw: 0,
      });
      continue;
    }

    // Komşu sayfa farkındalığı: sayfa başındaki taşma parçası zaten (i). sayfanın hikâye kuyruğunda
    // karşılanmışsa (ÇN: dipnotlarını yok sayarak), bu sayfada çift sayılmaz.
    let effectiveEnRaw = enRaw;
    if (i > 0) {
      const prevEnRaw = (srcArr[i - 1] && srcArr[i - 1].text) || '';
      const prevTrStory = extractStoryParagraphsOnly(tr[String(i)]);
      const prevStoryTail = prevTrStory.length ? prevTrStory[prevTrStory.length - 1] : '';
      if (prevStoryTail) {
        const curTrStory = extractStoryParagraphsOnly(trPage);
        const curStoryHead = curTrStory.length ? curTrStory[0] : '';
        const curEnParas = extractCleanSourceParagraphs(enRaw);
        const prevEnParas = extractCleanSourceParagraphs(prevEnRaw);
        const prevEnTail = prevEnParas.length ? prevEnParas[prevEnParas.length - 1] : '';
        if (
          curEnParas.length > 1 &&
          isCoveredByPrevStoryTail(curEnParas[0], prevStoryTail, prevEnTail, curStoryHead, curEnParas[1] || '')
        ) {
          effectiveEnRaw = curEnParas.slice(1).join('\n\n');
        }
      }
    }

    const row = { page: i + 1, ...scorePage(effectiveEnRaw, trText(trPage)) };
    const pageDups = dupPages.get(i + 1);
    if (pageDups && pageDups.length > 0) {
      row.score = Math.max(0, row.score - pageDups.length * 25);
      row.notes = [...(row.notes || []), `kaynaksız yinelenen paragraf x${pageDups.length}`];
    }
    rows.push(row);
  }
  const avg = rows.reduce((a, b) => a + b.score, 0) / Math.max(1, rows.length);
  return {
    vol,
    rows,
    avg,
    low: rows.filter((r) => r.score < 70).length,
    unbackedDuplicates,
    sourceAbsentEllipses,
    crossPageSplits,
  };
}

module.exports = {
  analyze,
  scorePage,
  isEllipsisOnlyParagraph,
  isBareEllipsisParagraph,
  findSourceAbsentEllipses,
  findUnbackedDuplicateParagraphs,
  findCrossPageSplitIssues,
  KNOWN_CROSS_PAGE_SPLIT_EXCEPTIONS,
  cleanLines,
  hasTurkishNumberMatch,
  unwrapEN,
  trText,
  words,
  PAIRS,
};

if (require.main === module) {
  const lines = [];
  const summary = [];
  const detail = [];
  for (const vol of Object.keys(PAIRS)) {
    if (only && vol !== only) continue;
    const res = analyze(vol);
    if (!res) continue;
    summary.push({ vol, pages: res.rows.length, avg: res.avg, low: res.low });
    detail.push(res);
    lines.push(
      `\n== Cilt ${vol} ==  ${res.rows.length} sayfa · ort. sadakat ${res.avg.toFixed(1)} · <70: ${res.low} sayfa`
    );
    res.rows
      .slice()
      .sort((a, b) => a.score - b.score)
      .slice(0, topN)
      .forEach((r) =>
        lines.push(
          `   s.${String(r.page).padEnd(4)} ${String(r.score).padStart(3)}  ${(r.notes || []).join(' ')}`
        )
      );
  }

  if (md) {
    const out = [
      '# Metne Sadakat Raporu',
      '',
      'Yapısal sadakat göstergeleri: diyalog satırı sayısı, Rusça {…} blokları, özel adlar,',
      'sayılar, uzunluk oranı, paragraf oranı. 100 = yapı birebir, <70 = inceleme gerekli.',
      '',
      '| Cilt | Sayfa | Ort. sadakat | <70 sayfa |',
      '| --- | ---: | ---: | ---: |',
      ...summary.map((s) => `| ${s.vol} | ${s.pages} | ${s.avg.toFixed(1)} | ${s.low} |`),
      '',
      '## Cilt bazında en zayıf sayfalar',
      '',
    ];
    for (const res of detail) {
      out.push(`### Cilt ${res.vol}`, '', '| Sayfa | Puan | Bulgu |', '| ---: | ---: | --- |');
      res.rows
        .slice()
        .sort((a, b) => a.score - b.score)
        .slice(0, 5)
        .forEach((r) => out.push(`| ${r.page} | ${r.score} | ${(r.notes || []).join(' ') || '—'} |`));
      out.push('');
    }
    fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'docs/fidelity.md'), out.join('\n'));
    console.log('yazıldı: docs/fidelity.md');
  }
  console.log(lines.join('\n'));
  console.log('\n== Özet ==');
  summary.forEach((s) => console.log(`Cilt ${s.vol}: ort ${s.avg.toFixed(1)} · <70: ${s.low}/${s.pages}`));
}
