// Birleşik kalite kapısı: şema doğrulama + imla/noktalama + kalite puanı + eşik kontrolü + yama regresyon kapısı.
// Kullanım:
//   node scripts/qc/cli.js                         # Kayıtlı tüm ciltler (4 – 12)
//   node scripts/qc/cli.js --volume <4..12>        # Belirli cilt
//   node scripts/qc/cli.js --strict                # Sıkı eşik kapısı (ort. puan <= 0.20, hata payı sıfır)
//   node scripts/qc/cli.js --check-regression      # Taban çizgisi ve yama regresyon kontrolü
//   node scripts/qc/cli.js --json                  # Makine okunur JSON çıktısı
//   node scripts/qc/cli.js --update-baseline       # Taban çizgisini mevcut değerlerle güncelle
// Çıkış kodu: 0 = tüm kontroller başarılı, 1 = ihlal veya regresyon var.

const fs = require('fs');
const path = require('path');
const {
  TN_RE,
  runVerify,
  findEnResidueMatches,
  findEnSlangMatches,
  findBrokenSuffixMatches,
  hasLiteralAsteriskProse,
  hasUnbalancedDelim,
  hasNestedDoubleQuotes,
  hasBrokenSingleQuotes,
  hasSamaSenMismatch,
  hasSenSizCollision,
} = require('./verify');
const { AD_RE, LEAKED_FOOTNOTE_RE, isOcrGarbleParagraph, scanSourceAds } = require('./en_ads');
const { findLigaturePages } = require('./en_quality');
const { auditVolumeMeaning } = require('./audit_meaning');
const {
  findUnbackedDuplicateParagraphs,
  findSourceAbsentEllipses,
  findCrossPageSplitIssues,
} = require('./fidelity');
const { evaluateData, score } = require('./quality');
const { validatePatches, ENFORCED_JP_PUNCTUATION_VOLUMES } = require('../patch');
const { ROOT, VOLUME_KEYS, VOLUMES: REGISTRY } = require('../lib/volumes');
const { ART_SEED_PATH, getSeedArtPack, decodeWebpDataUri, isValidWebpBuffer } = require('../lib/art_seed');
const { buildBook } = require('../../server');

const MIN_VOLUME_ILLUSTRATIONS = {
  '4': 16,
  '4.5': 12,
  '5': 17,
  '6': 17,
  '7': 17,
  '8': 17,
  '9': 17,
  '9.5': 12,
  '10': 18,
  '11': 17,
  '12': 28,
};

const MIN_VOLUME_FRONT_ILLUSTRATIONS = {
  '4': 8,
  '4.5': 3,
  '5': 6,
  '6': 6,
  '7': 6,
  '8': 6,
  '9': 6,
  '9.5': 7,
  '10': 8,
  '11': 6,
  '12': 25,
};

const MIN_VOLUME_BODY_ILLUSTRATIONS = {
  '4': 8,
  '4.5': 9,
  '5': 11,
  '6': 11,
  '7': 11,
  '8': 11,
  '9': 11,
  '9.5': 5,
  '10': 10,
  '11': 11,
  '12': 3,
};

const BASELINE_FILE = path.join(ROOT, 'data', 'qc_baseline.json');
const GLOSSARY_FILE = path.join(ROOT, 'data', 'glossary.json');

const CANONICAL_CHAPTER_LABEL_RE =
  /^(?:İllüstrasyonlar|Önsöz|Sonsöz|Yazarın Notu|Ara Bölüm|Ek Hikâye|Yan Hikâye(?:\s+\d+)?|Bölüm \d+|Kısa Hikâye(?:\s+\d+)?)$/u;
