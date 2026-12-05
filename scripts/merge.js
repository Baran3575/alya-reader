// DeepL + Google çevirilerini birleştirir, terim/isim sözlüğü ve noktalama düzeltmesi yapar.
// Çıktı: data<vol>/paragraphs_final.json  ({ "1": ["paragraf", ...], ... })
// Kullanım: node scripts/merge.js [--volume <v>]
const fs = require('fs');
const path = require('path');
const { ROOT, resolveVolume, parseVolumeArg } = require('./lib/volumes');

const GLOSSARY_FILE = path.join(ROOT, 'data/glossary.json');

const EN_LEFTOVER = /\b(the|and|you|your|was|were|with|that|this|have|has|she|her|his|they|their|from|what|would|could|just|because|about|there|then|when|which|into|been|being|are|but|for|him|how|does|did|of|on|to|so|if|we|my|me|or|an)\b/gi;

const DEFAULT_GLOSSARY = {
  // sık görülen çeviri varyantları -> tek yazım
  'Masaçika': 'Masachika',
  'Maşaçika': 'Masachika',
  'Masachika-chan': 'Masachika-chan',
  'Alişa': 'Alisa',
  'Alisa': 'Alisa',
  'Yuki': 'Yuki',
  'Ayano': 'Ayano',
  'Sayaka': 'Sayaka',
  'Çisaki': 'Chisaki',
  'Chisaki': 'Chisaki',
  'Maşa': 'Masha',
  'Suo': 'Suou',
  'Toya': 'Touya',
  'Nonoa': 'Nonoa',
  'Saraşina': 'Sarashina',
  'Kujo': 'Kujou',
  'Kimishima': 'Kimishima',
  'Onii-chan': 'Onii-chan',
};

function loadGlossary() {
  if (fs.existsSync(GLOSSARY_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(GLOSSARY_FILE, 'utf8'));
      const clean = {};
      for (const [k, v] of Object.entries(raw)) {
        if (!k.startsWith('_') && typeof v === 'string') clean[k] = v;
      }
      return { ...DEFAULT_GLOSSARY, ...clean };
    } catch {}
  }
  return DEFAULT_GLOSSARY;
}

