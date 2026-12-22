// Bağımlılıksız basit sunucu — http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const {
  ART_SEED_PATH,
  getSeedArtPack,
  hasSeedArtPage,
  isSeedIllustrationPage,
  getSeedArtWebpBuffer,
} = require('./scripts/lib/art_seed');

const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const TR_CHAPTER = {
  prologue: 'Önsöz',
  epilogue: 'Sonsöz',
  afterword: 'Sonsöz',
  interlude: 'Ara Bölüm',
};

const VOLUME_KEYS = ['4', '4.5', '5', '6', '7', '8', '9', '9.5', '10', '11', '12'];

// Cilt başına kaynak listesi (tek doğru kaynak: data/sources.json)
const SOURCES = require(path.join(ROOT, 'data', 'sources.json'));
const sourcesOf = (k) => (Array.isArray(SOURCES[k]) ? SOURCES[k] : []);
const flipOf = (k) => {
  const s = sourcesOf(k).find((x) => x.embed);
  return s ? s.url : null;
};
const sourceOf = (k) => (sourcesOf(k)[0] ? sourcesOf(k)[0].url : null);

const VOLUMES = Object.fromEntries(
  VOLUME_KEYS.map((k) => {
    if (k === '4') {
      return [
        '4',
        {
          key: '4',
          dataDir: 'data',
          imgPrefix: '/pages/',
          volume: 'Cilt 4',
          titlesFile: path.join(ROOT, 'data/chapters.json'),
          flip: flipOf('4'),
          source: sourceOf('4'),
          sources: sourcesOf('4'),
        },
      ];
    }
    const suffix = k.replace('.', '');
    return [
      k,
      {
        key: k,
        dataDir: `data${suffix}`,
        imgPrefix: `/pages${suffix}/`,
        volume: `Cilt ${k}`,
        titlesFile: path.join(ROOT, `data${suffix}/chapters.json`),
        flip: flipOf(k),
        source: sourceOf(k),
        sources: sourcesOf(k),
      },
    ];
  })
);

const GOLDENAGATO_FOOTER_RE =
  /Page\s+\d+\s*Goldenagato[^\n]*|Goldenagato\s*\|\s*mp4directs\s*\.\s*com/giu;

const CHAPTER_HEADING_START_RE =
  /^\s*(?:Prologue|Epilogue|Afterword|Interlude|Side\s+Story|Short\s+Story|Bonus|Chapter\s+\d+)\s*(?:[:–—-]|\r?\n|$)/iu;