const LEGACY_CHAPTER_KEY_RE = /^(?:Prologue|Epilogue|Afterword|Interlude|Chapter \d+)$/;
const HTML_ENTITY_RE = /&(?:#\d+|#x[0-9a-f]+|[a-z0-9]+);/i;
const TITLE_EXEMPT_LOANWORDS_RE =
  /(?<![\p{L}-])(?:Otaku(?:\p{L}|’\p{L}+)*|Dere(?:’\p{L}+)?|Senpai|Sensei|Yuri|Onii-chan|Slit-Paisen(?:’\p{L}+)?|Animate)(?![\p{L}-])/gui;
const TITLE_EN_RESIDUE_RE =
  /(?<!\p{L})(?:the|and|with|that|this|from|have|would|could|should|about|there|their|which)(?!\p{L})/gui;
const TITLE_EN_SLANG_RE =
  /(?<![\p{L}-])(?:amirite|n-whoa|welp|kii+nda|li’l|lil’|ain’t|gonna|wanna|gotta|yardım\s+edemedi\s+ama|Sağ\s*[?!]|brocon|siscon|ore-sama|normie|donna|cowlick|rom-com|imposter|bulldoze\p{L}*|threesome|crossdressing|mastermind|prologue|epilogue|afterword|interlude|chapter|short\s+story|side\s+story)(?![\p{L}-])/gui;
const TITLE_TERMINOLOGY_RE =
  /(?<!\p{L})(?:Vice-Başkan(?:-san)?|Başkan(?:\s+Yardımcısı)?-(?:san|sama|kun|chan)|Öğrenci\s+Meclisi|Başkan\s+Vekili|Yarık-paisen|Rus\s+Deresi|Rusça\s+Cilve|sunucu[iıe]\p{L}*|Başkan\s+Yardımcısı’[ıa](?!\p{L}))(?!\p{L})/iu;

const VOLUMES = Object.fromEntries(
  VOLUME_KEYS.map((k) => [
    k,
    {
      tr: REGISTRY[k].finalRel,
      label: REGISTRY[k].label,
      maxAvgStrict: 0.20,
    },
  ])
);

// Sayfa bölünmesinden kaynaklanan bilinen tek sayıda tırnak içeren paragraflar (tüm eski sayfa bölünmeleri kapatıldı)
const KNOWN_PAGE_SPLIT_QUOTES = {
  '4': new Set(),
  '4.5': new Set(),
};

// Bilinen iç içe çift tırnak istisnaları (tüm eski istisnalar onarıldı)
const KNOWN_NESTED_QUOTES = {
  '4.5': new Set(),
};

// Kapsam dışı / salt okunur ciltlerdeki bilinen sen/siz ve -sama hitap istisnaları
const KNOWN_REGISTER_EXCEPTIONS = {
  '4.5': new Set(['49.5', '80.2', '81.1', '99.0', '121.10', '225.3', '229.6', '303.1']),
};

const JP_PUNCTUATION_ZERO_TOLERANCE = new Set([
  'Japonca çift üç nokta (……)',
  'Japonca dalga/tilde (~ / 〜)',
]);

const ZERO_TOLERANCE = [
  'çift nokta',
  'noktalama öncesi boşluk',
  '"?." kalıbı',
  'bitişik/imla hatası',
  'düz tırnak',
  'ters / dengesiz tek tırnak',
  'dengesiz parantez',
  'dengesiz süslü parantez',
  'dengesiz köşeli parantez',
  'Japonca köşe tırnağı',
  'Kiril kalıntısı',
  'Japonca çift üç nokta (……)',
  'Japonca dalga/tilde (~ / 〜)',
  'boş paragraf',
  'İngilizce kalıntı',
  'İngilizce argo kalıntısı',
  'ham yıldız imi (*)',
  'Roshidere terminoloji/hitap ihlali',
  'bozuk ek / kök birleşimi',
  'çevirmen notu',
  'filigran / reklam sızıntısı',
  'kaynak metinde fan-kredi / reklam sızıntısı',
  'köşeli dipnot kalıntısı',
  'OCR çöp / bozuk dizgi',
];

function parseArgs() {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const update = args.includes('--update-baseline') || args.includes('--update');
  const strict = args.includes('--strict');
  const checkRegression = args.includes('--check-regression');

  let selected = [...VOLUME_KEYS];
  const volIdx = args.indexOf('--volume') > -1 ? args.indexOf('--volume') : args.indexOf('--vol');
  if (volIdx > -1 && args[volIdx + 1]) {
    const val = String(args[volIdx + 1]);
    selected = [val];
  }

  return { args, json, update, strict, checkRegression, selected };
}

function validateSchema(filePath) {
  const errors = [];
  let data;
  try {
    data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (e) {
    errors.push(`JSON ayrıştırma hatası: ${e.message}`);
    return { ok: false, errors, data: null };
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    errors.push('Kök öğe JSON nesnesi olmalıdır.');
    return { ok: false, errors, data: null };
  }

  for (const [key, val] of Object.entries(data)) {
    if (!/^\d+$/.test(key)) {
      errors.push(`Geçersiz sayfa anahtarı: "${key}" (beklenen format: ^\\d+$)`);
    }
    if (!Array.isArray(val)) {
      errors.push(`Sayfa ${key} değeri dizi (Array) olmalıdır.`);
      continue;
    }
    for (let i = 0; i < val.length; i++) {
      if (typeof val[i] !== 'string') {
        errors.push(`Sayfa ${key}, indeks ${i} dize (string) türünde olmalıdır.`);
      }
    }
  }

  return { ok: errors.length === 0, errors, data };
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const DIRECT_INFLECT_GLOSSARY_KEYS = new Set([
  'disiplin komitesi',
  'başkan vekili',
  'rus deresi',
  'rusça cilve',
  'epilog',
  'prolog',
]);

function buildGlossaryForbiddenRules() {
  if (!fs.existsSync(GLOSSARY_FILE)) return [];
  const raw = JSON.parse(fs.readFileSync(GLOSSARY_FILE, 'utf8'));
  const rules = [];
  const seen = new Set();
  for (const [from, to] of Object.entries(raw)) {
    if (!from || from.startsWith('_') || typeof to !== 'string' || from === to) continue;
    const normKey = from.toLocaleLowerCase('tr');
    if (seen.has(normKey)) continue;
    seen.add(normKey);

    const escaped = escapeRegExp(from);
    let re;
    if (DIRECT_INFLECT_GLOSSARY_KEYS.has(normKey)) {
      re = new RegExp(`(?<!\\p{L})${escaped}(?:[’']\\p{L}+|\\p{L}*)(?!\\p{L})`, 'iu');
    } else if (normKey === 'öğrenci meclisi') {
      // Yalın "Öğrenci Meclisi" (büyük/küçük harf duyarsız) veya kesmeli/büyük harfli ekli biçimleri yakala;
      // "student assembly" karşılığı küçük harfli "öğrenci meclisine/meclisinde/..." kullanımlarını koru.
      re = new RegExp(
        `(?<!\\p{L})(?:(?:[Öö]ğrenci\\s+[Mm]eclisi)(?:[’']\\p{L}+)?(?!\\p{L})|Öğrenci\\s+Meclisi\\p{L}+(?!\\p{L}))`,
        'u'
      );
    } else {
      re = new RegExp(`(?<!\\p{L})${escaped}(?:[’']\\p{L}+)?(?!\\p{L})`, 'iu');
    }
    rules.push({ from, to, re });
  }
  return rules;
}

function findBodyGlossaryViolations(data, rules = buildGlossaryForbiddenRules()) {
  const details = [];
  for (const [pg, arr] of Object.entries(data)) {
    if (!Array.isArray(arr)) continue;
    arr.forEach((p, idx) => {
      const text = String(p || '');
      if (!text || /^\s*ÇN\s*:/u.test(text)) return;
      for (const rule of rules) {
        const m = text.match(rule.re);
        if (m) {
          details.push(`s${pg}.${idx}: "${m[0]}" -> "${rule.to}" (${text.slice(0, 85)})`);
          break;
        }
      }
    });
  }
  return details;
}

function findBrokenSuffixDetails(data) {
  const details = [];
  for (const [pg, arr] of Object.entries(data)) {
    if (!Array.isArray(arr)) continue;
    arr.forEach((p, idx) => {
      const hits = findBrokenSuffixMatches(p);
      if (hits.length > 0) {
        details.push(`s${pg}.${idx}: [${hits.join(', ')}] (${String(p).slice(0, 80)})`);
      }
    });
  }
  return details;
}

function validateChaptersFile(titlesFile, vol) {
  const fails = [];
  if (!titlesFile || !fs.existsSync(titlesFile)) {
    fails.push({ label: 'chapters.json dosya yok', value: titlesFile || String(vol) });
    return { ok: false, fails };
  }

  let rawData;
  try {
    rawData = JSON.parse(fs.readFileSync(titlesFile, 'utf8'));
  } catch (e) {
    fails.push({ label: 'chapters.json şema hatası', value: `JSON ayrıştırma hatası: ${e.message}` });
    return { ok: false, fails };
  }

  if (typeof rawData !== 'object' || rawData === null || Array.isArray(rawData)) {
    fails.push({ label: 'chapters.json şema hatası', value: 'Kök öğe JSON nesnesi olmalıdır.' });
    return { ok: false, fails };
  }

  const schemaErrors = [];
  const labelErrors = [];
  const parityErrors = [];
  const straightQuoteErrors = [];
  const htmlEntityErrors = [];
  const glossaryErrors = [];
  const slangErrors = [];

  const glossaryRules = buildGlossaryForbiddenRules();
  const isLegacyFlat = vol === '4' || vol === '4.5';

  function inspectTurkishHeadingText(ctx, text) {
    if (/["']/.test(text)) {
      straightQuoteErrors.push(`${ctx}: "${text}"`);
    }
    if (HTML_ENTITY_RE.test(text)) {
      htmlEntityErrors.push(`${ctx}: "${text}"`);
    }
    if (TITLE_TERMINOLOGY_RE.test(text)) {
      glossaryErrors.push(`${ctx}: "${text}"`);
    } else {
      for (const rule of glossaryRules) {
        if (rule.re.test(text)) {
          glossaryErrors.push(`${ctx}: "${rule.from}" -> "${rule.to}" ("${text}")`);
          break;
        }
      }
    }
    const stripped = text.replace(TITLE_EXEMPT_LOANWORDS_RE, ' ');
    const resMatch = stripped.match(TITLE_EN_RESIDUE_RE) || [];
    const slangMatch = stripped.match(TITLE_EN_SLANG_RE) || [];
    const badWords = [...resMatch, ...slangMatch];
    if (badWords.length > 0) {
      slangErrors.push(`${ctx}: [${badWords.join(', ')}] ("${text}")`);
    }
  }

  if (isLegacyFlat) {
    const entries = Object.entries(rawData);
    if (entries.length === 0) {
      schemaErrors.push('chapters.json boş olamaz.');
    }
    for (const [key, val] of entries) {
      if (!LEGACY_CHAPTER_KEY_RE.test(key)) {
        schemaErrors.push(`Geçersiz bölüm anahtarı: "${key}"`);
      }
      if (typeof val !== 'string' || !val.trim()) {
        schemaErrors.push(`"${key}" başlığı boş olmayan dize olmalıdır.`);
        continue;
      }
      inspectTurkishHeadingText(key, val);
    }
  } else {
    if (typeof rawData.titles !== 'object' || rawData.titles === null || Array.isArray(rawData.titles)) {
      schemaErrors.push('chapters.json içinde "titles" nesnesi bulunmalıdır.');
    }
    if (!Array.isArray(rawData.chapters) || rawData.chapters.length === 0) {
      schemaErrors.push('chapters.json içinde boş olmayan "chapters" dizisi bulunmalıdır.');
    }

    if (schemaErrors.length === 0) {
      const seenPages = new Set();
      rawData.chapters.forEach((ch, idx) => {
        const tag = `chapters[${idx}]`;
        if (typeof ch !== 'object' || ch === null || Array.isArray(ch)) {
          schemaErrors.push(`${tag} nesne olmalıdır.`);
          return;
        }
        if (!Number.isInteger(ch.startPage) || ch.startPage < 1) {
          schemaErrors.push(`${tag}.startPage pozitif tam sayı olmalıdır.`);
        } else {
          const pKey = String(ch.startPage);
          if (seenPages.has(pKey)) {
            schemaErrors.push(`Yinelenen startPage: ${pKey}`);
          }
          seenPages.add(pKey);
        }
        if (typeof ch.label !== 'string' || !ch.label.trim()) {
          schemaErrors.push(`${tag}.label boş olmayan dize olmalıdır.`);
        } else {
          if (!CANONICAL_CHAPTER_LABEL_RE.test(ch.label)) {
            labelErrors.push(`s.${ch.startPage}: "${ch.label}"`);
          }
          if (HTML_ENTITY_RE.test(ch.label)) {
            htmlEntityErrors.push(`s.${ch.startPage} label: "${ch.label}"`);
          }
        }
        if (typeof ch.title !== 'string' || !ch.title.trim()) {
          schemaErrors.push(`${tag}.title boş olmayan dize olmalıdır.`);
        } else {
          inspectTurkishHeadingText(`s.${ch.startPage}`, ch.title);
        }
        if (typeof ch.enTitle !== 'string' || !ch.enTitle.trim()) {
          schemaErrors.push(`${tag}.enTitle boş olmayan dize olmalıdır.`);
        } else if (HTML_ENTITY_RE.test(ch.enTitle)) {
          htmlEntityErrors.push(`s.${ch.startPage} enTitle: "${ch.enTitle}"`);
        }
        if (ch.pending !== undefined && typeof ch.pending !== 'boolean') {
          schemaErrors.push(`${tag}.pending boolean olmalıdır.`);
        }
        if (ch.statusNote !== undefined && typeof ch.statusNote !== 'string') {
          schemaErrors.push(`${tag}.statusNote dize olmalıdır.`);
        }

        if (Number.isInteger(ch.startPage) && typeof ch.title === 'string') {
          const pKey = String(ch.startPage);
          if (!Object.prototype.hasOwnProperty.call(rawData.titles, pKey)) {
            parityErrors.push(`titles["${pKey}"] eksik (chapters[].title="${ch.title}")`);
          } else if (rawData.titles[pKey] !== ch.title) {
            parityErrors.push(`s.${pKey}: titles="${rawData.titles[pKey]}" !== chapters="${ch.title}"`);
          }
        }
      });

      for (const tKey of Object.keys(rawData.titles)) {
        if (!seenPages.has(tKey)) {
          parityErrors.push(`titles["${tKey}"] için eşleşen chapters[] kaydı yok`);
        }
      }
    }
  }

  if (schemaErrors.length > 0) {
    fails.push({ label: 'chapters.json şema hatası', value: schemaErrors.length, details: schemaErrors });
  }
  if (labelErrors.length > 0) {
    fails.push({ label: 'chapters.json kanonik olmayan etiket', value: labelErrors.length, details: labelErrors });
  }
  if (parityErrors.length > 0) {
    fails.push({ label: 'chapters.json titles/chapters uyumsuzluğu', value: parityErrors.length, details: parityErrors });
  }
  if (straightQuoteErrors.length > 0) {
    fails.push({ label: 'chapters.json düz tırnak', value: straightQuoteErrors.length, details: straightQuoteErrors });
  }
  if (htmlEntityErrors.length > 0) {
    fails.push({ label: 'chapters.json HTML entity kalıntısı', value: htmlEntityErrors.length, details: htmlEntityErrors });
  }
  if (glossaryErrors.length > 0) {
    fails.push({ label: 'chapters.json sözlük/terminoloji ihlali', value: glossaryErrors.length, details: glossaryErrors });
  }
  if (slangErrors.length > 0) {
    fails.push({ label: 'chapters.json İngilizce/argo kalıntısı', value: slangErrors.length, details: slangErrors });
  }

  return { ok: fails.length === 0, fails };
}

function validateVolumeIllustrations(vol, options = {}) {
  const fails = [];
  const cfg = REGISTRY[vol];
  if (!cfg) {
    fails.push({ label: 'illüstrasyon denetimi bilinmeyen cilt', value: String(vol) });
    return { ok: false, fails };
  }

  const pubDir = options.pubDir ? path.resolve(options.pubDir) : path.join(ROOT, 'public');
  const seedPath = options.seedPath ? path.resolve(options.seedPath) : ART_SEED_PATH;
  const book =
    options.book ||
    buildBook({
      key: cfg.key,
      dataDir: cfg.dataDir,
      imgPrefix: cfg.imgPrefix,
      volume: cfg.label,
      titlesFile: cfg.titlesFile,
      flip: cfg.flip,
      source: cfg.source,
      sources: cfg.sources,
    });

  const minExpected = MIN_VOLUME_ILLUSTRATIONS[vol] || 8;
  const artPages = book.pages.filter((p) => p.art);
  if (artPages.length < minExpected) {
    fails.push({
      label: 'eksik illüstrasyon sayfası sayısı',
      value: artPages.length,
      baseline: minExpected,
      details: [`beklenen >= ${minExpected}, bulunan ${artPages.length}`],
    });
  }

  const firstStoryChapter = (book.chapters || []).find(
    (c) => c.label !== 'İllüstrasyonlar' && c.label !== 'Başlangıç' && c.page > 1
  );
  const firstStoryPage = firstStoryChapter ? firstStoryChapter.page : 1;
  const minFront = MIN_VOLUME_FRONT_ILLUSTRATIONS[vol] || 0;
  const minBody = MIN_VOLUME_BODY_ILLUSTRATIONS[vol] || 0;
  if (firstStoryPage > 1 && minFront > 0) {
    const frontArtCount = artPages.filter((p) => p.n < firstStoryPage).length;
    if (frontArtCount < minFront) {
      fails.push({
        label: 'eksik başlangıç (ön) illüstrasyonu sayısı',
        value: frontArtCount,
        baseline: minFront,
        details: [`beklenen >= ${minFront} (s.1–${firstStoryPage - 1}), bulunan ${frontArtCount}`],
      });
    }
  }
  if (minBody > 0) {
    const bodyArtCount = artPages.filter((p) => p.n >= firstStoryPage).length;
    if (bodyArtCount < minBody) {
      fails.push({
        label: 'eksik bölüm içi (gövde) illüstrasyonu sayısı',
        value: bodyArtCount,
        baseline: minBody,
        details: [`beklenen >= ${minBody} (s.${firstStoryPage}+), bulunan ${bodyArtCount}`],
      });
    }
  }

  const missingAssets = [];
  const danglingImgs = [];
  const missingScans = [];
  const isSeedVol = vol === '4' || vol === '4.5';
  const seedPack = isSeedVol ? getSeedArtPack(vol, seedPath) : null;

  if (isSeedVol && !seedPack) {
    missingAssets.push(`art_seed_v4_45.json.gz içinde Cilt ${vol} paketi eksik`);
  }

  for (const p of book.pages) {
    const pad = String(p.n).padStart(3, '0');
    if (p.art) {
      if (isSeedVol) {
        const uri = seedPack && seedPack[pad];
        const diskFile = p.img ? path.join(pubDir, String(p.img).replace(/^\/+/, '')) : null;
        const hasValidSeed = Boolean(uri && decodeWebpDataUri(uri));
        const hasValidDisk = Boolean(diskFile && fs.existsSync(diskFile) && isValidWebpBuffer(fs.readFileSync(diskFile)));
        if (!hasValidSeed && !hasValidDisk) {
          missingAssets.push(`s.${p.n} (${pad}.webp)`);
        }
      } else {
        const diskFile = p.img ? path.join(pubDir, String(p.img).replace(/^\/+/, '')) : null;
        if (!diskFile || !fs.existsSync(diskFile) || !isValidWebpBuffer(fs.readFileSync(diskFile))) {
          missingAssets.push(`s.${p.n} (${p.img || 'img=null'})`);
        }
      }
    } else if (p.img) {
      const diskFile = path.join(pubDir, String(p.img).replace(/^\/+/, ''));
      const hasSeed = isSeedVol && Boolean(seedPack && seedPack[pad]);
      if (!hasSeed && !fs.existsSync(diskFile)) {
        danglingImgs.push(`s.${p.n}: ${p.img}`);
      }
    }

    if (p.scan) {
      const scanFile = path.join(pubDir, String(p.scan).replace(/^\/+/, ''));
      if (!fs.existsSync(scanFile)) {
        missingScans.push(`s.${p.n}: ${p.scan}`);
      }
    }
  }

  if (missingAssets.length > 0) {
    fails.push({
      label: 'eksik veya bozuk illüstrasyon varlığı',
      value: missingAssets.length,
      details: missingAssets,
    });
  }
  if (danglingImgs.length > 0) {
    fails.push({
      label: 'karşılıksız görsel yolu (img)',
      value: danglingImgs.length,
      details: danglingImgs,
    });
  }
  if (missingScans.length > 0) {
    fails.push({
      label: 'eksik sayfa taraması (scan)',
      value: missingScans.length,
      details: missingScans,
    });
  }

  return { ok: fails.length === 0, fails, artCount: artPages.length };
}

function findUnclosedQuotes(data, vol) {
  const known = KNOWN_PAGE_SPLIT_QUOTES[vol] || new Set();
  const unclosed = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      const key = `${pg}.${i}`;
      const curlyQuotes = (text.match(/[“”]/g) || []).length;
      if (curlyQuotes % 2 !== 0 && !known.has(key)) {
        unclosed.push({ key, text: text.slice(0, 100), count: curlyQuotes });
      }
    });
  }
  return unclosed;
}

function findNestedQuotes(data, vol) {
  const known = KNOWN_NESTED_QUOTES[vol] || new Set();
  const nested = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      const key = `${pg}.${i}`;
      if (hasNestedDoubleQuotes(text) && !known.has(key)) {
        nested.push({ key, text: text.slice(0, 100) });
      }
    });
  }
  return nested;
}