const LEADING_CONTRACTION_RE =
  /(^|[^\p{L}\p{N}])['\u2018\u2019\u02bc`](?=(?:cause|em|kay|til|bout|tis|twas|scuse|sup)(?![\p{L}\p{N}]))/giu;
const LEADING_DECADE_RE =
  /(^|[^\p{L}\p{N}])['\u2018\u2019\u02bc`](?=\d{2}(?:['\u2018\u2019\u02bc`]?\p{L}+|s(?![\p{L}\p{N}])|(?![\p{L}\p{N}])))/giu;
const TRAILING_CONTRACTION_RE = /(?<![\p{L}\p{N}])(ol)['\u2018\u2019\u02bc`](?=\s)/giu;

function isWordChar(ch) {
  return Boolean(ch && /[\p{L}\p{N}□]/u.test(ch));
}

function canOpenSingleQuote(prevCh, nextCh) {
  if (!nextCh || /\s/u.test(nextCh)) return false;
  if (!prevCh) return true;
  return /[\s\u201c"(\[{,:;…—–~-]/u.test(prevCh);
}

function findSingleQuoteClose(str, openIdx) {
  let firstSuffixed = -1;
  const maxEnd = Math.min(str.length, openIdx + 320);

  for (let j = openIdx + 1; j < maxEnd; j++) {
    const ch = str[j];
    if (ch === '\n' || ch === '\u201d' || ch === '"') break;

    if (ch === '\u2018') {
      const prev = str[j - 1] || '';
      const rest = str.slice(j + 1);
      // Dalga, üç nokta, noktalama veya kelime sonrasındaki ters basılmış kapanış tek tırnağı (‘Ben bile…‘, ‘N’fu~‘yu)
      if (
        prev &&
        !/[\s\u201c"(\[{]/u.test(prev) &&
        /^(?:\p{L}{1,6})?(?:[\s\u201d"')\],.!?;:…—–~-]|$)/u.test(rest)
      ) {
        return j;
      }
      // Yeni bir iç alıntı başlıyorsa mevcut taramayı durdur
      if (canOpenSingleQuote(prev, str[j + 1] || '')) break;
      continue;
    }

    if (ch === '\u2019' || ch === "'" || ch === '\u02bc' || ch === '`') {
      const prev = str[j - 1] || '';
      const next = str[j + 1] || '';
      const prevIsWord = isWordChar(prev);
      const nextIsWord = isWordChar(next);

      // Açılıştan hemen sonraki boşluksuz bozuk kesme değilse ve iki yanı da harf/rakam değilse doğrudan kapanış tırnağıdır
      // (ör. ‘N’fu~’yu içinde N’fu atlanır, ~’yu yakalanır; ‘Hadi Yuki-san’ı görelim...’ içinde san’ı atlanır, son ’ yakalanır)
      if (!prevIsWord || !nextIsWord) {
        if (prev && !/\s/u.test(prev)) {
          return j;
        }
        continue;
      }

      // İki yanı da harf/rakam: Türkçe çekim eki almış kapanış adayını yedekte tut (ör. ‘Özel Sihir Gösterisi’ni)
      if (firstSuffixed === -1) {
        const rest = str.slice(j + 1);
        if (/^\p{L}{1,6}(?:[\s\u201d"')\],.!?;:…—–~-]|$)/u.test(rest)) {
          // Eğer hemen devamında cümle/alıntı içi başka kelimeler ve açık kapanış varsa Candidate A zaten yakalayacaktır;
          // yalnızca düz '...' çiftinde aynı karakter eşleşiyorsa veya ‘ ile açılmışsa yedek olarak sakla
          if (str[openIdx] === '\u2018' || ch === str[openIdx]) {
            firstSuffixed = j;
          }
        }
      }
    }
  }

  return firstSuffixed;
}

function preservePairedSingleQuotes(str) {
  const OPEN_TOK = '\uE000';
  const CLOSE_TOK = '\uE001';
  const APOS_TOK = '\uE002';

  let s = String(str || '')
    // Dönem/on yıl kısaltmaları (’90’larda, '90s) ve İngilizce kesmeler (’Sup, ’cause, ol’, Jack-o’-) sağ kesme olarak korunur
    .replace(LEADING_DECADE_RE, `$1${APOS_TOK}`)
    .replace(LEADING_CONTRACTION_RE, `$1${APOS_TOK}`)
    .replace(TRAILING_CONTRACTION_RE, `$1${APOS_TOK}`)
    .replace(/(jack-o)['\u2018\u2019\u02bc`](?=-)/giu, `$1${APOS_TOK}`);

  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];

    if (ch === '\u2018' || ch === "'" || ch === '\u2019') {
      const prev = i > 0 ? s[i - 1] : '';
      const next = i + 1 < s.length ? s[i + 1] : '';
      const allowRightAsOpen = ch === '\u2019' && (!prev || /[\s\u201c"(\[{…—–~]/u.test(prev));
      if ((ch === '\u2018' || ch === "'" || allowRightAsOpen) && canOpenSingleQuote(prev, next)) {
        const closeIdx = findSingleQuoteClose(s, i);
        if (closeIdx !== -1) {
          out += OPEN_TOK + s.slice(i + 1, closeIdx) + CLOSE_TOK;
          i = closeIdx;
          continue;
        }
      }
      // Yanlış basılmış "Bu,’Yedi Gizem’" veya "demek’sevimli’" açılışlarını kurtar (önceki açık ‘ kapandıktan sonra)
      if ((ch === '\u2019' || ch === "'") && prev && next && /[\p{L}]/u.test(next)) {
        if (/[,:;]/u.test(prev)) {
          const closeIdx = findSingleQuoteClose(s, i);
          if (closeIdx !== -1 && !isWordChar(s[closeIdx + 1] || '')) {
            out += ' ' + OPEN_TOK + s.slice(i + 1, closeIdx) + CLOSE_TOK;
            i = closeIdx;
            continue;
          }
        }
      }
      // Yanlış basılmış "sadece’ Bu...’" açılışını kurtar
      if ((ch === '\u2019' || ch === "'") && isWordChar(prev) && next === ' ' && /[\p{Lu}]/u.test(s[i + 2] || '')) {
        const closeIdx = findSingleQuoteClose(s, i + 1);
        if (closeIdx !== -1 && !isWordChar(s[closeIdx + 1] || '')) {
          out += ' ' + OPEN_TOK + s.slice(i + 2, closeIdx) + CLOSE_TOK;
          i = closeIdx;
          continue;
        }
      }
    }

    out += ch;
  }

  return out
    .replace(/['\u2018\u02bc`]/g, '\u2019')
    .replaceAll(APOS_TOK, '\u2019')
    .replaceAll(OPEN_TOK, '\u2018')
    .replaceAll(CLOSE_TOK, '\u2019');
}

function collapseUnisonQuotes(text) {
  const raw = String(text || '');
  if (!raw.trim()) return raw;
  if (/^[ \t]*["\u201c\u201d\u201e\u00ab\u00bb]+[ \t]*$/u.test(raw)) return '';
  // Koro / çoklu konuşmacı repliklerindeki bitişik veya boşluklu tırnak kümelerini
  // (““...””, """...""", ”“... That cat!””, " " " It's the sea!" " ", ““?””) tek tırnağa indirge;
  // aynı satırdaki iki ayrı ardışık repliği ("Merhaba." "Selam.") koru.
  return raw
    .replace(/^([ \t]*)(?:["\u201c\u201d\u201e\u00ab\u00bb][ \t]+)+["\u201c\u201d\u201e\u00ab\u00bb][ \t]*/gu, '$1"')
    .replace(/[ \t]*(?:["\u201c\u201d\u201e\u00ab\u00bb][ \t]+)+["\u201c\u201d\u201e\u00ab\u00bb]([ \t]*)$/gu, '"$1')
    .replace(/(?:["\u201c\u201d\u201e\u00ab\u00bb][ \t]+){2,}["\u201c\u201d\u201e\u00ab\u00bb]/gu, '"')
    .replace(/["\u201c\u201d\u201e\u00ab\u00bb]{2,}/gu, '"');
}

function balanceCurlyQuotes(text, opts = {}) {
  const collapsed = collapseUnisonQuotes(text);
  if (!collapsed) return '';
  let t = preservePairedSingleQuotes(collapsed)
    .replace(/[\u201e\u00ab]/g, '\u201c')
    .replace(/\u00bb/g, '\u201d');

  const hasStraightDouble = t.includes('"');
  const openCount = (t.match(/\u201c/g) || []).length;
  const closeCount = (t.match(/\u201d/g) || []).length;

  if (!hasStraightDouble && openCount === closeCount) {
    return t;
  }
  if (!hasStraightDouble && opts.preserveSplitQuote && Math.abs(openCount - closeCount) === 1) {
    return t;
  }

  // Sıralı çiftleme: tüm çift tırnakları (“ ” ") dengeli açılış/kapanış çiftlerine dönüştür
  let open = true;
  t = t.replace(/["\u201c\u201d]/g, () => {
    const ch = open ? '\u201c' : '\u201d';
    open = !open;
    return ch;
  });

  // Tek sayıda çift tırnak kaldıysa paragraf sonunda kapat
  if (!open && !opts.preserveSplitQuote) {
    t = t.trimEnd() + '\u201d';
  }
  return t;
}

function polish(text, glossary = loadGlossary(), opts = {}) {
  let t = String(text || '');

  // 1) isim / terim tutarlılığı (kelime sınırlarıyla)
  for (const [from, to] of Object.entries(glossary)) {
    if (from === to || from.startsWith('_')) continue;
    const re = new RegExp('(?<![\\p{L}\\p{N}])' + from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'gu');
    t = t.replace(re, to);
  }

  // 2) baştaki kaçak noktalama (paragraf bölünmesi artığı)
  if (/^[\s]*[,;:]/.test(t)) {
    t = t.replace(/^[\s,;:]+/, '');
    if (t) t = t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
  }

  // 3) noktalama / boşluk, Rusça fısıltı ayracı {...} ve kıvrık tırnak düzeltmeleri
  t = t
    .replace(/\{\s+/g, '{')
    .replace(/\s+\}/g, '}')
    .replace(/(?<=[\p{L}\p{N},.;:!?…”])\{/gu, ' {')
    .replace(/\}(?=[\p{L}\p{N}“])/gu, '} ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/(?<!\d)([,;:])(?=\S)/g, '$1 ')
    .replace(/\.{2,}/g, '…')
    .replace(/…\.+/g, '…')
    .replace(/([!?])\.+/g, '$1')
    .replace(/\u2013/g, '—')
    .replace(/\b(\d+)\.\s*Bölüm\b/g, 'Bölüm $1')
    .replace(/\b(\d+)\.\s*Kısım\b/g, 'Kısım $1')
    .replace(/\s+—\s+/g, ' — ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();

  t = balanceCurlyQuotes(t, opts);
  return t.trim();
}

// DeepL varsayılan; Google yalnızca DeepL belirgin şekilde kırpılmışsa/bozuksa devreye girer
function preferGoogle(d, g) {
  if (!g || g.trim().split(' ').length < 3) return false;
  if (/^(Devamı|Yukarıdaki|Aşağıdaki|Çevirisi|Devam)\b/i.test(g.trim())) return false;
  if (g.length < d.length * 0.8) return false;
  const ld = (d.match(EN_LEFTOVER) || []).length;
  const lg = (g.match(EN_LEFTOVER) || []).length;
  return ld >= 2 && lg === 0;
}

if (require.main === module) {
  const volKey = parseVolumeArg(process.argv.slice(2), '4');
  const volCfg = resolveVolume(volKey);
  if (!volCfg) {
    console.error(`Bilinmeyen cilt: ${volKey}`);
    process.exit(1);
  }

  if (!volCfg.bilingualFile || !fs.existsSync(volCfg.bilingualFile)) {
    console.log(
      `Cilt ${volCfg.key} | iki dilli ara dosya yok (${volCfg.bilingualRel || 'bilingual.json'}) — birleştirme adımı atlandı.`
    );
    process.exit(0);
  }

  const { KNOWN_PAGE_SPLIT_QUOTES } = require('./qc/cli');
  const knownSplit = (KNOWN_PAGE_SPLIT_QUOTES && KNOWN_PAGE_SPLIT_QUOTES[volCfg.key]) || new Set();
  const data = JSON.parse(fs.readFileSync(volCfg.bilingualFile, 'utf8'));
  const glossary = loadGlossary();
  const out = {};
  let pickedD = 0;
  let pickedG = 0;

  for (const [page, paras] of Object.entries(data)) {
    if (!Array.isArray(paras)) continue;
    out[page] = paras.map((p, idx) => {
      const d = (p && p.d) || '';
      const g = (p && p.g) || '';
      let chosen = d;
      if (!d) chosen = g;
      else if (g && preferGoogle(d, g)) chosen = g;
      if (chosen === d && d) pickedD++;
      else if (chosen === g && g) pickedG++;
      return polish(chosen, glossary, { preserveSplitQuote: knownSplit.has(`${page}.${idx}`) });
    });
  }

  fs.writeFileSync(volCfg.finalFile, JSON.stringify(out, null, 2) + '\n');
  const total = Object.values(out).reduce((a, b) => a + b.length, 0);
  console.log(`Cilt ${volCfg.key} | paragraf: ${total} | DeepL: ${pickedD} | Google: ${pickedG} | dosya: ${volCfg.finalRel}`);
}

module.exports = {
  polish,
  collapseUnisonQuotes,
  balanceCurlyQuotes,
  preservePairedSingleQuotes,
  loadGlossary,
  preferGoogle,
};