const TN_OPEN_AT_START_RE = /^[(\uff08]\s*(?:TN|T\/N|TL\s*Note)\s*:/iu;

const ANCHORED_PAGE_WATERMARK_RE =
  /^\s*(?:About\s+the\s+Translators|Fan\s+Translator['’]?s?\s+Note|Çevirmen\s+Hakkında|Hayran\s+Çevirmen\p{L}*\s+Notu|TLed\s+and\s+Edited\s+by\s*:\s*NaCl|(?:Hello\s*,\s*)?I['’]m\s+NaCl,\s+one\s+of\s+the\s+fan\s+translators|(?:Merhaba\s*,\s*)?ben\s+NaCl\b|(?:Translation|Çeviri)\s*,\s*(?:EPUB|PDF)\s*:\s*NaCl)\b/imu;

const PAGE_WATERMARK_SIGNAL_RES = [
  /(?<!\p{L})TLed\s+and\s+Edited\s+by\s*:\s*NaCl(?!\p{L})/iu,
  /(?<!\p{L})(?:I['’]m\s+NaCl,\s+one\s+of\s+the\s+fan\s+translators|ben\s+NaCl)(?!\p{L})/iu,
  /(?<!\p{L})(?:Translation|Çeviri)\s*,\s*(?:EPUB|PDF)\s*:\s*NaCl(?!\p{L})/iu,
  /(?<!\p{L})(?:solely|strictly)\s+non-profit(?!\p{L})/iu,
  /(?<!\p{L})do\s+not\s+reupload(?!\p{L})/iu,
  /(?<!\p{L})reprint\s+or\s+resell(?!\p{L})/iu,
  /(?<!\p{L})ad-link\s+shorteners(?!\p{L})/iu,
  /(?<!\p{L})other\s+series\s+we\s+fan\s+translate(?!\p{L})/iu,
  /(?<!\p{L})(?:fandom\s+discord|join\s+our\s+discord|discord\.gg\/)/iu,
  /(?<!\p{L})(?:ko-fi(?:\.com|\s+links?)|patreon\.com)/iu,
  /(?<!\p{L})(?:victim\s+mentality\s+bullshit|mağdur\s+edebiyatı\s+(?:zırvası|palavrası))(?!\p{L})/iu,
  /(?<!\p{L})(?:emulate\s+the\s+attitude\s+and\s+personality\s+of\s+this\s+chapter|bölümün\s+anlatıcısının\s+tavrını\s+ve\s+kişiliğini\s+taklit)/iu,
  /(?<!\p{L})KADOKAWA\s+CORPORATION(?!\p{L})/iu,
  /(?<!\p{L})(?:All\s+rights\s+reserved|Tüm\s+hakları\s+saklıdır)(?!\p{L})/iu,
  /(?<!\p{L})(?:lightnovelreader\s*\.\s*me|glucosetl\.(?:xyz|wordpress\.com))/iu,
];

const LINE_WATERMARK_OR_NOTE_RE =
  /(?:^\s*\[\d+\]\s*:|^\s*[(\uff08]?\s*(?:TN|T\/N|TL\s*Note)\s*:|Glucose\s+Translations?|Glikoz\s+Çeviri\p{L}*|glucosetl\.xyz|glucosetl\.wordpress\.com|discord\.gg\/|ko-fi\.com|patreon\.com|zerobooks|mp4directs\s*\.\s*com|Goldenagato|lightnovelreader)/iu;

const LINE_UNANCHORED_RANT_RE =
  /(?:victim\s+mentality\s+bullshit|emulate\s+the\s+attitude\s+and\s+personality\s+of\s+this\s+chapter|bölümün\s+anlatıcısının\s+tavrını\s+ve\s+kişiliğini\s+taklit|mağdur\s+edebiyatı\s+(?:zırvası|palavrası))/iu;

const RUNTIME_SCENE_DIVIDER_OCR_RE =
  /^(?:\{?\d*\s*)?(?:wh\s*ok|we\s*ok|wr\s*ok|wt\s*wk|wf\s*k|wT\s*k|aw\s*Sek|wae\s*ponnn|WTk|Vay\s+ponnn)(?:\s+\d+\)?)?$/iu;

const BALANCED_KAOMOJI_RE =
  /(?:¯\\_\([ツシ]\)_\/¯|[(\uff08](?:\s*(?:[\^><;:*~°¬´`'-.][_.ωд▽□﹏~oO0-][\^><;:*~°¬´`'-.]|[TToOxXvV°][_.ωд▽□﹏~-][TToOxXvV°]|(?=\s*\S\s*\S)[\^*•°≧≦⁄╯︵┻━´`▽ωд□﹏~\s]{2,12})\s*)[)\uff09][╯ﾉ/\\]?)/gu;

function stripQuotedDialogueSpans(text) {
  return String(text || '')
    .replace(/“[^”]*”|"[^"]*"|(?<!\p{L})‘[^’]*’|\{[^}]*\}|«[^»]*»|「[^」]*」|『[^』]*』/gu, ' ')
    .replace(/^\s*[“"«「『][^”"»」』\r\n]*$/gmu, ' ');
}

function isWatermarkPage(rawText) {
  const raw = String(rawText || '').trim();
  if (!raw) return false;
  if (ANCHORED_PAGE_WATERMARK_RE.test(raw)) return true;
  const unquoted = stripQuotedDialogueSpans(raw);
  let hits = 0;
  for (const re of PAGE_WATERMARK_SIGNAL_RES) {
    if (re.test(unquoted)) {
      hits += 1;
      if (hits >= 2) return true;
    }
  }
  return false;
}

function isLineWatermarkOrNote(line) {
  const s = String(line || '').trim();
  if (!s) return false;
  if (LINE_WATERMARK_OR_NOTE_RE.test(s)) return true;
  const unquoted = stripQuotedDialogueSpans(s).trim();
  if (!unquoted) return false;
  return LINE_UNANCHORED_RANT_RE.test(unquoted);
}

function stripBalancedTranslatorNotes(rawText, state = { depth: 0, carryPages: 0 }, isChapterStart = false) {
  const s = String(rawText || '').replace(GOLDENAGATO_FOOTER_RE, '');
  if (isChapterStart || CHAPTER_HEADING_START_RE.test(s)) {
    state.depth = 0;
    state.carryPages = 0;
  }

  let out = '';
  let strippedJustClosed = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (state.depth > 0) {
      if (ch === '(' || ch === '（') {
        state.depth += 1;
      } else if (ch === ')' || ch === '）') {
        state.depth -= 1;
        if (state.depth === 0) {
          state.carryPages = 0;
          strippedJustClosed = true;
        }
      }
      continue;
    }

    if ((ch === '(' || ch === '（') && TN_OPEN_AT_START_RE.test(s.slice(i))) {
      state.depth = 1;
      state.carryPages = 0;
      strippedJustClosed = false;
      continue;
    }

    if (strippedJustClosed) {
      if (ch === ' ' || ch === '\t') {
        let j = i;
        while (j < s.length && (s[j] === ' ' || s[j] === '\t')) j++;
        const next = s[j] || '';
        if (next && /[,.;:!?…)”"’\]}]/.test(next)) {
          out = out.replace(/[ \t]+$/, '');
          i = j - 1;
          strippedJustClosed = false;
          continue;
        }
      } else if (/[,.;:!?…)”"’\]}]/.test(ch)) {
        out = out.replace(/[ \t]+$/, '');
      } else if (out.length > 0 && /[^\s([“"‘{«「『]/.test(out[out.length - 1]) && /[^\s,.;:!?…)”"’\]}]/.test(ch)) {
        out += ' ';
      }
      strippedJustClosed = false;
    }

    out += ch;
  }

  if (state.depth > 0) {
    state.carryPages += 1;
    if (state.carryPages > 1) {
      state.depth = 0;
      state.carryPages = 0;
    }
  }

  return out;
}

function isRuntimeOcrGarbleParagraph(line) {
  const ln = String(line || '').trim();
  if (!ln) return true;
  if (ln === '⋆⋅☆⋅⋆' || ln === '◇' || ln === '* * *') return false;
  if (/^\s*ÇN\s*:/u.test(ln)) return false;
  if (/^(?:Page\s+)?\d{1,3}$/i.test(ln)) return true;
  if (/^(?:HEMERE|HMERE)\s+TIS\s+S+/i.test(ln) || /^MMLC\s+S+/i.test(ln) || /^v1\s+Ar\s+l\s+O-p/i.test(ln)) {
    return true;
  }
  if (/^(?:1\s+enel™?|ies\s+ato!|cases\s*;|i\)|on\s+ee|1S|ay\s+88|88\s+ay|nM|2a|2P|I\s+y|‘\s*e\s+I\s+laws\s+S)$/i.test(ln)) {
    return true;
  }
  const withoutKaomoji = ln.replace(BALANCED_KAOMOJI_RE, ' ');
  const hasKaomoji = withoutKaomoji !== ln;
  if (
    !hasKaomoji &&
    !/\d\s*\/\s*\d/.test(ln) &&
    /^[,;:.~*\-—–_\\/|()[\]{}@£™®©0-9\s]+$/.test(ln) &&
    !/^(?:\.{3}|…|\(\s*(?:\.{3}|…)\s*\))$/.test(ln)
  ) {
    return true;
  }
  if (/^uy$/.test(ln)) return true;

  const toks = ln.split(/\s+/).filter(Boolean);
  const letters = (ln.match(/\p{L}/gu) || []).length;
  const weirdSymbols = (withoutKaomoji.match(/[\\|<>@^_§«»]/g) || []).length;
  const unmatchedParen =
    (withoutKaomoji.match(/\(/g) || []).length !== (withoutKaomoji.match(/\)/g) || []).length;
  const shortToks = toks.filter((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length <= 2).length;

  if (/^[“"‘{].*[”"’}]$/u.test(ln) && weirdSymbols === 0) {
    return false;
  }
  if (toks.length >= 4) {
    if (weirdSymbols >= 1 && letters / ln.length < 0.55) return true;
    if (shortToks / toks.length >= 0.58 && (weirdSymbols >= 2 || (weirdSymbols >= 1 && unmatchedParen))) {
      return true;
    }
    if (weirdSymbols >= 3) return true;
    if (
      letters >= 2 &&
      toks.length >= 6 &&
      toks.filter((w) => w === 'I').length >= 3 &&
      shortToks / toks.length >= 0.85 &&
      letters / ln.length <= 0.52
    ) {
      return true;
    }
  }
  if (toks.length >= 2 && letters / ln.length < 0.42 && weirdSymbols >= 1) return true;
  return false;
}

function collectPageFootnoteIds(paras) {
  const ids = new Set();
  for (const raw of paras || []) {
    const s = String(raw || '');
    const re = /(?:^\s*|\s)\[(\d+)\]\s*:\s+\S/gmu;
    let m;
    while ((m = re.exec(s)) !== null) {
      ids.add(m[1]);
    }
  }
  return ids;
}

function filterCleanParagraphs(paras) {
  const footnoteIds = collectPageFootnoteIds(paras);
  const out = [];
  for (const raw of paras) {
    let p = stripBalancedTranslatorNotes(String(raw || ''))
      .replace(/\s*\[\d+\]\s*:\s+[^\n]+$/gu, '')
      .replace(/[ \t]*\[(\d+)\](?!\s*:)/g, (match, id, offset, str) => {
        if (!footnoteIds.has(id)) return match;
        const next = str[offset + match.length] || '';
        if (next && /[,.;:!?…)”"’\]}]/.test(next)) return '';
        return /^[ \t]/.test(match) ? ' ' : '';
      })
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{2,}/g, '\n')
      .trim();
    if (!p) continue;
    if (RUNTIME_SCENE_DIVIDER_OCR_RE.test(p)) {
      out.push('⋆⋅☆⋅⋆');
      continue;
    }
    if (isLineWatermarkOrNote(p)) continue;
    if (isRuntimeOcrGarbleParagraph(p)) continue;
    out.push(p);
  }
  return out;
}

function isUsableSourcePage(rawText, cleanEnParas, isLegacy = false) {
  const raw = String(rawText || '').trim();
  if (!raw) return false;
  if (isWatermarkPage(raw)) return false;
  if (!cleanEnParas.length) return false;

  const joined = cleanEnParas.join(' ').replace(/\s+/g, ' ').trim();
  if (!joined) return false;
  const words = joined.split(' ').filter(Boolean);
  const alpha = words.filter((w) => /[\p{L}]{3,}/u.test(w)).length;

  if (isLegacy) {
    return words.length >= 6 && alpha / words.length >= 0.4;
  }

  // Yapılandırılmış bölümlerde kısa replikleri/sahne ayırıcılarını koru, OCR çöp sayfalarını ele
  if (joined === '⋆⋅☆⋅⋆' || joined === '◇' || /[“"‘'{…!?]/.test(joined)) {
    return words.length >= 1 && (words.length < 4 || alpha / words.length >= 0.35);
  }
  if (words.length < 2) return false;
  if (words.length >= 4 && alpha / words.length < 0.4) return false;
  return true;
}

function buildBook(opt = {}) {
  const dataDir = opt.dataDir || 'data';
  const imgPrefix = opt.imgPrefix || '/pages/';
  const volume = opt.volume || 'Cilt 4';
  const titlesFile = opt.titlesFile || path.join(ROOT, dataDir, 'chapters.json');
  const seedVolKey =
    opt.key === '4' || opt.key === '4.5'
      ? opt.key
      : dataDir === 'data'
        ? '4'
        : dataDir === 'data45'
          ? '4.5'
          : null;

  const source = JSON.parse(fs.readFileSync(path.join(ROOT, dataDir, 'source.json'), 'utf8'));
  const trFile = path.join(ROOT, dataDir, 'paragraphs_final.json');
  const tr = JSON.parse(fs.readFileSync(trFile, 'utf8'));

  let titlesMeta = {};
  try {
    titlesMeta = JSON.parse(fs.readFileSync(titlesFile, 'utf8'));
  } catch {}

  const hasStructuredChapters = Array.isArray(titlesMeta.chapters) && titlesMeta.chapters.length > 0;

  // PDF/tarama sayfa eşlemesi (varsa): data<X>/scan_map.json -> { map: [pdfSayfa...], dir: 'scan' }
  let scanMap = null;
  try {
    scanMap = JSON.parse(fs.readFileSync(path.join(ROOT, dataDir, 'scan_map.json'), 'utf8'));
  } catch {}

  const chapterStartPages = new Set(
    hasStructuredChapters ? titlesMeta.chapters.map((c) => c.startPage || c.page).filter(Boolean) : []
  );
  const tnState = { depth: 0, carryPages: 0 };

  const pages = source.map((p) => {
    const key = String(p.page);
    const isPending = Boolean(p.pending);
    const rawTrParas = Array.isArray(tr[key]) ? tr[key].filter(Boolean) : [];
    const cleanedSourceText = stripBalancedTranslatorNotes(
      String(p.text || ''),
      tnState,
      chapterStartPages.has(p.page)
    );
    const rawEnParas = cleanedSourceText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const watermarkPage = isWatermarkPage(String(p.text || '')) || isWatermarkPage(rawTrParas.join('\n'));
    const enParas = watermarkPage ? [] : filterCleanParagraphs(rawEnParas);
    const trParas = watermarkPage ? [] : filterCleanParagraphs(rawTrParas);

    const fileName = String(p.page).padStart(3, '0') + '.webp';
    const imgUrl = imgPrefix + fileName;

    if (hasStructuredChapters) {
      const relDiskPath = path.join(PUB, imgUrl.replace(/^\/+/, ''));
      const hasDiskImg = fs.existsSync(relDiskPath);
      const usable = !isPending && !watermarkPage && isUsableSourcePage(p.text, enParas, false);
      const activeEn = usable ? enParas : [];
      const activeTr = usable ? trParas : [];
      const cleanLen = activeEn.join(' ').replace(/\s+/g, ' ').trim().length;
      const art = !isPending && hasDiskImg && (cleanLen < 220 || activeTr.length === 0);
      const scanN = scanMap && Array.isArray(scanMap.map) ? scanMap.map[p.page - 1] || null : null;
      const scanImg = scanN
        ? imgPrefix.replace(/\/$/, '') + '/' + (scanMap.dir || 'scan') + '/' + String(scanN).padStart(3, '0') + '.webp'
        : null;
      const item = {
        n: p.page,
        img: hasDiskImg ? imgUrl : null,
        tr: activeTr,
        en: activeEn,
        art,
        hasImg: hasDiskImg,
      };
      if (scanImg) {
        const hasScanFile = fs.existsSync(path.join(PUB, scanImg.replace(/^\/+/, '')));
        if (hasScanFile) {
          item.scanN = scanN;
          item.scan = scanImg;
          item.hasImg = true;
        }
      }
      if (isPending) item.pending = true;
      return item;
    }

    // Geriye dönük Cilt 4 / Cilt 4.5 davranışı (filigran + OCR çöp süzgeci + gömülü illüstrasyon çekirdeği ile birlikte)
    const usable = !watermarkPage && isUsableSourcePage(p.text, enParas, true);

    const cleanLen = enParas
      .join(' ')
      .replace(/Page\s+\d+/gi, '')
      .replace(/Goldenagato.*$/gim, '')
      .replace(/\s+/g, ' ')
      .trim().length;

    const scanN2 = scanMap && Array.isArray(scanMap.map) ? scanMap.map[p.page - 1] || null : null;
    const scanImg2 = scanN2
      ? imgPrefix.replace(/\/$/, '') + '/' + (scanMap.dir || 'scan') + '/' + String(scanN2).padStart(3, '0') + '.webp'
      : null;
    const hasScanFile = scanImg2 ? fs.existsSync(path.join(PUB, scanImg2.replace(/^\/+/, ''))) : false;
    const hasDiskImg = fs.existsSync(path.join(PUB, imgUrl.replace(/^\/+/, '')));
    const hasSeedArt = seedVolKey ? hasSeedArtPage(seedVolKey, p.page) : false;
    const isSeedIllust = seedVolKey ? isSeedIllustrationPage(seedVolKey, p.page) : true;
    const hasImgAsset = hasScanFile || hasDiskImg || hasSeedArt;
    const art =
      !watermarkPage &&
      hasImgAsset &&
      isSeedIllust &&
      p.page > 3 &&
      (cleanLen < 220 || !usable || trParas.length === 0);

    return {
      n: p.page,
      img: art ? imgUrl : null,
      tr: usable ? trParas : [],
      en: usable ? enParas : [],
      art,
      hasImg: hasImgAsset,
      ...(scanImg2 && hasScanFile ? { scanN: scanN2, scan: scanImg2 } : {}),
    };
  });

  let chapters = [];
  if (hasStructuredChapters) {
    chapters = titlesMeta.chapters.map((c) => {
      const entry = {
        page: c.startPage || c.page || 1,
        label: c.label || 'Bölüm',
        title: c.title || c.enTitle || '',
      };
      if (c.pending) {
        entry.pending = true;
        entry.statusNote = c.statusNote || 'Kaynak çeviri henüz tamamlanmadı ([Translation In Progress]).';
      }
      return entry;
    });
    if (chapters.length === 0 || chapters[0].page > 1) {
      chapters.unshift({ page: 1, label: 'Başlangıç', title: 'Kapak ve görseller' });
    }
  } else {
    chapters = [{ page: 1, label: 'Başlangıç', title: 'Kapak ve görseller' }];
    for (const p of pages) {
      const first = (p.en[0] || '').replace(/\s+/g, ' ');
      const m = first.match(/^(Prologue|Epilogue|Afterword|Interlude|Chapter\s+(\d+))\s*[:–—-]/i);
      if (!m) continue;
      const isNum = !!m[2];
      const key = isNum ? 'Chapter ' + m[2] : m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
      const label = isNum ? 'Bölüm ' + m[2] : TR_CHAPTER[m[1].toLowerCase()] || m[1];
      const rest = first.slice(m[0].length).replace(/^[\s:–—-]+/, '');
      const title = titlesMeta[key] || rest.slice(0, 70);
      chapters.push({ page: p.n, label, title });
    }
  }

  // Bu ciltte sayfa taraması var mı? (sayfaların en az yarısı diskte ise "taranmış" sayılır;
  // tek tek eksik sayfalar arayüzde kart olarak gösterilir)
  const imgCount = pages.filter((p) => p.hasImg).length;
  const scan = pages.length > 0 && imgCount * 2 >= pages.length;
  const flip = opt.flip || null;
  const sourceUrl = opt.source || null;
  const sources = Array.isArray(opt.sources) ? opt.sources : [];

  return {
    title: 'Alya Bazen Duygularını Rusça Saklar',
    volume,
    total: pages.length,
    chapters,
    pages,
    scan,
    flip,
    source: sourceUrl,
    sources,
  };
}

function getVolumeMtimeInfo(key) {
  const cfg = VOLUMES[key];
  const dataDir = path.join(ROOT, cfg.dataDir);
  const files = [
    path.join(dataDir, 'source.json'),
    path.join(dataDir, 'paragraphs_final.json'),
    cfg.titlesFile || path.join(dataDir, 'chapters.json'),
    path.join(dataDir, 'scan_map.json'),
    path.join(ROOT, 'data', 'sources.json'),
    ...(key === '4' || key === '4.5' ? [ART_SEED_PATH] : []),
  ];
  let mtimeMs = 0;
  const sigParts = [];
  for (const fp of files) {
    try {
      const st = fs.statSync(fp);
      if (st.mtimeMs > mtimeMs) mtimeMs = st.mtimeMs;
      sigParts.push(`${st.mtimeMs}:${st.size}`);
    } catch {
      sigParts.push('missing');
    }
  }
  return { mtimeMs, mtimeSig: sigParts.join('|') };
}

function resolveVolumeBuildOptions(key) {
  const base = VOLUMES[key];
  try {
    const rawSources = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'sources.json'), 'utf8'));
    const sources = Array.isArray(rawSources[key]) ? rawSources[key] : [];
    const flipEntry = sources.find((x) => x.embed);
    return {
      ...base,
      sources,
      flip: flipEntry ? flipEntry.url : null,
      source: sources[0] ? sources[0].url : null,
    };
  } catch {
    return base;
  }
}

function packBook(key, mtimeInfo = getVolumeMtimeInfo(key)) {
  const b = buildBook(resolveVolumeBuildOptions(key));
  const json = Buffer.from(JSON.stringify(b));
  return {
    book: b,
    json,
    gzip: zlib.gzipSync(json),
    mtimeMs: mtimeInfo.mtimeMs,
    mtimeSig: mtimeInfo.mtimeSig,
  };
}

const BOOKS = {};
function getBook(key) {
  const k = VOLUMES[key] ? key : '4';
  const mtimeInfo = getVolumeMtimeInfo(k);
  if (
    !BOOKS[k] ||
    BOOKS[k].mtimeMs !== mtimeInfo.mtimeMs ||
    BOOKS[k].mtimeSig !== mtimeInfo.mtimeSig
  ) {
    BOOKS[k] = packBook(k, mtimeInfo);
  }
  return BOOKS[k];
}

function send(req, res, status, type, body, extra = {}) {
  const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ...extra };
  const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (acceptsGzip && body.length > 1024 && /json|text|javascript|css/.test(type)) {
    headers['Content-Encoding'] = 'gzip';
    body = zlib.gzipSync(body);
    headers['Vary'] = 'Accept-Encoding';
  }
  headers['Content-Length'] = body.length;
  res.writeHead(status, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

const server = http.createServer((req, res) => {
  let pathname;
  let query;
  try {
    const u = new URL(req.url, 'http://localhost');
    pathname = decodeURIComponent(u.pathname);
    query = u.searchParams;
  } catch {
    return send(req, res, 400, MIME['.json'], Buffer.from('{"error":"bad request"}'));
  }

  // Bu roman için eğitilen MT motoru (mt/) ile tek cümle çevirisi
  if (pathname === '/api/mt') {
    const q = (query.get('q') || '').slice(0, 500).trim();
    if (!q) return send(req, res, 400, MIME['.json'], Buffer.from('{"error":"q gerekli"}'));
    return (async () => {
      try {
        const { translate, warmModel } = require('./mt/translate');
        await warmModel();
        const out = translate(q);
        const body = Buffer.from(JSON.stringify({ q, out }));
        send(req, res, 200, MIME['.json'], body);
      } catch (e) {
        const body = Buffer.from(JSON.stringify({ error: String(e.message || e) }));
        send(req, res, 500, MIME['.json'], body);
      }
    })();
  }

  if (pathname === '/api/book') {
    const vKey = VOLUMES[query.get('v')] ? query.get('v') : '4';
    try {
      const loaded = getBook(vKey);
      const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      const body = acceptsGzip ? loaded.gzip : loaded.json;
      const headers = {
        'Content-Type': MIME['.json'],
        'Content-Length': body.length,
        'Cache-Control': 'no-cache',
      };
      if (acceptsGzip) {
        headers['Content-Encoding'] = 'gzip';
        headers['Vary'] = 'Accept-Encoding';
      }
      res.writeHead(200, headers);
      return res.end(req.method === 'HEAD' ? undefined : body);
    } catch (e) {
      return send(
        req,
        res,
        404,
        MIME['.json'],
        Buffer.from(JSON.stringify({ error: `Cilt ${vKey} henüz hazır değil: ${e.message}` }))
      );
    }
  }

  // Statik JSON uç noktası (/books/<v>.json) isteğini de destekle
  const bookJsonMatch = pathname.match(/^\/books\/v?([0-9.]+)\.json$/);
  if (bookJsonMatch && VOLUMES[bookJsonMatch[1]]) {
    try {
      const loaded = getBook(bookJsonMatch[1]);
      return send(req, res, 200, MIME['.json'], loaded.json);
    } catch {}
  }

  // Gömülü illüstrasyon paketi (/books/art-<v>.json): diskte yoksa art_seed_v4_45.json.gz üzerinden sun
  const artJsonMatch = pathname.match(/^\/books\/art-([0-9.]+)\.json$/);
  if (artJsonMatch) {
    const vKey = artJsonMatch[1];
    const diskArtPath = path.join(PUB, 'books', `art-${vKey}.json`);
    if (fs.existsSync(diskArtPath)) {
      try {
        return send(req, res, 200, MIME['.json'], fs.readFileSync(diskArtPath));
      } catch {}
    }
    const seedPack = getSeedArtPack(vKey);
    if (seedPack) {
      return send(req, res, 200, MIME['.json'], Buffer.from(JSON.stringify(seedPack)));
    }
  }

  if (pathname === '/') pathname = '/index.html';

  // dizin dışına çıkmayı engelle
  const filePath = path.join(PUB, path.normalize(pathname));
  if (!filePath.startsWith(PUB)) return send(req, res, 403, 'text/plain', Buffer.from('403'));

  fs.readFile(filePath, (err, data) => {
    if (err) {
      const seedImgMatch = pathname.match(/^\/pages(45)?\/(\d{3})\.webp$/);
      if (seedImgMatch) {
        const seedVol = seedImgMatch[1] === '45' ? '4.5' : '4';
        const webpBuf = getSeedArtWebpBuffer(seedVol, Number(seedImgMatch[2]));
        if (webpBuf) {
          return send(req, res, 200, MIME['.webp'], webpBuf, {
            'Cache-Control': 'public, max-age=31536000, immutable',
          });
        }
      }
      return send(req, res, 404, 'text/plain; charset=utf-8', Buffer.from('Bulunamadı'));
    }
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const cache = ext === '.webp' || ext === '.jpg' || ext === '.png'
      ? 'public, max-age=31536000, immutable'
      : 'no-cache';
    send(req, res, 200, type, data, { 'Cache-Control': cache });
  });
});

function start() {
  const { warmModel } = require('./mt/translate');
  warmModel().catch(() => {});
  return server.listen(PORT, () => {
    console.log('Okuyucu hazır:  http://localhost:' + PORT);
    for (const k of VOLUME_KEYS) {
      const label = ('Cilt ' + k).padEnd(13);
      try {
        const b = getBook(k).book;
        console.log(`${label}: ${b.total} sayfa | ${b.chapters.length} bölüm`);
      } catch {
        console.log(`${label}: henüz hazır değil`);
      }
    }
  });
}

if (require.main === module) start();

module.exports = {
  server,
  VOLUMES,
  VOLUME_KEYS,
  stripBalancedTranslatorNotes,
  isRuntimeOcrGarbleParagraph,
  isWatermarkPage,
  filterCleanParagraphs,
  isUsableSourcePage,
  buildBook,
  getBook,
  start,
};