const INLINE_SCENE_DIVIDER_RE = /(?:◇{4}|⋆⋅☆⋅⋆)/;
const STANDALONE_SCENE_DIVIDER_RE = /^\s*(?:◇{4}|⋆⋅☆⋅⋆)\s*$/;
const MERGED_WHISPER_DIALOGUE_RE = /\}\s*“|”\s*\{|\}\s*\{|”\s*“/;

function findInlineSceneDividers(data) {
  const hits = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      const s = String(text || '');
      const segments = s.split('\n');
      if (segments.some((seg) => INLINE_SCENE_DIVIDER_RE.test(seg) && !STANDALONE_SCENE_DIVIDER_RE.test(seg))) {
        hits.push({ key: `${pg}.${i}`, text: s.slice(0, 100) });
      }
    });
  }
  return hits;
}

function findMergedWhisperDialogueTurns(data) {
  const hits = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      const s = String(text || '');
      const segments = s.split('\n');
      if (segments.some((seg) => MERGED_WHISPER_DIALOGUE_RE.test(seg))) {
        hits.push({ key: `${pg}.${i}`, text: s.slice(0, 100) });
      }
    });
  }
  return hits;
}

function findRegisterViolations(data, vol) {
  const known = KNOWN_REGISTER_EXCEPTIONS[vol] || new Set();
  const issues = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      const key = `${pg}.${i}`;
      if (known.has(key)) return;
      if (hasSamaSenMismatch(text)) {
        issues.push({ key, kind: '-sama + sen', text: text.slice(0, 100) });
      } else if (hasSenSizCollision(text)) {
        issues.push({ key, kind: 'sen/siz çakışması', text: text.slice(0, 100) });
      }
    });
  }
  return issues;
}

