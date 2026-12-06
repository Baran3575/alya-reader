// Deterministik imla, çevirmen notu temizliği ve dizgi normalizasyonu.
// Bağlamdan bağımsız eş anlamlı değişimleri yapılmaz; edebi yeniden yazım LLM katmanındadır.
// Kullanım: node scripts/naturalize.js [--volume <v>] [dosya] [--dry] [--context-only]
const fs = require('fs');
const path = require('path');
const { resolveVolume, parseVolumeArg } = require('./lib/volumes');

function matchCase(replacement, matched) {
  if (!matched || !replacement) return replacement;
  const first = matched.charAt(0);
  if (first === first.toLocaleUpperCase('tr') && first !== first.toLocaleLowerCase('tr')) {
    return replacement.charAt(0).toLocaleUpperCase('tr') + replacement.slice(1);
  }
  return replacement;
}

function caseReplace(re, to) {
  return [re, (m) => matchCase(to, m)];
}

// Yalnızca anlam değiştirmeyen, Unicode sınırlı Türkçe yazım düzeltmeleri
const ORTHOGRAPHY = [
  [/(?<!\p{L})herşey(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('her şey' + suf, m)],
  [/(?<!\p{L})birşey(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('bir şey' + suf, m)],
  [/(?<!\p{L})hiçbirşey(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('hiçbir şey' + suf, m)],
  caseReplace(/(?<!\p{L})herkez(?!\p{L})/gui, 'herkes'),
  [/(?<!\p{L})yanlız(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('yalnız' + suf, m)],
  caseReplace(/(?<!\p{L})bir\s+çok(?!\p{L})/gui, 'birçok'),
  caseReplace(/(?<!\p{L})bir\s+kaç(?!\p{L})/gui, 'birkaç'),
  caseReplace(/(?<!\p{L})hiç\s+bir(?!\p{L})/gui, 'hiçbir'),
  caseReplace(/(?<!\p{L})birdaha(?!\p{L})/gui, 'bir daha'),
  [/(?<!\p{L})farket((?:ti|me|mi)\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('fark et' + suf, m)],
];

function maskWhispers(text) {
  const whispers = [];
  const masked = String(text || '').replace(/\{[^}\n]{1,240}\}/gu, (m) => {
    const idx = whispers.length;
    whispers.push(`{${m.slice(1, -1).trim()}}`);
    return `\uE000RU${idx}\uE001`;
  });
  return { masked, whispers };
}

function unmaskWhispers(text, whispers) {
  return String(text || '').replace(/\uE000RU(\d+)\uE001/gu, (_, idx) => whispers[Number(idx)] || '');
}

// Çevirmen notlarını temizle: (TN: ...), (ÇN: ...), [TN: ...], vb.
// (Sayfa sonuna eklenmiş bağımsız "ÇN: ..." dipnot paragrafları ve {...} Rusça fısıltıları korunur.)
function notes(t) {
  const s = String(t || '');
  if (/^\s*ÇN\s*:/u.test(s)) return s.trim();
  const { masked, whispers } = maskWhispers(s);
  const cleaned = masked
    .replace(/^\s*\[\s*[1-9]\s*\]\s*:[\s\S]*$/u, '')
    .replace(/\(\s*\[\s*[1-9]\s*\]\s*:[^()]*\)/gu, '')
    .replace(/(?:^|\s+)\[\s*[1-9]\s*\]\s*:[^\n]*/gu, '')
    .replace(
      /\(\s*(?:TN|ÇN|T\/N|TL\s*note|Translator['’]?s?\s*note|Çevirmen\s*notu|Ed\.?\s*note)\s*:[^()]*(?:\([^()]*\)[^()]*)*\)/giu,
      ''
    )
    .replace(/\[\s*(?:TN|ÇN|T\/N|TL\s*note|Translator['’]?s?\s*note|Çevirmen\s*notu|Ed\.?\s*note)\s*:[^\]]*\]/giu, '')
    .replace(/(?:^|\s+)(?:\(\s*)?(?<!\p{L})(?:TN|ÇN|T\/N|TL\s*note|Translator['’]?s?\s*note)\s*:[^\n)]*\)?/giu, '')
    .replace(/\(\s*\)/gu, '')
    .replace(/\s+([,.;:!?…])/gu, '$1')
    .replace(/[ \t]{2,}/gu, ' ')
    .trim();
  return unmaskWhispers(cleaned, whispers).replace(/[ \t]{2,}/gu, ' ').trim();
}

// Dizgi normalizasyonu
function typography(t) {
  return String(t || '')
    .replace(/\.{2,}/gu, '…')
    .replace(/…\.+/gu, '…')
    .replace(/([!?])\.+/gu, '$1')
    .replace(/\s+([,.;:!?…])/gu, '$1')
    .replace(/([!?])\s+([!?])/gu, '$1$2')
    .replace(/([,;:!?])(?=[^\s"”'’»)}\])…!?])/gu, '$1 ')
    .replace(/(?<!\d)\.(?=[^\s"”'’»)}\])…!?0-9])/gu, '. ')
    .replace(/[ \t]{2,}/gu, ' ')
    .trim();
}

function context(t) {
  return String(t || '');
}

function naturalize(text, opts = {}) {
  const contextOnly = Boolean(opts.contextOnly);
  let t = String(text || '');
  t = notes(t);
  if (!contextOnly) {
    for (const [re, to] of ORTHOGRAPHY) t = t.replace(re, to);
  }
  t = context(t);
  t = typography(t);
  // Paragraf başı küçük harf (makine çevirisi artığı) düzeltilir
  if (/^[a-zçğıöşü]/u.test(t)) t = t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
  return t;
}

function resolveTargetFile(args) {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--volume' || a === '--vol' || a === '-v') {
      i++;
      continue;
    }
    if (a.startsWith('--')) continue;
    return path.resolve(a);
  }
  const volKey = parseVolumeArg(args, '4');
  const vol = resolveVolume(volKey);
  if (!vol) {
    console.error(`Bilinmeyen cilt: ${volKey}`);
    process.exit(1);
  }
  return vol.finalFile;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  const contextOnly = args.includes('--context-only');
  const FILE = resolveTargetFile(args);

  const fin = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  let changed = 0;
  const samples = [];
  for (const [pg, arr] of Object.entries(fin)) {
    if (!Array.isArray(arr)) continue;
    fin[pg] = arr
      .map((t, i) => {
        const n = naturalize(t, { contextOnly });
        if (n !== t) {
          changed++;
          if (samples.length < 8 && Math.random() < 0.06) samples.push([pg, i, t, n]);
        }
        return n;
      })
      .filter((x) => x.trim().length > 0);
  }

  if (dry) {
    console.log('değişecek paragraf:', changed);
    for (const [pg, i, a, b] of samples) {
      console.log(`\n--- s${pg}.${i}`);
      console.log('ÖNCE:', a.slice(0, 220));
      console.log('SONRA:', b.slice(0, 220));
    }
  } else {
    fs.writeFileSync(FILE, JSON.stringify(fin, null, 2) + '\n');
    console.log('doğallaştırma uygulandı:', changed, 'paragraf | dosya:', FILE);
  }
}

module.exports = {
  naturalize,
  notes,
  typography,
  context,
};