function findSourceLigatureViolations(vol) {
  const reg = REGISTRY[vol];
  if (!reg || !reg.sourceFile || !fs.existsSync(reg.sourceFile)) return [];
  return findLigaturePages(reg.sourceFile);
}

function findSemanticMeaningViolations(vol, data) {
  const reg = REGISTRY[vol];
  if (!reg || !reg.sourceFile || !fs.existsSync(reg.sourceFile)) return [];
  return auditVolumeMeaning(vol, { trData: data });
}

function findVolumeUnbackedDuplicates(vol, data) {
  const reg = REGISTRY[vol];
  if (!reg || !reg.sourceFile || !fs.existsSync(reg.sourceFile)) return [];
  const srcRaw = JSON.parse(fs.readFileSync(reg.sourceFile, 'utf8'));
  return findUnbackedDuplicateParagraphs(srcRaw, data);
}

function findVolumeSourceAbsentEllipses(vol, data) {
  const reg = REGISTRY[vol];
  if (!reg || !reg.sourceFile || !fs.existsSync(reg.sourceFile)) return [];
  const srcRaw = JSON.parse(fs.readFileSync(reg.sourceFile, 'utf8'));
  return findSourceAbsentEllipses(srcRaw, data);
}

function findVolumeFidelityStructuralIssues(vol, data) {
  const reg = REGISTRY[vol];
  if (!reg || !reg.sourceFile || !fs.existsSync(reg.sourceFile)) {
    return { unbackedDuplicates: [], sourceAbsentEllipses: [], crossPageSplits: [] };
  }
  const srcRaw = JSON.parse(fs.readFileSync(reg.sourceFile, 'utf8'));
  return {
    unbackedDuplicates: findUnbackedDuplicateParagraphs(srcRaw, data),
    sourceAbsentEllipses: findSourceAbsentEllipses(srcRaw, data),
    crossPageSplits: findCrossPageSplitIssues(srcRaw, data, { vol }),
  };
}

function findEnglishResidueDetails(data) {
  const matches = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      const m = findEnResidueMatches(text);
      if (m.length > 0) {
        matches.push({ key: `${pg}.${i}`, words: m, text: text.slice(0, 100) });
      }
    });
  }
  return matches;
}

function findEnglishSlangDetails(data) {
  const matches = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      const m = findEnSlangMatches(text);
      if (m.length > 0) {
        matches.push({ key: `${pg}.${i}`, matches: m, text: text.slice(0, 100) });
      }
    });
  }
  return matches;
}

function findPredicateDetails(data, pred) {
  const matches = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      if (pred(text)) {
        matches.push({ key: `${pg}.${i}`, text: text.slice(0, 100) });
      }
    });
  }
  return matches;
}

function findTranslatorNotesDetails(data) {
  const re = new RegExp(TN_RE.source, 'u');
  const matches = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      if (re.test(text)) {
        matches.push({ key: `${pg}.${i}`, text: text.slice(0, 100) });
      }
    });
  }
  return matches;
}

function findUnbalancedDelimDetails(data, open, close) {
  const matches = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      if (hasUnbalancedDelim(text, open, close)) {
        matches.push({ key: `${pg}.${i}`, text: text.slice(0, 100) });
      }
    });
  }
  return matches;
}

function findPatternDetails(data, re) {
  const matches = [];
  for (const [pg, arr] of Object.entries(data)) {
    arr.forEach((text, i) => {
      const m = text.match(re);
      if (m && m.length > 0) {
        matches.push({ key: `${pg}.${i}`, matches: m, text: text.slice(0, 100) });
      }
    });
  }
  return matches;
}

function generateMarkdownSummary(result, violations, options) {
  const lines = [];
  lines.push('### Çeviri Kalite Kapısı Raporu (QC Matrix)');
  lines.push('');
  lines.push(`**Mod**: ${options.strict ? 'Strict (Sıkı)' : 'Standart'}${options.checkRegression ? ' + Regresyon Kapısı' : ''}`);
  lines.push('');
  lines.push('| Cilt | Paragraf | Ort. Puan | Taban Çizgisi | 3+ Puanlı | Calque | Durum |');
  lines.push('|---|---|---|---|---|---|---|');

  for (const vol of Object.keys(result)) {
    const r = result[vol];
    const status = r.fails.length === 0 ? '✓ Başarılı' : `✗ Başarısız (${r.fails.length} ihlal)`;
    const baseAvg = r.baseline && r.baseline.avg !== undefined ? r.baseline.avg.toFixed(2) : '-';
    const calqueVal = r.quality.calques !== undefined ? r.quality.calques : 0;
    lines.push(`| ${r.label} | ${r.quality.total} | ${r.quality.avg.toFixed(2)} | ${baseAvg} | ${r.quality.flagged} | ${calqueVal} | ${status} |`);
  }

  lines.push('');

  if (violations.length > 0) {
    lines.push('#### Tespit Edilen İhlaller');
    for (const v of violations) {
      lines.push(`- **Cilt ${v.vol}**:`);
      for (const f of v.fails) {
        const detailStr = f.details && f.details.length ? ` — ${JSON.stringify(f.details.slice(0, 3))}` : '';
        lines.push(`  - ✗ ${f.label}: ${f.value}${f.baseline !== undefined ? ` (taban: ${f.baseline})` : ''}${detailStr}`);
      }
    }
  } else {
    lines.push('✓ Tüm kalite kontrolleri ve şema kuralları eşikler içinde geçti.');
  }

  return lines.join('\n');
}

function main() {
  const { json, update, strict, checkRegression, selected } = parseArgs();
  const baseline = fs.existsSync(BASELINE_FILE) ? JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) : {};
  const result = {};
  const violations = [];

  for (const vol of selected) {
    const cfg = VOLUMES[vol];
    if (!cfg) {
      violations.push({ vol, fails: [{ label: 'bilinmeyen cilt', value: vol }] });
      continue;
    }

    const relFile = cfg.tr;
    const absFile = path.resolve(ROOT, relFile);
    if (!fs.existsSync(absFile)) {
      violations.push({ vol, fails: [{ label: 'dosya yok', value: relFile }] });
      continue;
    }

    // 1. JSON Şema Doğrulama
    const schemaRes = validateSchema(absFile);
    if (!schemaRes.ok) {
      const fails = schemaRes.errors.map((err) => ({ label: 'şema hatası', value: err }));
      result[vol] = {
        label: cfg.label,
        file: relFile,
        verify: [],
        quality: { avg: 0, flagged: 0, total: 0 },
        fails,
        baseline: {},
      };
      violations.push({ vol, fails });
      continue;
    }

    const data = schemaRes.data;
    const verifyData = runVerify(absFile);
    const q = evaluateData(data);
    const base = baseline[vol] || {};

    const hardFails = [];

    // 1b. chapters.json Şema, Kanonik Etiket, titles{} Eşliği ve Terminoloji Kapısı
    const chaptersRes = validateChaptersFile(REGISTRY[vol] && REGISTRY[vol].titlesFile, vol);
    if (!chaptersRes.ok) {
      hardFails.push(...chaptersRes.fails);
    }

    // 1b2. Gövde metni sözlük (data/glossary.json) terminoloji kapısı
    const bodyGlossaryIssues = findBodyGlossaryViolations(data);
    if (bodyGlossaryIssues.length > 0) {
      hardFails.push({
        label: 'sözlük / terminoloji ihlali (gövde metni)',
        value: bodyGlossaryIssues.length,
        details: bodyGlossaryIssues,
      });
    }

    // 1c. İllüstrasyon ve Görsel Varlık Bütünlüğü Kapısı (Cilt 4 – 12)
    const illusRes = validateVolumeIllustrations(vol);
    if (!illusRes.ok) {
      hardFails.push(...illusRes.fails);
    }

    // 2. Sıfır Tolerans Doğrulama Kontrolleri
    for (const row of verifyData.rows) {
      // "ÇN:" bilinçli çevirmen notlarıdır; yalnızca İngilizce "TN:" kusur sayılır.
      if (row[2].includes('(ÇN)')) continue;
      // Japonca çift üç nokta ve tilde/dalga sıfır tolerans kapısı yalnızca temizlenmiş ciltlerde (6–8) zorunludur.
      if (JP_PUNCTUATION_ZERO_TOLERANCE.has(row[2]) && !ENFORCED_JP_PUNCTUATION_VOLUMES.has(String(vol))) {
        continue;
      }
      if (ZERO_TOLERANCE.some((z) => row[2].includes(z)) && row[1] > 0) {
        let details = [];
        if (row[2].includes('İngilizce kalıntı')) {
          details = findEnglishResidueDetails(data);
        } else if (row[2].includes('çevirmen notu')) {
          details = findTranslatorNotesDetails(data);
        } else if (row[2].includes('ters / dengesiz tek tırnak')) {
          details = findPredicateDetails(data, hasBrokenSingleQuotes);
        } else if (row[2].includes('dengesiz parantez')) {
          details = findPredicateDetails(
            data,
            (t) => (t.match(/\(/g) || []).length !== (t.match(/\)/g) || []).length
          );
        } else if (row[2].includes('dengesiz süslü parantez')) {
          details = findUnbalancedDelimDetails(data, '{', '}');
        } else if (row[2].includes('dengesiz köşeli parantez')) {
          details = findUnbalancedDelimDetails(data, '[', ']');
        } else if (row[2].includes('Japonca köşe tırnağı')) {
          details = findPatternDetails(data, /[『』「」]/g);
        } else if (row[2].includes('Kiril kalıntısı')) {
          details = findPatternDetails(data, /\p{Script=Cyrillic}+/gu);
        } else if (row[2].includes('Japonca çift üç nokta')) {
          details = findPatternDetails(data, /……/g);
        } else if (row[2].includes('Japonca dalga/tilde')) {
          details = findPatternDetails(data, /[~〜]/g);
        } else if (row[2].includes('İngilizce argo kalıntısı')) {
          details = findEnglishSlangDetails(data);
        } else if (row[2].includes('ham yıldız imi (*)')) {
          details = findPredicateDetails(data, hasLiteralAsteriskProse);
        } else if (row[2].includes('Roshidere terminoloji/hitap ihlali')) {
          details = findPatternDetails(data, /(?<!\p{L})(?:Vice-Başkan(?:-san)?|Başkan(?:\s+Yardımcısı)?-(?:san|sama|kun|chan)|Öğrenci\s+Meclisi|Başkan\s+Vekili|Yarık-paisen|Rus\s+Deresi|Rusça\s+Cilve)(?!\p{L})/gui);
        } else if (row[2].includes('bozuk ek / kök birleşimi')) {
          details = findBrokenSuffixDetails(data);
        } else if (row[2].includes('filigran / reklam sızıntısı')) {
          details = findPredicateDetails(data, (t) => AD_RE.test(t));
        } else if (row[2].includes('köşeli dipnot kalıntısı')) {
          details = findPredicateDetails(data, (t) => LEAKED_FOOTNOTE_RE.test(t));
        } else if (row[2].includes('OCR çöp / bozuk dizgi')) {
          details = findPredicateDetails(data, isOcrGarbleParagraph);
        }
        hardFails.push({ label: row[2], value: row[1], details });
      }
    }

    // 3. Kapanmamış ve iç içe çift tırnak denetimi (bilinen istisnalar harici)
    const unclosedQuotes = findUnclosedQuotes(data, vol);
    if (unclosedQuotes.length > 0) {
      hardFails.push({
        label: 'kapanmamış tırnak',
        value: unclosedQuotes.length,
        details: unclosedQuotes.map((u) => `s${u.key}: ${u.text}`),
      });
    }
    const nestedQuotes = findNestedQuotes(data, vol);
    if (nestedQuotes.length > 0) {
      hardFails.push({
        label: 'iç içe çift tırnak',
        value: nestedQuotes.length,
        details: nestedQuotes.map((n) => `s${n.key}: ${n.text}`),
      });
    }
    const inlineDividers = findInlineSceneDividers(data);
    if (inlineDividers.length > 0) {
      hardFails.push({
        label: 'metinle birleşik sahne ayırıcı',
        value: inlineDividers.length,
        details: inlineDividers.map((d) => `s${d.key}: ${d.text}`),
      });
    }
    const mergedTurns = findMergedWhisperDialogueTurns(data);
    if (mergedTurns.length > 0) {
      hardFails.push({
        label: 'birleşik fısıltı/diyalog sırası',
        value: mergedTurns.length,
        details: mergedTurns.map((m) => `s${m.key}: ${m.text}`),
      });
    }
    const registerIssues = findRegisterViolations(data, vol);
    if (registerIssues.length > 0) {
      hardFails.push({
        label: 'hitap kipi ihlali (sen/siz)',
        value: registerIssues.length,
        details: registerIssues.map((r) => `s${r.key} [${r.kind}]: ${r.text}`),
      });
    }

    // 3b. Kaynak metin fan-kredi / reklam sızıntısı, kopuk PDF ligatür ve iki dilli anlam/kutupluluk kapısı
    if (vol !== '4') {
      const sourceAdHits = scanSourceAds(vol);
      if (sourceAdHits.length > 0) {
        hardFails.push({
          label: 'kaynak metinde fan-kredi / reklam sızıntısı',
          value: sourceAdHits.length,
          details: sourceAdHits.map((h) => `s.${h.page}: ${h.lines[0].slice(0, 95)}`),
        });
      }
    }
    const sourceLigatures = findSourceLigatureViolations(vol);
    if (sourceLigatures.length > 0) {
      hardFails.push({
        label: 'kaynak metinde kopuk PDF ligatürü',
        value: sourceLigatures.length,
        details: sourceLigatures.map((h) => `s.${h.page}: ${h.snippet}`),
      });
    }
    const meaningIssues = findSemanticMeaningViolations(vol, data);
    if (meaningIssues.length > 0) {
      hardFails.push({
        label: 'anlam / kutupluluk (polarity) ihlali',
        value: meaningIssues.length,
        details: meaningIssues.map((m) => `s${m.trKey} [${m.kind}]: ${m.tr.slice(0, 95)}`),
      });
    }
    const { unbackedDuplicates, sourceAbsentEllipses, crossPageSplits } =
      findVolumeFidelityStructuralIssues(vol, data);
    if (unbackedDuplicates.length > 0) {
      hardFails.push({
        label: 'kaynaksız yinelenen paragraf',
        value: unbackedDuplicates.length,
        details: unbackedDuplicates.map((d) => `s${d.firstKey} == s${d.secondKey}: ${d.text.slice(0, 95)}`),
      });
    }
    if (sourceAbsentEllipses.length > 0) {
      hardFails.push({
        label: 'kaynaksız üç nokta paragrafı',
        value: sourceAbsentEllipses.length,
        details: sourceAbsentEllipses.map((e) => `s${e.key} [${e.kind}]: ${e.text}`),
      });
    }
    if (crossPageSplits.length > 0) {
      hardFails.push({
        label: 'sayfalar arası bozuk cümle bölünmesi',
        value: crossPageSplits.length,
        details: crossPageSplits.map(
          (c) => `s${c.prevKey} -> s${c.nextKey} [${c.reasons.join(', ')}]: ${c.trPrev.slice(-50)} // ${c.trNext.slice(0, 50)}`
        ),
      });
    }

    // 4. Yama Doğrulama ve Regresyon (tüm ciltlerin patches*.json defterleri için)
    const patchFileName = vol === '4' ? 'patches.json' : `patches${REGISTRY[vol].slug}.json`;
    const patchesFile = path.join(ROOT, 'scripts', patchFileName);
    if (fs.existsSync(patchesFile)) {
      try {
        const patches = JSON.parse(fs.readFileSync(patchesFile, 'utf8'));
        const patchRes = validatePatches(patches, data, { dryRun: true, volumeKey: vol });
        if (!patchRes.ok) {
          hardFails.push({
            label: 'geçersiz yama formatı / regresyonu',
            value: patchRes.errors.length,
            details: patchRes.errors,
          });
        }
      } catch (e) {
        hardFails.push({ label: 'yama dosyası hatası', value: e.message });
      }
    }

    // 5. Kalite Puanı Eşik ve Regresyon Kapısı
    const calqueDetails = (q.calqueRows || [])
      .slice(0, 10)
      .map((r) => `s${r.key} [${(r.calqueNotes || []).join(', ')}]: ${r.text.slice(0, 95)}`);
    if (strict) {
      if (cfg.maxAvgStrict !== undefined && q.avg > cfg.maxAvgStrict) {
        hardFails.push({
          label: 'ortalama puan (strict limit aşıldı)',
          value: q.avg,
          baseline: cfg.maxAvgStrict,
        });
      }
      if (base.avg !== undefined && q.avg > base.avg + 0.01) {
        hardFails.push({
          label: 'ortalama puan regresyonu (strict)',
          value: q.avg,
          baseline: base.avg,
        });
      }
      if (base.flagged !== undefined && q.flagged > base.flagged) {
        hardFails.push({
          label: '3+ puanlı paragraf regresyonu (strict)',
          value: q.flagged,
          baseline: base.flagged,
        });
      }
      if (base.calques !== undefined && q.calques > base.calques) {
        hardFails.push({
          label: 'çeviri kalıbı (calque) bütçesi aşıldı (strict)',
          value: q.calques,
          baseline: base.calques,
          details: calqueDetails,
        });
      }
    } else if (checkRegression) {
      if (base.avg !== undefined && q.avg > base.avg) {
        hardFails.push({
          label: 'ortalama puan regresyonu',
          value: q.avg,
          baseline: base.avg,
        });
      }
      if (base.flagged !== undefined && q.flagged > base.flagged) {
        hardFails.push({
          label: '3+ puanlı paragraf regresyonu',
          value: q.flagged,
          baseline: base.flagged,
        });
      }
      if (base.calques !== undefined && q.calques > base.calques) {
        hardFails.push({
          label: 'çeviri kalıbı (calque) regresyonu',
          value: q.calques,
          baseline: base.calques,
          details: calqueDetails,
        });
      }
    } else {
      if (base.avg !== undefined && q.avg > base.avg + 0.03) {
        hardFails.push({ label: 'ortalama puan', value: q.avg, baseline: base.avg });
      }
      if (base.flagged !== undefined && q.flagged > base.flagged + 5) {
        hardFails.push({ label: '3+ puanlı paragraf', value: q.flagged, baseline: base.flagged });
      }
      if (base.calques !== undefined && q.calques > base.calques) {
        hardFails.push({
          label: 'çeviri kalıbı (calque) bütçesi aşıldı',
          value: q.calques,
          baseline: base.calques,
          details: calqueDetails,
        });
      }
    }

    result[vol] = {
      label: cfg.label,
      file: relFile,
      verify: verifyData.rows.map(([label, value, note]) => ({ label: note || label, value })),
      quality: { avg: q.avg, flagged: q.flagged, calques: q.calques, total: q.total },
      fails: hardFails,
      baseline: base,
    };

    if (hardFails.length > 0) {
      violations.push({ vol, fails: hardFails });
    }

    if (update) {
      baseline[vol] = { avg: q.avg, flagged: q.flagged, calques: q.calques, paragraphs: q.total };
    }
  }

  if (update) {
    fs.writeFileSync(BASELINE_FILE, JSON.stringify(baseline, null, 1) + '\n');
    console.log('✓ Taban çizgisi güncellendi: data/qc_baseline.json');
  }

  const markdownSummary = generateMarkdownSummary(result, violations, { strict, checkRegression });

  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdownSummary + '\n\n');
    } catch (err) {
      console.error('Uyarı: GITHUB_STEP_SUMMARY yazılamadı:', err.message);
    }
  }

  if (json) {
    console.log(
      JSON.stringify(
        {
          ok: violations.length === 0,
          strict,
          checkRegression,
          result,
          violations,
          baseline,
        },
        null,
        2
      )
    );
  } else {
    for (const vol of Object.keys(result)) {
      const r = result[vol];
      console.log('\n== ' + r.label + ' (' + r.file + ')');
      console.log(
        '   paragraf:',
        r.quality.total,
        '| ortalama puan:',
        r.quality.avg,
        '| 3+ puanlı:',
        r.quality.flagged,
        '| calque:',
        r.quality.calques ?? 0
      );

      const displayKeys = [
        'çift nokta',
        '"?." kalıbı',
        'bitişik/imla hatası',
        'düz tırnak',
        'dengesiz süslü parantez',
        'dengesiz köşeli parantez',
        'Japonca köşe tırnağı',
        'Kiril kalıntısı',
        'İngilizce kalıntı',
        'çevirmen notu',
      ];
      for (const k of displayKeys) {
        const row = r.verify.find((x) => x.label.includes(k));
        if (row) console.log('   ' + k.padEnd(24), row.value);
      }

      if (r.fails.length > 0) {
        console.log('\n   ✗ Kusurlar ve Regresyon İhlalleri:');
        r.fails.forEach((f) => {
          console.log(
            '     - ' + f.label + ':',
            f.value,
            f.baseline !== undefined ? '(taban/sınır: ' + f.baseline + ')' : ''
          );
          if (f.details && f.details.length) {
            f.details.slice(0, 5).forEach((d) => console.log('       ' + (typeof d === 'string' ? d : JSON.stringify(d))));
          }
        });
      } else {
        console.log('   ✓ Tüm eşikler içinde');
      }
    }
  }

  process.exit(violations.length === 0 ? 0 : 1);
}

if (require.main === module) {
  main();
}

module.exports = {
  VOLUMES,
  TITLE_TERMINOLOGY_RE,
  MIN_VOLUME_ILLUSTRATIONS,
  MIN_VOLUME_FRONT_ILLUSTRATIONS,
  MIN_VOLUME_BODY_ILLUSTRATIONS,
  KNOWN_PAGE_SPLIT_QUOTES,
  KNOWN_NESTED_QUOTES,
  KNOWN_REGISTER_EXCEPTIONS,
  validateSchema,
  validateChaptersFile,
  buildGlossaryForbiddenRules,
  findBodyGlossaryViolations,
  findBrokenSuffixDetails,
  validateVolumeIllustrations,
  findUnclosedQuotes,
  findNestedQuotes,
  findInlineSceneDividers,
  findMergedWhisperDialogueTurns,
  findRegisterViolations,
  findSourceLigatureViolations,
  findSemanticMeaningViolations,
  findVolumeUnbackedDuplicates,
  findEnglishResidueDetails,
  findTranslatorNotesDetails,
  findUnbalancedDelimDetails,
  findPatternDetails,
  generateMarkdownSummary,
};
