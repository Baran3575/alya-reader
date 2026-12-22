#!/usr/bin/env node
// Parçalı (chunked) Edebî Türkçe Çevirmen ve İki Dilli LLM Editörü —
// Sözlük, Karakter Sesi ve Rusça Fısıltı ({...}) Duyarlı
// Kullanım:
//   node scripts/translate_llm.js --volume <v> [--concurrency 6] [--force] [--polish-only]
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ROOT, resolveVolume, parseVolumeArg } = require('./lib/volumes');
const { polish, balanceCurlyQuotes, preservePairedSingleQuotes, loadGlossary } = require('./merge');
const { naturalize, notes } = require('./naturalize');
const { score } = require('./qc/quality');
const { scorePage, trText } = require('./qc/fidelity');
const { AD_RE, LEAKED_FOOTNOTE_RE, isOcrGarbleParagraph } = require('./qc/en_ads');
const { detectParagraphArgoIssues } = require('./qc/argo');
const { findEnSlangMatches } = require('./qc/verify');
const { chaptersOf } = require('./qc/chapters');
const { ensureDir } = require('./ingest/lib/cache');

const CACHE_DIR = path.join(ROOT, '.cache', 'translate');
const DEEPL_KEY_PATH = path.join(ROOT, '.deepl-key');
function getDeeplKey() {
  return (
    process.env.DEEPL_KEY ||
    process.env.DEEPL_API_KEY ||
    (fs.existsSync(DEEPL_KEY_PATH) ? fs.readFileSync(DEEPL_KEY_PATH, 'utf8').trim() : '')
  );
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

const CHARACTER_VOICE_GUIDE = `
Karakter Ses Profilleri (Alya Bazen Duygularını Rusça Saklar / Roshidere):
- Alisa Mikhailovna Kujou (Alya): Dışarıdan mesafeli, gururlu, disiplinli ve hafif resmî konuşur; ancak süslü parantez içindeki {...} Rusça fısıltılarında utangaç, şefkatli, samimi ve duygusaldır.
- Masachika Kuze: İç monologlarında alaycı, gözlemci, kendini küçümseyen ama zeki; diyaloglarda rahat, esprili ve gerektiğinde kararlı bir üslup kullanır.
- Yuki Suou: Okulda zarif ve kibar bir hanımefendi (ojou-sama); Masachika ile baş başayken enerjik, muzip, otaku şakaları yapan neşeli kız kardeş tonundadır.
- Maria Mikhailovna Kujou (Masha): Yumuşak, anaç, sakinleştirici ve sıcak bir abla üslubu taşır.
- Ayano Kimishima: Son derece ciddi, ölçülü, sadık hizmetkâr/yardımcı üslubuyla konuşur.
- Chisaki Sarashina & Sayaka Taniyama & Nonoa Miyamae: Chisaki enerjik ve açık sözlü; Sayaka ciddi ve kuralcı; Nonoa rahat, modern ve umursamaz bir gençlik dili kullanır.
`.trim();

function matchCase(rep, orig) {
  if (!orig || !rep) return rep;
  const f = orig.charAt(0);
  if (f === f.toLocaleUpperCase('tr') && f !== f.toLocaleLowerCase('tr')) {
    return rep.charAt(0).toLocaleUpperCase('tr') + rep.slice(1);
  }
  return rep;
}

// Yalnızca deterministik, Unicode sınırlı yazım/ek onarımı, uzatılmış İngilizce argo ve filigran temizliği
const ORTHOGRAPHY_FIXES = [
  [/\s*(?<!\p{L})(?:Glikoz\s+Çevirileri|Glucose\s+Translations)(?:\s+\d+)?\s*$/gui, ''],
  [/(?<!\p{L})Başkan’in(?!\p{L})/gu, 'Başkan’ın'],
  [/(?<!\p{L})Başkan’i(?!\p{L})/gu, 'Başkan’ı'],
  [/(?<!\p{L})Başkan’e(?!\p{L})/gu, 'Başkan’a'],
  [/(?<!\p{L})Başkan’de(?!\p{L})/gu, 'Başkan’da'],
  [/(?<!\p{L})Başkan’den(?!\p{L})/gu, 'Başkan’dan'],
  [/(?<!\p{L})Başkan’le(?!\p{L})/gu, 'Başkan’la'],
  [/(?<!\p{L})herşey(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('her şey' + suf, m)],
  [/(?<!\p{L})birşey(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('bir şey' + suf, m)],
  [/(?<!\p{L})hiçbirşey(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('hiçbir şey' + suf, m)],
  [/(?<!\p{L})herkez(?!\p{L})/gui, (m) => matchCase('herkes', m)],
  [/(?<!\p{L})yanlız(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('yalnız' + suf, m)],
  [/(?<!\p{L})bir\s+çok(?!\p{L})/gui, (m) => matchCase('birçok', m)],
  [/(?<!\p{L})bir\s+kaç(?!\p{L})/gui, (m) => matchCase('birkaç', m)],
  [/(?<!\p{L})hiç\s+bir(?!\p{L})/gui, (m) => matchCase('hiçbir', m)],
  [/(?<!\p{L})birdaha(?!\p{L})/gui, (m) => matchCase('bir daha', m)],
  [/(?<!\p{L})farket((?:ti|me|mi)\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('fark et' + suf, m)],
  [/(?<!\p{L})a+m+i+r+i+t+e+(?!\p{L})/gui, (m) => matchCase('değil mi', m)],
  [/(?<!\p{L})(?:m[’']?k+a+y+|o+k+a+y+)(?!\p{L})/gui, (m) => matchCase('tamam', m)],
  [/(?<!\p{L})[’']?k+a{2,}y+(?!\p{L})/gui, (m) => matchCase('tamam mı', m.replace(/^[’']/, ''))],
  [/(?<!\p{L})(?:g+e{3,}z+|j+e{3,}z+|s+h+e{3,}s+h+)(?!\p{L})/gui, (m) => matchCase('off', m)],
  [/(?<!\p{L})(?:y+e{2,}a+h+|y+e+a{2,}h+)(?!\p{L})/gui, (m) => matchCase('evet', m)],
  [/(?<!\p{L})(?:y+a{2,}y+|y+e+a+y{2,})(?!\p{L})/gui, (m) => matchCase('yaşasın', m)],
  [/(?<!\p{L})o{2,}p+s+(?!\p{L})/gui, (m) => matchCase('hoppala', m)],
  [/(?<!\p{L})e+w{2,}(?!\p{L})/gui, (m) => matchCase('ıyy', m)],
  [/(?<!\p{L})s+h+a+d+a{2,}p+(?!\p{L})/gui, (m) => matchCase('kes sesini', m)],
  [/(?<!\p{L})c+u{2,}t+e{2,}(?!\p{L})/gui, (m) => matchCase('çok tatlı', m)],
  [/(?<!\p{L})b+u{3,}t+(?!\p{L})/gui, (m) => matchCase('amaaa', m)],
  [/(?<!\p{L})h+u{2,}h+(?!\p{L})/gui, (m) => matchCase('haaa', m)],
  [/(?<!\p{L})e{4,}k+(?!\p{L})/gui, (m) => matchCase('iiik', m)],
  [/(?<!\p{L})brocon(?!\p{L})/gui, (m) => matchCase('abi kompleksi', m)],
  [/(?<!\p{L})siscon(?!\p{L})/gui, (m) => matchCase('kız kardeş kompleksi', m)],
  [/(?<!\p{L})roger(?=[.!?…”"\s]|$)/gui, (m) => matchCase('anlaşıldı', m)],
  [/(?<!\p{L})e+r{3,}(?!\p{L})/gui, (m) => matchCase('şeeey', m)],
  [/(?<!\p{L})u-?u{3,}m+(?!\p{L})/gui, (m) => matchCase('ş-şeeey', m)],
  [/(?<!\p{L})w+h+o{3,}(?!\p{L})/gui, (m) => matchCase('vuhuuu', m)],
  [/(?<!\p{L})Sağ\s*(?:\.{2,}|…)*\s*([?!])/gu, 'Değil mi$1'],
  [/\*\s*munch[’']?\s*(…)?\s*\*/gui, (_, ell) => (ell ? 'çiğner…' : 'çiğner')],
  [/\*\s*snif+\s*\*/gui, 'burnunu çeker'],
  [/\*\s*hic\s*\*/gui, 'hık'],
  [/\*\s*his{3,}!?\s*\*/gui, 'tısss!'],
];

function normalizeStretchedSlang(text) {
  let out = String(text || '');
  for (const [re, rep] of ORTHOGRAPHY_FIXES.slice(17)) {
    out = out.replace(re, rep);
  }
  return out;
}

function balanceParentheses(text) {
  let s = text;
  const open = (s.match(/\(/g) || []).length;
  const close = (s.match(/\)/g) || []).length;
  if (open === close) return s;
  if (open > close) {
    let diff = open - close;
    s = s.replace(/\(/g, (m) => (diff-- > 0 ? '' : m));
  } else {
    let diff = close - open;
    s = s.replace(/\)/g, (m) => (diff-- > 0 ? '' : m));
  }
  return s.replace(/[ \t]{2,}/g, ' ').trim();
}

function refineLiteraryTurkish(rawText, glossary = {}, { preserveOddQuotes = false } = {}) {
  let t = String(rawText || '').trim();
  if (!t) return '';

  // 1) Çevirmen notlarını ve deterministik yazım hatalarını temizle (bağlam-kör eş anlamlı değişimi yok)
  t = notes(t);
  t = naturalize(t);

  for (const [re, rep] of ORTHOGRAPHY_FIXES) {
    t = t.replace(re, rep);
  }

  // 2) Nokta tekrarlarını (!! -> !, ?? -> ?, ... -> …) ve cümle başı tire boşluğunu düzelt
  t = t
    .replace(/\.{2,}/gu, '…')
    .replace(/…\.+/gu, '…')
    .replace(/([!?])\.+/gu, '$1')
    .replace(/!{2,}/gu, '!')
    .replace(/\?{2,}/gu, '?')
    .replace(/(^|[.!?]\s)—\s+/gu, '$1—')
    .replace(/\s+([,.;:!?…])/gu, '$1')
    .replace(/[ \t]{2,}/gu, ' ')
    .trim();

  // 3) Sözlük ve kıvrık tırnak cilası
  const activeGlossary = glossary && Object.keys(glossary).length ? glossary : loadGlossary();
  if (preserveOddQuotes) {
    // Sayfa bölünmesi olan mevcut Cilt 4 / 4.5 satırlarında tek tırnak sayısını ve ‘…’ iç alıntılarını koru
    let s = preservePairedSingleQuotes(t).replace(/"/gu, '\u201c');
    for (const [from, to] of Object.entries(activeGlossary)) {
      if (from === to || from.startsWith('_')) continue;
      const re = new RegExp(
        '(?<![\\p{L}\\p{N}])' + from.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '(?![\\p{L}\\p{N}])',
        'gu'
      );
      s = s.replace(re, to);
    }
    t = balanceParentheses(s);
  } else {
    t = polish(t, activeGlossary);
    t = balanceParentheses(t);
    t = balanceCurlyQuotes(t);
  }

  // Tekrar boşluk / noktalama kontrolü
  t = t
    .replace(/\s+([,.;:!?…])/gu, '$1')
    .replace(/[ \t]{2,}/gu, ' ')
    .trim();

  if (/^[a-zçğıöşü]/u.test(t)) {
    t = t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
  }
  return t;
}

const SCENE_DIVIDER_LINE_RE = /^(?:⋆⋅☆⋅⋆|◇+|\*(?:\s*\*){2,})$/u;

function isSceneDividerText(text) {
  return SCENE_DIVIDER_LINE_RE.test(String(text || '').trim());
}

function updateSegmentDelimiterState(line, state) {
  const s = String(line || '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') state.paren++;
    else if (ch === ')') state.paren = Math.max(0, state.paren - 1);
    else if (ch === '{' || ch === '【') state.brace++;
    else if (ch === '}' || ch === '】') state.brace = Math.max(0, state.brace - 1);
    else if (ch === '\u201c') state.curlyQuote++;
    else if (ch === '\u201d') state.curlyQuote = Math.max(0, state.curlyQuote - 1);
    else if (ch === '"') {
      if (state.straightQuote > 0) {
        state.straightQuote = 0;
      } else {
        const prev = i > 0 ? s[i - 1] : '';
        const next = i + 1 < s.length ? s[i + 1] : '';
        if ((!prev || /[\s(\[{—–-]/u.test(prev)) && next && !/\s/u.test(next)) {
          state.straightQuote = 1;
        }
      }
    }
  }
}

/**
 * Durumlu (stateful) kaynak paragraf çıkarıcı:
 * 1) Önce \n\n segmentlerini ayırır ve her segmentin içinde satır birleştirme kurallarını çalıştırır.
 * 2) Tek başına duran veya satıra yapışmış ⋆⋅☆⋅⋆ / ◇+ sahne ayraçlarını ayrı girdi olarak çıkarır.
 * 3) Açık (...), “...” / "..." ve {...} derinliğini takip ederek sarmalanmış ... / … satırlarının
 *    iç monologları veya konuşmaları bölmesini engeller.
 */
function extractSourceParagraphs(pageText) {
  const raw = String(pageText || '').replace(/\r/g, '').trim();
  if (!raw) return [];

  const endPunct = /[.!?"”’…)~}]$/u;
  const blocks = [];
  const segments = raw.split(/\n{2,}/);

  for (const seg of segments) {
    const expandedSeg = seg.replace(/(⋆⋅☆⋅⋆|◇{2,})/gu, '\n$1\n');
    const lines = expandedSeg
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length) continue;

    let cur = [];
    const state = { paren: 0, brace: 0, curlyQuote: 0, straightQuote: 0 };
    const resetState = () => {
      state.paren = 0;
      state.brace = 0;
      state.curlyQuote = 0;
      state.straightQuote = 0;
    };

    for (const ln of lines) {
      if (isSceneDividerText(ln)) {
        if (cur.length) {
          blocks.push(cur.join(' '));
          cur = [];
        }
        resetState();
        blocks.push(ln);
        continue;
      }

      if (cur.length) {
        const prev = cur[cur.length - 1];
        const prevEnds = endPunct.test(prev);
        const hasOpenDelim =
          state.paren > 0 || state.brace > 0 || state.curlyQuote > 0 || state.straightQuote > 0;

        if (hasOpenDelim) {
          // Yalnızca önceki satır cümle sonu noktalamasıyla bitmişken (kapanış tırnağı unutulmuş OCR satırı gibi)
          // yeni bir dış konuşma veya monolog başlıyorsa böl; aksi hâlde sarmalanmış ... / … satırlarını birleştir
          const startsFreshOuterBlock =
            /[.!?…]$/u.test(prev) &&
            state.paren === 0 &&
            state.brace === 0 &&
            /^(?:[\u201c"]|(?:\(|\{)(?!\.{2,}|…))/u.test(ln);
          if (startsFreshOuterBlock) {
            blocks.push(cur.join(' '));
            cur = [];
            resetState();
          }
        } else {
          const newDialogue = /^(?:["“‘'{—]|\.{2,}|…)/u.test(ln);
          const shortPrev = prev.length < 52 && prevEnds;
          if (prevEnds && (newDialogue || shortPrev)) {
            blocks.push(cur.join(' '));
            cur = [];
            resetState();
          }
        }
      }

      cur.push(ln);
      updateSegmentDelimiterState(ln, state);
    }

    if (cur.length) {
      blocks.push(cur.join(' '));
    }
  }

  return blocks.map((b) => b.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// Rusça fısıltı ayracı {...} ve 【...】 koruyucusu
function normalizeWhisperBraces(enText) {
  return String(enText || '')
    .replace(/【([^】]+)】/g, '{$1}')
    .replace(/\(\s*(?:TN|T\/N|TL\s*note|Translator['’]?s?\s*note)\s*:[^)]*\)/giu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const GLOSSARY_JSON_PATH = path.join(ROOT, 'data', 'glossary.json');

function loadGlossaryDisambiguation(glossary = null) {
  if (glossary && typeof glossary === 'object' && glossary._disambiguation && typeof glossary._disambiguation === 'object') {
    return glossary._disambiguation;
  }
  if (fs.existsSync(GLOSSARY_JSON_PATH)) {
    try {
      const raw = JSON.parse(fs.readFileSync(GLOSSARY_JSON_PATH, 'utf8'));
      if (raw && typeof raw._disambiguation === 'object' && raw._disambiguation !== null) {
        return raw._disambiguation;
      }
    } catch {}
  }
  return {};
}

function formatDisambiguationRules(glossary = null) {
  const disambig = loadGlossaryDisambiguation(glossary);
  const lines = [];
  for (const [section, entries] of Object.entries(disambig)) {
    if (!entries || typeof entries !== 'object') continue;
    const parts = Object.entries(entries)
      .filter(([, v]) => typeof v === 'string' && v.trim())
      .map(([k, v]) => `${k}: ${v.trim()}`);
    if (parts.length) lines.push(`[${section}] ${parts.join(' | ')}`);
  }
  return lines.join('\n');
}

function formatGlossarySummary(glossary = {}) {
  return Object.entries(glossary)
    .filter(([k, v]) => !k.startsWith('_') && k !== v)
    .slice(0, 40)
    .map(([k, v]) => `${k} -> ${v}`)
    .join(', ');
}

function hasLlmProvider(opts = {}) {
  return Boolean(
    (opts && typeof opts.llmClient === 'function') ||
      process.env.OPENAI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.ANTHROPIC_API_KEY
  );
}

function buildLlmMessages(texts, prevContext = [], glossary = loadGlossary()) {
  const glossaryLines = formatGlossarySummary(glossary);
  const disambigLines = formatDisambiguationRules(glossary);

  const system = [
    'Sen Japon light novel serisi "Alya Bazen Duygularını Rusça Saklar" (Roshidere) için uzman bir edebî Türkçe çevirmensin.',
    CHARACTER_VOICE_GUIDE,
    `Terim ve İsim Kuralları: İsimleri hep şu kanonik biçimde koru: Masachika, Alisa, Alya, Yuki, Masha, Ayano, Chisaki, Touya, Sayaka, Nonoa, Suou, Kujou, Kimishima, Sarashina, Seirei Akademisi (${glossaryLines}). "Dere", "Tsundere", "Yandere", "Roshidere", "Otaku", "Senpai", "Sensei", "Yuri", "Onii-chan", "Slit-Paisen", "Animate" gibi anime/light novel özel terimlerini "Cilve" vb. Türkçe karşılıklara çevirme; özgün hâliyle koru (ör. "Rus Dere").`,
    disambigLines ? `Bağlamsal Anlam Ayrımı Kuralları (Rol, Sınıf, Akrabalık, Yalancı Eşdeğerler ve Deyimler):\n${disambigLines}` : '',
    'Rusça Fısıltı Kuralı: Süslü parantez içindeki {...} ifadeler Alya veya Masha’nın Rusça fısıltılarıdır; süslü parantezleri {...} AYNEN koru ve içindeki cümleyi samimi, doğal bir fısıltı Türkçesiyle çevir.',
    'Argo, Sertlik ve Dini Ünlem Sadakati Kuralları (docs/argo.md):',
    '1. "Allah" ve "Allah" temelli tüm İslami deyimler ("Hay Allah", "Allah aşkına", "her Allah’ın günü", "Allah’ım", "vallahi", "inşallah", "maşallah" vb.) KESİNLİKLE YASAKTIR (sıfır tolerans); Japon lise evrenine uygun seküler ifadeler kullan (ör. "day in, day out" -> "her gün / gün be gün").',
    '2. "Tanrı", "Tanrım" ve "Aman Tanrım" yalnızca İngilizce kaynak paragrafta açıkça "oh my god", "oh my", "my god", "thank god", "good god", "dear god", "for God’s sake", "god", "goddess", "deity" vb. geçtiğinde korunabilir. Kaynakta bu ifadeler yokken ("gosh", "my, my", "oh dear", "thank goodness" vb.) metne ASLA "Tanrı / Tanrım / Aman Tanrım" ekleme.',
    '3. "geez", "jeez", "sheesh" (uzatılmış "geeez", "jeeezz", "sheeesh" dahil) ünlemlerini ASLA "Tanrım" diye çevirme; konuşanın tonuna ve sahneye göre "aman", "ay", "of" veya "off" olarak çevir.',
    '4. Kaynak metindeki ağır küfür ve hakaretleri ("fuck", "bitch", "bastard", "asshole", "dumbass", "slut", "whore", "cunt", "dick" vb.) düşürmeden eşdeğer sertlikte doğal Türkçeyle karşıla; "brat", "punk" veya ağır hakaretleri ASLA "velet" ya da "serseri" ile yumuşatma.',
    'Anlam, Kutupluluk ve Özne-Eylem Sadakati Kuralları:',
    '1. Sarkastik İngilizce ret ve alay kalıplarını ("Like hell", "No way in hell", "The hell <özne>", "... my ass", bağımsız "As if.") ASLA olumlu cümleye çevirme ve ASLA kelimesi kelimesine ("Cehennem gibi", "Cehennemde olamaz", "kıçım", tek başına "Sanki.") aktarma; bağlama ve karakter sesine uygun doğal Türkçe reddiyeler kullan ("Ne münasebet!", "Hadi oradan!", "Asla olmaz!", "Çok beklersin!", "Yok daha neler!", "Külahıma anlat!"). Ayrıca "Anything but X" kaçınma deyimini "X dışında her şey" diye değil "X olmasın da ne olursa olsun" / "Ne olur X olmasın" diye, bağımsız onaylama deyimi "Tell me about it." ifadesini "Bana anlat." diye değil "Hiç sorma." / "Aynen öyle." / "Bana mı soruyorsun." diye çevir.',
    '2. "quote unquote" / "quote-unquote" / "quote-on-quote" niteleyicilerini ASLA "alıntı" köküyle ("alıntı-alıntı", "alıntı yapmadan", "alıntısız") çevirme; "sözüm ona", "sözde" veya "tırnak içinde" kullan.',
    '3. "barely / scarcely / hardly ... when / before" zamansal kalıplarında ilk eylemin yeni gerçekleştiğini koru ("daha yeni … olmuştu ki", "henüz … geçmişti ki", "… adımını atar atmaz"); ilk eylemi "aklından bile geçmemişti" veya "-mamış olan" gibi gerçekleşmemiş biçimde olumsuzlayarak anlamı ters yüz etme. "barely stopped/kept himself from" ifadesini "kendini alıkoyamadığı" değil "kendini güçlükle alıkoyduğu / zor tuttuğu" diye çevir. "couldn’t bring oneself to" çekinmesini "kendini alamıyordu" diye ters çevirme ("cesaret edememişti / dilini döndürememişti" kullan). Beklentiyi boşa çıkaran (frustrative) "..., only for X to Y" kalıbını amaçsal "yalnızca X için ... -ması için" diye değil "ama X … yaptı / ne var ki …" diye kur. "didn’t just ... because" kuşku sorularında olumsuz kapsamı koru ("sırf … diye … yapmış olmasın? / … yapıp geçmedi, değil mi?"). "Much less" / "let alone" olumsuz kapsam pekiştirmelerini ("… şöyle dursun", "bırakın … -mayı") olumsuz yüklemle kur; olumlu "çok daha az … vardır" kalıbına dönüştürme.',
    '4. İki karakterli sahnelerde Türkçe gizli özne (pro-drop) belirsizliğini önle: eylemi yapan kişiyi açık tut, özneye ait yan cümle eylemlerini "-an/-en" sıfat-fiiliyle nesne konumundaki diğer karaktere yapıştırma, "the former / the latter" göndermelerini bağlamdaki gerçek karakter adıyla çöz ve dönüşlü "kendi" zamirini yalnızca cümlenin gerçek öznesine bağla ("his/her" diğer karaktere işaret ediyorsa "kendi" yerine "onun" veya karakterin adını kullan).',
    '5. Bağlam temelli çeviri yap, kelime kelime çevirme: İngilizce-Türkçe yalancı eşdeğerlere (false friends) ve deyim kalkelerine ASLA düşme — "sympathetic/sympathy" -> "anlayışlı/şefkatli/empati/acıma" (ASLA "sempatik/sempati"), "figure" -> "siluet/beden/fizik/görünüş" (yalnızca koleksiyon figürü ve "lider/halk/baba figürü" hariç ASLA "figür"), "nervous" -> "gergin/tedirgin/heyecanlı" (ASLA "sinirli"), "college" -> "üniversite" (ASLA "kolej"), "intoxicated dishes" -> "alkollü yemek" ve mecazi "intoxicated" -> "başı dönmüş/kendinden geçmiş" (yalnızca gerçek alkol sarhoşluğunda "sarhoş"), "sensible" -> "sağduyulu/mantıklı" vs "sensitive" -> "hassas/duyarlı", "nurse/nursing" (hasta bakımı) -> "bakmak/ilgilenmek/başucunda beklemek" (ASLA "emzirmek"), diyalog başındaki Japonca "Nee," / "Nee~" -> "Şey/Hey/Baksana/Dinle" (ASLA "Hayır"). Ayrıca "shake/shook one’s head" jestini ASLA yalın "başını salladı" diye çevirme, mutlaka "başını iki yana salladı / hayır anlamında başını salladı" ile nitelendir; "cross/crossed one’s arms" -> "kollarını kavuşturmak" (ASLA "kollarını çaprazlamak"), "black history" -> "utanç verici geçmiş / utanç dolu anılar" (ASLA "siyah tarih / siyah geçmiş / kara tarih"), deyimsel "can’t/couldn’t be helped" ve "unable to help as" -> "elde değil / çaresi yok / yapacak bir şey yok / kendini alamadan" (ASLA "yardım edilemez / yardım edemedi"), "straight face" ("ciddi bir yüzle / istifini bozmadan", ASLA "düz bir yüzle"), "my bad" ("benim hatam / kusura bakma", ASLA "kötüyüm"), "second nature" ("alışkanlık / refleks / huy", ASLA "ikinci doğa"), "go out of one’s way" ("özellikle zahmete girmek / üşenmeden", ASLA "yolundan çıkmak"), "throw/pour cold water on" ("coşkusunu söndürmek / havayı buz gibi yapmak", ASLA "soğuk su dökmek/serpmek"), "under one’s breath" ("alçak sesle / kendi kendine", ASLA "nefesinin altında"), "read the room" ("ortamı oku / havayı kokla", ASLA "odayı oku"), "call it a day" ("bugünlük bu kadar yeter", ASLA "buna bir gün diyelim") ve "elephant in the room" ("ortadaki apaçık sorun / asıl mesele", ASLA "odadaki fil") deyimlerini bağlama göre doğal Türkçeyle karşıla.',
    'Biçim ve Akıcılık Kuralları:',
    '1. Çevirmen notu ((ÇN: ...), (TN: ...)) ASLA ekleme; varsa sil.',
    '2. Düz tırnak (" veya \') KULLANMA; yalnızca kıvrık tırnak (“…”) ve kıvrık kesme (’) kullan.',
    '3. Üç nokta için tek karakter (…) kullan; "bir şekilde", "bir biçimde", "söz konusu", "iş oraya gelince", "-ma/-me hakkında", "açısından/bakımından", işitsel/duygusal "duruyordu" ("sesi şaşkın duruyordu" vb.) ve "-ilmektedir" gibi çeviri kokan kalıplardan kaçın.',
    '4. Ses efektleri (SFX) ve İngilizce ünlemler: Düz metinde ASLA ham Markdown yıldızı (*...*) kullanma; ses efektlerini doğal düz Türkçe yansımalarla yaz (ör. *Clap, clap* -> "Şak, şak", *Knock knock* -> "Tak, tak", *Thud!* -> "Güm!", *Sniff* -> "hık", *Cough* -> "öhö"). "uh", "um", "ugh", "hmph", "mm-hmm/mhm", "pfft", "huh", "boing", "tch", "tsk", "eep", "eek", "ta-da", "phew", "ahem", "teehee", "oof", "meh", "mwah", "smack/clack/bang/buzz" gibi İngilizce ünlem ve ses efektlerini karakterin sesine uygun doğal Türkçeye yerelleştir (ör. "şey", "ııı", "of", "hıh", "hı-hı", "pöf", "ha", "cık", "iiik", "oh", "öhöm", "tadaa"); geçerli Türkçe "eh" ünlemini ve "fufufu", "kyaa" gibi anime gülüşlerini koru.',
    '5. Sana verilen JSON dizisindeki her İngilizce paragraf için birebir aynı uzunlukta bir JSON dize dizisi (["...", "..."]) döndür. Sadece geçerli JSON dizisi yanıtla.',
  ].join('\n\n');

  const userPayload = {
    previous_turkish_context: prevContext.slice(-3),
    english_paragraphs: texts,
  };

  return [
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify(userPayload) },
  ];
}

function buildLlmEditMessages(enTexts, trDrafts, nearbyContext = {}, glossary = loadGlossary()) {
  const glossaryLines = formatGlossarySummary(glossary);
  const disambigLines = formatDisambiguationRules(glossary);
  const prevList = Array.isArray(nearbyContext)
    ? nearbyContext.slice(-3)
    : Array.isArray(nearbyContext.previous)
      ? nearbyContext.previous.slice(-3)
      : [];
  const nextList =
    nearbyContext && !Array.isArray(nearbyContext) && Array.isArray(nearbyContext.next)
      ? nearbyContext.next.slice(0, 2)
      : [];

  const system = [
    'Sen Japon light novel serisi "Alya Bazen Duygularını Rusça Saklar" (Roshidere) için uzman bir iki dilli edebî Türkçe editörsün.',
    'Görevin: İngilizce kaynak metni (`en`), taslak Türkçe paragrafı (`tr_draft`) ve komşu Türkçe bağlamını birlikte okuyarak mekanik çeviri kalıplarını ve bozuk yeniden yazım izlerini akıcı, doğal ve sadık edebî Türkçeye dönüştürmektir.',
    CHARACTER_VOICE_GUIDE,
    `Sözlük ve Terminoloji Kuralları (${glossaryLines}): Kanonik özel adları koru; "Dere", "Tsundere", "Yandere", "Roshidere", "Otaku", "Senpai", "Sensei", "Yuri", "Onii-chan", "Slit-Paisen", "Animate" terimlerini Türkçeleştirme.`,
    disambigLines ? `Bağlamsal Anlam Ayrımı Kuralları (Rol, Sınıf, Akrabalık, Yalancı Eşdeğerler ve Deyimler):\n${disambigLines}` : '',
    'Argo ve Dini İfade Kuralları: "Allah" ve tüm "Allah" temelli İslami deyimleri ("Hay Allah", "Allah aşkına", "her Allah’ın günü", "vallahi", "inşallah", "maşallah" vb.) kesinlikle temizle (sıfır tolerans). İngilizce kaynakta (`en`) açıkça "oh my", "oh my god", "thank god", "god", "goddess", "deity" vb. geçiyorsa "Tanrı / Tanrım / Aman Tanrım" kullanımını koru; kaynakta bunlar yokken ("geez", "jeez", "sheesh", "gosh", "my, my", "oh dear", "thank goodness" vb.) "Tanrı / Tanrım" kullanma ve "geez / jeez / sheesh" ünlemlerini bağlama göre "aman", "ay", "of" veya "off" yap. Ağır küfürleri düşürme ve hakaretleri ASLA "velet" ya da "serseri" ile yumuşatma.',
    'Edebî Düzeltme ve Yapısal Sadakat Kuralları:',
    '1. "bir şekilde", "bir biçimde", "-ma/-me hakkında" (ör. "arkadaş edinme hakkında" -> "arkadaş edinmekte"), "söz konusu", "iş oraya gelince", "açısından/bakımından", işitsel/duygusal "duruyordu" (ör. "sesi şaşkın duruyordu" -> "sesi şaşkın geliyordu", "şaşkın duruyordu" -> "şaşırmış hâldeydi / şaşkın görünüyordu" yerine cümleye uygun doğal fiil) gibi kalıpları kelimesi kelimesine eş anlamlı yamamadan cümlenin anlamına göre doğal Türkçeyle yeniden kur.',
    '2. Kutupluluk ve deyim sadakatini denetle: "Like hell", "No way in hell", "The hell <özne>", "... my ass" ve bağımsız "As if." ret ifadelerinin olumluya dönmesini veya "Cehennem gibi", "Cehennemde olamaz", "kıçım", "Sanki." kalkelerini doğal Türkçe reddiyelerle ("Ne münasebet!", "Hadi oradan!", "Asla olmaz!", "Yok daha neler!") düzelt; "quote unquote" için "alıntı" yerine "sözüm ona / sözde" kullan; "barely ... when / before" ("daha yeni … olmuştu ki", "… atar atmaz"), "barely stopped himself from" ("kendini güçlükle alıkoyduğu"), "couldn’t bring oneself to" ("cesaret edememişti", ASLA "kendini alamıyordu"), beklentiyi boşa çıkaran "only for" ("ama / ne var ki", ASLA "yalnızca … için"), "didn’t just ... because" kuşku kapsamı, "Anything but" ("… olmasın da ne olursa olsun", ASLA "dışında her şey"), "Tell me about it." ("Hiç sorma. / Aynen öyle.", ASLA "Bana anlat.") ve "much less" ("… şöyle dursun") cümlelerinde zamansal, deyimsel ve olumsuz kapsamı koru.',
    '3. İki karakterli paragraflarda Türkçe gizli özne (pro-drop), "-an/-en" sıfat-fiil bağlantısı ve "kendi" dönüşlü zamirini kaynak metne göre doğrula: öznenin yaptığı eylemi "-an/-en" ortacıyla nesne konumundaki diğer karaktere bağlama, "the former / the latter" ifadelerini doğru karakter adıyla karşıla ve başka bir karaktere ait "his/her" iyeliğini "kendi" ile çevirme. Ayrıca jest kutupluluğu ve iki dilli anlam tersine çevirmelerini düzelt: "shake/shook one’s head" ret jestinde yalın "başını salladı" yerine "başını iki yana salladı / hayır anlamında başını salladı" kullan, "cross/crossed one’s arms" -> "kollarını kavuşturmak" (ASLA "kollarını çaprazlamak"), "nurse/nursing" -> "bakmak/ilgilenmek" (ASLA "emzirmek"), "black history" -> "utanç verici geçmiş" (ASLA "siyah tarih / siyah geçmiş / kara tarih"), deyimsel "can’t/couldn’t be helped" / "unable to help as" -> "elde değil / çaresi yok / kendini alamadan" (ASLA "yardım edilemez / yardım edemedi"), diyalog başındaki "Nee," / "Nee~" -> "Şey/Hey/Baksana" (ASLA "Hayır"). Yalancı eşdeğerleri ("sympathetic/sympathy" -> "sempatik/sempati", "figure" -> "figür", "nervous" -> "sinirli", "college" -> "kolej", mecazi/mutfak "intoxicated" -> "sarhoş", "sensible/sensitive" karışımı) ve deyim kalkelerini ("straight face" -> "düz bir yüzle", "my bad" -> "kötüyüm", "second nature" -> "ikinci doğa", "go out of one’s way" -> "yolundan çıkmak/çekilmek", "throw/pour cold water on" -> "soğuk su dökmek/serpmek", "under one’s breath" -> "nefesinin altında", "read the room" -> "odayı oku", "call it a day" -> "buna bir gün diyelim", "elephant in the room" -> "odadaki fil") bağlam temelli doğal Türkçeyle düzelt.',
    '4. Süslü parantez içindeki {...} Rusça fısıltı bloklarının sayısını ve ayraçlarını AYNEN koru.',
    '5. Diyalog tırnak sayısını (“…”) ve tek replik içindeki sen/siz ile -sama hitap uyumunu koru; düz tırnak (" veya \') kullanma.',
    '6. "ÇN:" ile başlayan bağımsız dipnot paragraflarını silme; satır içi "(TN: ...)" notlarını temizle.',
    '7. Düz metinde ham Markdown yıldızı (*...*) bırakma; ses efektlerini düz Türkçe yansımalara çevir ve "uh", "um", "ugh", "hmph", "mm-hmm/mhm", "pfft", "huh", "boing", "tch", "tsk", "eep", "eek", "ta-da", "phew", "ahem", "teehee", "oof", "meh", "mwah" gibi İngilizce ünlemleri karakter tonuna uygun Türkçeye yerelleştir (bağımsız sahne ayraçlarını, "ÇN:" dipnotlarını, Türkçe "eh" ünlemini ve "fufufu"/"kyaa" anime gülüşlerini koru).',
    '8. Girdi dizisindeki her öğe için BİREBİR aynı uzunlukta geçerli bir JSON dize dizisi (["...", "..."]) döndür.',
  ].join('\n\n');

  const pairs = trDrafts.map((draft, idx) => ({
    index: idx,
    en: String(enTexts[idx] || ''),
    tr_draft: String(draft || ''),
  }));

  const userPayload = {
    nearby_turkish_context: {
      previous: prevList,
      next: nextList,
    },
    paragraphs_to_edit: pairs,
  };

  return [
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify(userPayload) },
  ];
}

function parseJsonStringArray(raw, expectedLength) {
  const cleaned = String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const arr = JSON.parse(cleaned);
  if (Array.isArray(arr) && arr.length === expectedLength) {
    return arr.map((x) => String(x || ''));
  }
  return null;
}

async function callLlmJsonArray(messages, expectedLength, opts = {}) {
  if (opts && typeof opts.llmClient === 'function') {
    const customOut = await opts.llmClient(messages, expectedLength);
    if (Array.isArray(customOut) && customOut.length === expectedLength) {
      return customOut.map((x) => String(x || ''));
    }
    if (typeof customOut === 'string') {
      return parseJsonStringArray(customOut, expectedLength);
    }
    return null;
  }

  if (process.env.OPENAI_API_KEY) {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    const base = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        messages,
      }),
    });
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
    const j = await res.json();
    const raw = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
    const parsed = parseJsonStringArray(raw, expectedLength);
    if (parsed) return parsed;
  }

  if (process.env.GEMINI_API_KEY) {
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: messages[0].content }] },
        contents: [{ role: 'user', parts: [{ text: messages[1].content }] }],
        generationConfig: { temperature: 0.25, responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const j = await res.json();
    const raw =
      (j.candidates &&
        j.candidates[0] &&
        j.candidates[0].content &&
        j.candidates[0].content.parts &&
        j.candidates[0].content.parts.map((p) => p.text || '').join('')) ||
      '';
    const parsed = parseJsonStringArray(raw, expectedLength);
    if (parsed) return parsed;
  }

  if (process.env.ANTHROPIC_API_KEY) {
    const model = process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature: 0.25,
        system: messages[0].content,
        messages: [{ role: 'user', content: messages[1].content }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
    const j = await res.json();
    const raw = (j.content && j.content[0] && j.content[0].text) || '';
    const parsed = parseJsonStringArray(raw, expectedLength);
    if (parsed) return parsed;
  }

  return null;
}

async function translateChunkViaLlm(texts, prevContext, glossary, opts = {}) {
  const messages = buildLlmMessages(texts, prevContext, glossary);
  return callLlmJsonArray(messages, texts.length, opts);
}

function countWhisperSpans(str) {
  return (String(str || '').match(/\{[^}]+\}/gu) || []).length;
}

async function editChunkViaLlm(enTexts, trDrafts, nearbyContext = {}, glossary = loadGlossary(), opts = {}) {
  if (!Array.isArray(trDrafts) || trDrafts.length === 0) return [];
  const alignedEn = trDrafts.map((_, i) => normalizeWhisperBraces(enTexts && enTexts[i] ? enTexts[i] : ''));
  const messages = buildLlmEditMessages(alignedEn, trDrafts, nearbyContext, glossary);
  const edited = await callLlmJsonArray(messages, trDrafts.length, opts);
  if (!edited) return null;

  const preserveFlags = Array.isArray(opts.preserveOddQuotesFlags) ? opts.preserveOddQuotesFlags : [];
  return edited.map((candidate, i) => {
    const orig = String(trDrafts[i] || '');
    const preserveOddQuotes = Boolean(preserveFlags[i]);
    if (/^\s*ÇN\s*:/u.test(orig) && !/^\s*ÇN\s*:/u.test(candidate)) {
      return orig;
    }
    const refined = refineLiteraryTurkish(candidate, glossary, { preserveOddQuotes });
    if (!refined) return refineLiteraryTurkish(orig, glossary, { preserveOddQuotes });
    // Rusça {...} fısıltı bloklarını kaybetme
    if (countWhisperSpans(orig) > 0 && countWhisperSpans(refined) < countWhisperSpans(orig)) {
      return refineLiteraryTurkish(orig, glossary, { preserveOddQuotes });
    }
    return refined;
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function extractGoogleBatchItemText(item, from = 'en') {
  if (typeof item === 'string') return item;
  if (!Array.isArray(item) || item.length === 0) return '';
  if (
    item.length === 2 &&
    typeof item[0] === 'string' &&
    typeof item[1] === 'string' &&
    /^[a-z]{2,3}(?:-[A-Za-z]{2,4})?$/.test(item[1]) &&
    (from === 'auto' || item[1].toLowerCase() === String(from).toLowerCase())
  ) {
    return item[0];
  }
  if (item.every((x) => typeof x === 'string')) {
    return item
      .map((x) => x.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (item.every((x) => Array.isArray(x))) {
    return item
      .map((seg) => (typeof seg[0] === 'string' ? seg[0].trim() : extractGoogleBatchItemText(seg, from)))
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return typeof item[0] === 'string' ? item[0] : extractGoogleBatchItemText(item[0], from);
}

async function googleBatchTranslate(texts, from = 'en', to = 'tr') {
  const body = new URLSearchParams();
  for (const t of texts) body.append('q', t);

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(
        `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(from)}&tl=${encodeURIComponent(to)}`,
        {
          method: 'POST',
          headers: {
            'User-Agent': UA,
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            Referer: 'https://translate.google.com/',
          },
          body: body.toString(),
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const flat = data.map((d) => extractGoogleBatchItemText(d, from));
      if (flat.length === texts.length) return flat;
    } catch {
      await sleep(500 * (attempt + 1));
    }
  }

  // Yedek uç nokta: translate.googleapis.com tekil/birleşik çağrı
  const fallbackOut = [];
  for (const t of texts) {
    let translated = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const u =
          'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=' +
          encodeURIComponent(t);
        const r = await fetch(u, { headers: { 'User-Agent': UA } });
        if (r.ok) {
          const j = await r.json();
          translated = Array.isArray(j[0]) ? j[0].map((seg) => seg[0] || '').join('') : '';
          if (translated) break;
        }
      } catch {}
      await sleep(350 * (attempt + 1));
    }
    fallbackOut.push(translated || t);
  }
  return fallbackOut;
}

async function deeplBatchTranslate(texts) {
  const deeplKey = getDeeplKey();
  if (!deeplKey) return null;
  try {
    const r = await fetch('https://api-free.deepl.com/v2/translate', {
      method: 'POST',
      headers: {
        Authorization: 'DeepL-Auth-Key ' + deeplKey,
        'Content-Type': 'application/json',
        'User-Agent': UA,
      },
      body: JSON.stringify({
        text: texts,
        source_lang: 'EN',
        target_lang: 'TR',
        split_sentences: 'nonewlines',
        preserve_formatting: true,
      }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    if (j.translations && j.translations.length === texts.length) {
      return j.translations.map((x) => x.text);
    }
  } catch {}
  return null;
}

function resolveTranslationEngineDescriptor(opts = {}) {
  const deeplActive = Boolean((opts && opts.deeplKey) || getDeeplKey());
  if (opts && typeof opts.llmClient === 'function') {
    return {
      provider: String(opts.providerName || opts.provider || 'custom-llm'),
      model: String(opts.model || 'custom'),
      draftEngine: opts.draftFirst ? (deeplActive ? 'deepl' : 'google') : null,
    };
  }
  const explicitProvider = opts && opts.provider ? String(opts.provider).toLowerCase() : '';
  if (explicitProvider === 'openai' || (!explicitProvider && process.env.OPENAI_API_KEY)) {
    return {
      provider: 'openai',
      model: String((opts && opts.model) || process.env.OPENAI_MODEL || 'gpt-4o-mini'),
      draftEngine: opts.draftFirst ? (deeplActive ? 'deepl' : 'google') : null,
    };
  }
  if (explicitProvider === 'gemini' || (!explicitProvider && process.env.GEMINI_API_KEY)) {
    return {
      provider: 'gemini',
      model: String((opts && opts.model) || process.env.GEMINI_MODEL || 'gemini-2.0-flash'),
      draftEngine: opts.draftFirst ? (deeplActive ? 'deepl' : 'google') : null,
    };
  }
  if (explicitProvider === 'anthropic' || (!explicitProvider && process.env.ANTHROPIC_API_KEY)) {
    return {
      provider: 'anthropic',
      model: String((opts && opts.model) || process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest'),
      draftEngine: opts.draftFirst ? (deeplActive ? 'deepl' : 'google') : null,
    };
  }
  if (explicitProvider === 'deepl' || (!explicitProvider && deeplActive)) {
    return {
      provider: 'deepl',
      model: String((opts && opts.model) || 'deepl-v2'),
      draftEngine: opts.draftFirst ? 'deepl' : null,
    };
  }
  return {
    provider: 'google',
    model: String((opts && opts.model) || 'gtx'),
    draftEngine: opts.draftFirst ? (deeplActive ? 'deepl' : 'google') : null,
  };
}

function computeGlossaryDigest(glossary) {
  const active = glossary && typeof glossary === 'object' ? glossary : loadGlossary();
  const sortedEntries = Object.entries(active)
    .filter(([k]) => !k.startsWith('_'))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const disambig = loadGlossaryDisambiguation(active);
  const sortedDisambig = Object.keys(disambig)
    .sort()
    .map((section) => [
      section,
      disambig[section] && typeof disambig[section] === 'object'
        ? Object.entries(disambig[section]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        : disambig[section],
    ]);
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ entries: sortedEntries, disambiguation: sortedDisambig }))
    .digest('hex')
    .slice(0, 16);
}

function computePromptDigest(glossary, opts = {}) {
  if (opts && opts.promptDigest) return String(opts.promptDigest);
  const active = glossary && typeof glossary === 'object' ? glossary : loadGlossary();
  const transSys = buildLlmMessages(['__probe__'], [], active)[0].content;
  const editSys = buildLlmEditMessages(['__probe__'], ['__probe__'], {}, active)[0].content;
  const salt = opts && opts.promptSalt ? `\n---\n${opts.promptSalt}` : '';
  return crypto
    .createHash('sha256')
    .update(`${transSys}\n---\n${editSys}${salt}`)
    .digest('hex')
    .slice(0, 16);
}

function computeChunkCacheKey(texts, glossary = loadGlossary(), opts = {}) {
  const prepared = (Array.isArray(texts) ? texts : []).map(normalizeWhisperBraces);
  const activeGlossary = glossary && typeof glossary === 'object' ? glossary : loadGlossary();
  const engine = resolveTranslationEngineDescriptor(opts);
  const payload = {
    v: 4,
    texts: prepared,
    provider: engine.provider,
    model: engine.model,
    draftFirst: Boolean(opts.draftFirst),
    draftEngine: engine.draftEngine,
    llmEdit: Boolean(opts.llmEdit),
    promptDigest: computePromptDigest(activeGlossary, opts),
    glossaryDigest: computeGlossaryDigest(activeGlossary),
  };
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 28);
}

async function translateChunk(texts, prevContext, glossary, volSlug, opts = {}) {
  const { force = false } = opts;
  const activeGlossary = glossary && typeof glossary === 'object' ? glossary : loadGlossary();
  const prepared = texts.map(normalizeWhisperBraces);
  const hash = computeChunkCacheKey(texts, activeGlossary, opts);
  const baseCacheDir = opts && opts.cacheDir ? opts.cacheDir : CACHE_DIR;
  const chunkCacheFile = path.join(ensureDir(path.join(baseCacheDir, `vol_${volSlug || '4'}`)), `${hash}.json`);

  if (!force && fs.existsSync(chunkCacheFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(chunkCacheFile, 'utf8'));
      if (Array.isArray(cached) && cached.length === texts.length) {
        return cached.map((t) => refineLiteraryTurkish(t, activeGlossary));
      }
    } catch {}
  }

  let rawTranslations = null;
  let usedDirectLlm = false;
  const hasLlmKey = hasLlmProvider(opts);

  if (hasLlmKey && !opts.draftFirst) {
    try {
      rawTranslations = await translateChunkViaLlm(prepared, prevContext, activeGlossary, opts);
      if (rawTranslations) usedDirectLlm = true;
    } catch (err) {
      console.warn(`  [llm uyarı] API çağrısı yedek motora devredildi: ${err.message}`);
    }
  }

  if (!rawTranslations) {
    rawTranslations = (await deeplBatchTranslate(prepared)) || (await googleBatchTranslate(prepared));
  }

  // Taslakta çeviri kalıbı puanı yüksekse veya MT yedeğinden geldiyse iki dilli LLM editörüyle iyileştir
  const needsLlmEdit =
    hasLlmKey &&
    (opts.llmEdit ||
      !usedDirectLlm ||
      rawTranslations.some((tr, idx) => score('0', idx, tr).score >= 2));

  let refined;
  if (needsLlmEdit) {
    try {
      const edited = await editChunkViaLlm(
        prepared,
        rawTranslations,
        { previous: prevContext },
        activeGlossary,
        opts
      );
      if (edited && edited.length === texts.length) {
        refined = edited;
      }
    } catch (err) {
      console.warn(`  [llm editör uyarı] Taslak cilası deterministik katmana devredildi: ${err.message}`);
    }
  }

  if (!refined) {
    refined = rawTranslations.map((tr) => refineLiteraryTurkish(tr, activeGlossary));
  }

  fs.writeFileSync(chunkCacheFile, JSON.stringify(refined));
  return refined;
}

const FIXED_CHAPTER_TR = {
  Illustrations: 'İllüstrasyonlar',
  İllüstrasyonlar: 'İllüstrasyonlar',
  Prologue: 'Önsöz',
  Epilogue: 'Sonsöz',
  Afterword: 'Yazarın Notu',
  Interlude: 'Ara Bölüm',
};

async function translateChaptersJson(volCfg, glossary, opts = {}) {
  if (!fs.existsSync(volCfg.titlesFile)) return;
  const meta = JSON.parse(fs.readFileSync(volCfg.titlesFile, 'utf8'));
  if (!Array.isArray(meta.chapters) || !meta.chapters.length) return;

  const FIXED_TR = FIXED_CHAPTER_TR;

  const toTranslate = [];
  const indices = [];

  meta.chapters.forEach((ch, idx) => {
    const srcTitle = String(ch.enTitle || ch.title || '').trim();
    if (!srcTitle || FIXED_TR[srcTitle]) {
      if (FIXED_TR[srcTitle]) ch.title = FIXED_TR[srcTitle];
      return;
    }
    if (/^Chapter\s+(\d+)$/i.test(srcTitle)) {
      ch.title = 'Bölüm ' + srcTitle.match(/\d+/)[0];
      return;
    }
    toTranslate.push(srcTitle);
    indices.push(idx);
  });

  if (toTranslate.length) {
    const trList = await translateChunk(toTranslate, [], glossary, `${volCfg.slug}_titles`, opts);
    indices.forEach((chIdx, k) => {
      const cleanTitle = trList[k]
        .replace(/^[“"]+|[”"]+$/g, '')
        .replace(/\.$/, '')
        .trim();
      meta.chapters[chIdx].title = cleanTitle || meta.chapters[chIdx].enTitle;
    });
  }

  meta.titles = {};
  for (const ch of meta.chapters) {
    meta.titles[String(ch.startPage)] = ch.title;
  }

  fs.writeFileSync(volCfg.titlesFile, JSON.stringify(meta, null, 2));
}

const ALIGN_PROPER_NAMES = [
  'Masachika', 'Alisa', 'Alya', 'Yuki', 'Masha', 'Maria', 'Ayano', 'Chisaki',
  'Touya', 'Sayaka', 'Nonoa', 'Kenzaki', 'Suou', 'Kuze', 'Yumi', 'Gensei',
  'Kyotarou', 'Sarashina', 'Miyamae', 'Kimishima', 'Elena', 'Hikaru', 'Takeshi',
];

const SOURCE_PAGE_WATERMARK_RE =
  /(?:^(?:About\s+the\s+Translators|Fan\s+Translator['’]?s?\s+Note|Çevirmen\s+Hakkında|Hayran\s+Çevirmen\p{L}*\s+Notu)(?!\p{L})|TLed\s+and\s+Edited\s+by\s*:\s*NaCl|I['’]m\s+NaCl,\s+one\s+of\s+the\s+fan\s+translators|ben\s+NaCl|Translation\s*,\s*(?:EPUB|PDF)\s*:\s*NaCl|solely\s+non-profit|do\s+not\s+reupload|reprint\s+or\s+resell|ad-link\s+shorteners|other\s+series\s+we\s+fan\s+translate|fandom\s+discord|join\s+our\s+discord|victim\s+mentality\s+bullshit|emulate\s+the\s+attitude\s+and\s+personality\s+of\s+this\s+chapter|bölümün\s+anlatıcısının\s+tavrını\s+ve\s+kişiliğini\s+taklit|KADOKAWA\s+CORPORATION|All\s+rights\s+reserved)/imu;

const SOURCE_LINE_WATERMARK_RE =
  /(?:^\s*\[\d+\]\s*:|(?<!\p{L})(?:TN|T\/N|TL\s*Note)\s*:|jnovels|oceanofpdf|justlightnovels)/iu;

const SOURCE_OCR_DIVIDER_RE =
  /^(?:\{?\d*\s*)?(?:wh\s*ok|we\s*ok|wr\s*ok|wt\s*wk|wf\s*k|wT\s*k|aw\s*Sek|wae\s*ponnn|WTk|Vay\s+ponnn)(?:\s+\d+\)?)?$/iu;

function isCleanableSourceGarble(text) {
  const ln = String(text || '').trim();
  if (!ln) return true;
  if (isSceneDividerText(ln)) return false;
  if (/^(?:Page\s+)?\d{1,3}$/iu.test(ln)) return true;
  if (/^[,;:.~*\-—–_\\/|()[\]{}@£™®©0-9\s]+$/u.test(ln) && !/^(?:\.{3}|…)$/u.test(ln)) return true;
  if (/^(?:1\s+enel™?|ies\s+ato!|cases\s*;|i\)|on\s+ee|1S|ay\s+88|88\s+ay|nM|2a|2P|I\s+y|‘\s*e\s+I\s+laws\s+S)$/iu.test(ln)) {
    return true;
  }
  return isOcrGarbleParagraph(ln);
}

function extractCleanSourceParagraphs(rawPageText) {
  const raw = String(rawPageText || '').replace(/\r/g, '').trim();
  if (!raw) return [];
  if (SOURCE_PAGE_WATERMARK_RE.test(raw)) return [];

  const cleanedLines = raw
    .replace(/Page\s+\d+\s*Goldenagato[^\n]*/giu, '')
    .replace(/Goldenagato\s*\|\s*mp4directs\s*\.\s*com/giu, '')
    .replace(/\(\s*(?:TN|T\/N|TL\s*note|Translator['’]?s?\s*note)\s*:[\s\S]*?\)/giu, '')
    .replace(/\s*\[\d+\]\s*:\s+[^\n]+$/gmu, '')
    .split('\n')
    .map((ln) => {
      const s = ln.trim();
      if (!s) return '';
      if (SOURCE_OCR_DIVIDER_RE.test(s)) return '⋆⋅☆⋅⋆';
      if (AD_RE.test(s) || LEAKED_FOOTNOTE_RE.test(s) || SOURCE_LINE_WATERMARK_RE.test(s)) return '';
      if (isCleanableSourceGarble(s)) return '';
      return ln;
    })
    .join('\n');

  return extractSourceParagraphs(cleanedLines)
    .map((p) => {
      const cleanP = p.replace(/(?<!^)\[\d+\](?!\s*:)/gu, '').replace(/\s+/g, ' ').trim();
      if (!cleanP) return '';
      if (SOURCE_OCR_DIVIDER_RE.test(cleanP)) return '⋆⋅☆⋅⋆';
      if (AD_RE.test(cleanP) || LEAKED_FOOTNOTE_RE.test(cleanP) || SOURCE_LINE_WATERMARK_RE.test(cleanP)) return '';
      if (isCleanableSourceGarble(cleanP)) return '';
      return cleanP;
    })
    .filter(Boolean);
}

function paragraphAnchorFeatures(text) {
  const s = String(text || '').trim();
  const quotes = (s.match(/[\u201c"]/gu) || []).length;
  const singleQuotes = (s.match(/\u2018[^\u2018\n]{1,280}\u2019/gu) || []).length;
  const whispers = (s.match(/\{[^}]+\}|【[^】]+】/gu) || []).length;
  const ellipsisStart = /^(?:\.{2,}|…)(?!\s*[”"])/.test(s);
  const divider = isSceneDividerText(s);
  const wordCount = s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const names = ALIGN_PROPER_NAMES.filter((n) => new RegExp(`(?<!\\p{L})${n}`, 'u').test(s));
  const nums = [...new Set(s.match(/(?<!\p{N})\d{1,4}(?!\p{N})/gu) || [])];
  const hasQuestion = s.includes('?');
  const hasExclaim = s.includes('!');
  return { s, quotes, singleQuotes, whispers, ellipsisStart, divider, wordCount, names, nums, hasQuestion, hasExclaim };
}

function pairSimilarityScore(enFeat, trFeat) {
  if (enFeat.divider || trFeat.divider) {
    return enFeat.divider && trFeat.divider ? 8 : -8;
  }
  let sc = 1.5;
  const enHasQuote = enFeat.quotes > 0;
  const trHasQuote = trFeat.quotes > 0;
  if (enHasQuote === trHasQuote) sc += enHasQuote ? 3.0 : 1.2;
  else sc -= 2.5;

  if (enFeat.whispers > 0 && trFeat.whispers > 0) sc += 3.5;
  else if (enFeat.whispers !== trFeat.whispers) sc -= 3.0;

  if (enFeat.ellipsisStart && trFeat.ellipsisStart) sc += 2.2;
  else if (enFeat.ellipsisStart !== trFeat.ellipsisStart) sc -= 2.8;
  if (enFeat.hasQuestion === trFeat.hasQuestion && enFeat.hasQuestion) sc += 0.8;
  if (enFeat.hasExclaim === trFeat.hasExclaim && enFeat.hasExclaim) sc += 0.6;

  for (const nm of enFeat.names) {
    if (trFeat.names.includes(nm) || (nm === 'Masha' && trFeat.s.includes('Maşa'))) sc += 1.6;
    else sc -= 1.2;
  }
  for (const num of enFeat.nums) {
    if (trFeat.nums.includes(num)) sc += 1.2;
  }

  const ew = Math.max(1, enFeat.wordCount);
  const tw = Math.max(1, trFeat.wordCount);
  const ratio = tw / ew;
  if (ratio >= 0.45 && ratio <= 1.45) sc += 1.5;
  else if (ratio < 0.22 || ratio > 2.4) sc -= 2.2;
  else sc -= 0.6;

  return sc;
}

function extractStoryParagraphsOnly(paras) {
  return (Array.isArray(paras) ? paras : []).filter((t) => !/^\s*ÇN\s*:/u.test(String(t || '')));
}

function hasUnbalancedOuterQuotes(text) {
  const s = String(text || '');
  const curly = (s.match(/[\u201c\u201d]/gu) || []).length;
  if (curly > 0) return curly % 2 === 1;
  const straight = (s.match(/"/gu) || []).length;
  return straight % 2 === 1;
}

function isEnSentenceSplitAcrossBoundary(enLeft, enRight) {
  const left = String(enLeft || '').trim();
  const right = String(enRight || '').trim();
  if (!right) return false;
  if (/^[a-z,;:)\]}]/u.test(right)) return true;
  if (hasUnbalancedOuterQuotes(right) && !/^[\u201c"]/u.test(right)) return true;
  if (left && /,\s*[\u201d"’)]?$/u.test(left)) return true;
  if (left && !/[.!?…”"’)}\*⋆◇]$/u.test(left)) return true;
  if (left && hasUnbalancedOuterQuotes(left)) return true;
  return false;
}

function isCoveredByPrevStoryTail(enHead, prevStoryTail, prevEnTail = '', curStoryHead = '', nextEnOnPage = '') {
  const head = String(enHead || '').trim();
  const prevTr = String(prevStoryTail || '').trim();
  const curTr = String(curStoryHead || '').trim();
  const nextEn = String(nextEnOnPage || '').trim();
  if (!head || !prevTr || isSceneDividerText(head)) return false;

  // Mevcut sayfanın ilk hikâye paragrafı zaten üç nokta veya küçük harfle devam parçası taşıyorsa, bu sayfada çevrilmiştir.
  if (curTr && /^(?:\.{2,}|…|[\p{Ll}])/u.test(curTr)) return false;

  const headFeat = paragraphAnchorFeatures(head);
  const prevTrFeat = paragraphAnchorFeatures(prevTr);
  const prevEn = String(prevEnTail || '').trim();
  const splitAcross = isEnSentenceSplitAcrossBoundary(prevEn, head);
  const prevEndsCleanly = /[.!?…”’)~}]$/u.test(prevTr) && !/(?:\.{2,}|…)$/u.test(prevTr);

  if (splitAcross) {
    if (!prevEndsCleanly) return false;
    if (prevEn) {
      const prevEnFeat = paragraphAnchorFeatures(prevEn);
      const combinedWords = prevEnFeat.wordCount + headFeat.wordCount;
      if (prevTrFeat.wordCount >= Math.max(3, Math.floor(combinedWords * 0.42))) {
        return true;
      }
    } else if (prevTrFeat.wordCount >= Math.max(4, Math.floor(headFeat.wordCount * 0.55))) {
      return true;
    }
    return false;
  }

  if (prevEn) {
    const normHead = head.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const normPrev = prevEn.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (normHead && normPrev && (normPrev.includes(normHead) || normHead.includes(normPrev))) {
      return true;
    }
    if (!prevEndsCleanly) return false;

    const prevEnFeat = paragraphAnchorFeatures(prevEn);
    const simToHead = pairSimilarityScore(headFeat, prevTrFeat);
    const simToPrevEn = pairSimilarityScore(prevEnFeat, prevTrFeat);
    const curMatchesNextBetter = (() => {
      if (!curTr) return true;
      const curTrFeat = paragraphAnchorFeatures(curTr);
      const curToHead = pairSimilarityScore(headFeat, curTrFeat);
      if (nextEn) {
        const nextEnFeat = paragraphAnchorFeatures(nextEn);
        const curToNext = pairSimilarityScore(nextEnFeat, curTrFeat);
        return curToNext > curToHead && simToHead > curToHead;
      }
      return simToHead > curToHead + 1.0;
    })();

    // Tam bir kaynak paragrafı önceki sayfanın sonuna çekilmişse (ör. C4.5 s.125[-1] <- s.126[0])
    if (
      curMatchesNextBetter &&
      simToHead >= 3.8 &&
      prevTrFeat.wordCount >= Math.max(4, Math.floor(headFeat.wordCount * 0.6)) &&
      simToHead >= simToPrevEn + 1.8
    ) {
      return true;
    }

    // Önceki sayfanın son paragrafıyla tek TR paragrafında birleştirilmişse
    const combinedEnFeat = paragraphAnchorFeatures(`${prevEn} ${head}`);
    const combinedSim = pairSimilarityScore(combinedEnFeat, prevTrFeat);
    if (
      curMatchesNextBetter &&
      nextEn &&
      curTr &&
      combinedSim >= 3.8 &&
      prevTrFeat.wordCount >= Math.max(6, Math.floor((prevEnFeat.wordCount + headFeat.wordCount) * 0.68))
    ) {
      return true;
    }
    return false;
  }

  // prevEn verilmemiş sentetik çağrılarda çapa benzerliğiyle kontrol et
  if (!prevEndsCleanly) return false;
  const sim = pairSimilarityScore(headFeat, prevTrFeat);
  if (sim >= 3.8 && prevTrFeat.wordCount >= Math.max(4, Math.floor(headFeat.wordCount * 0.6))) {
    return true;
  }
  return false;
}

function isCoveredByNextStoryHead(enTail, nextStoryHead, nextEnHead = '') {
  const tail = String(enTail || '').trim();
  const nextTr = String(nextStoryHead || '').trim();
  if (!tail || !nextTr || isSceneDividerText(tail)) return false;

  const tailFeat = paragraphAnchorFeatures(tail);
  const nextTrFeat = paragraphAnchorFeatures(nextTr);
  const splitAcross = isEnSentenceSplitAcrossBoundary(tail, nextEnHead);

  if (splitAcross && /^(?:\.{2,}|…|[\p{Ll}])/u.test(nextTr)) {
    return true;
  }
  const sim = pairSimilarityScore(tailFeat, nextTrFeat);
  if (sim >= 3.2 && nextTrFeat.wordCount >= Math.max(3, Math.floor(tailFeat.wordCount * 0.5))) {
    return true;
  }
  return false;
}

/**
 * Kaynak EN paragrafları ile mevcut TR hikâye paragraflarını monotonik DP ile hizalar;
 * komşu sayfa hikâye kuyruğu/başını (ÇN: notlarını yok sayarak) denetleyip
 * sayfa geçişlerinde zaten karşılanmış cümle parçalarını tekrar eklemez.
 */
function alignParagraphsOnPage(enParas, trStoryParas, neighborCtx = {}) {
  const m = enParas.length;
  const cleanStoryTr = extractStoryParagraphsOnly(trStoryParas);
  const n = cleanStoryTr.length;
  if (m === 0) return { pairs: [], omitted: [], coveredByPrev: [], coveredByNext: [] };

  const prevStory = extractStoryParagraphsOnly(neighborCtx.prevTrParas);
  const nextStory = extractStoryParagraphsOnly(neighborCtx.nextTrParas);
  const prevStoryTail = prevStory.length ? prevStory[prevStory.length - 1] : '';
  const nextStoryHead = nextStory.length ? nextStory[0] : '';
  const prevEnParas = Array.isArray(neighborCtx.prevEnParas)
    ? neighborCtx.prevEnParas
    : neighborCtx.prevEnRawText
      ? extractCleanSourceParagraphs(neighborCtx.prevEnRawText)
      : [];
  const nextEnParas = Array.isArray(neighborCtx.nextEnParas)
    ? neighborCtx.nextEnParas
    : neighborCtx.nextEnRawText
      ? extractCleanSourceParagraphs(neighborCtx.nextEnRawText)
      : [];
  const prevEnTail = prevEnParas.length ? prevEnParas[prevEnParas.length - 1] : '';
  const nextEnHead = nextEnParas.length ? nextEnParas[0] : '';

  if (n === 0) {
    const rawOmitted = enParas.map((enText, idx) => ({ enIndex: idx, enText, insertAtTrIndex: 0 }));
    const coveredByPrev = [];
    const filtered = rawOmitted.filter((om) => {
      if (om.enIndex === 0 && isCoveredByPrevStoryTail(om.enText, prevStoryTail, prevEnTail, '', enParas[1] || '')) {
        coveredByPrev.push(om);
        return false;
      }
      return true;
    });
    return { pairs: [], omitted: filtered, coveredByPrev, coveredByNext: [] };
  }

  const enF = enParas.map(paragraphAnchorFeatures);
  const trF = cleanStoryTr.map(paragraphAnchorFeatures);
  const enF2 = Array.from({ length: Math.max(0, m - 1) }, (_, i) =>
    paragraphAnchorFeatures(enParas[i] + ' ' + enParas[i + 1])
  );
  const enF3 = Array.from({ length: Math.max(0, m - 2) }, (_, i) =>
    !enF[i].divider && !enF[i + 1].divider && !enF[i + 2].divider
      ? paragraphAnchorFeatures(enParas[i] + ' ' + enParas[i + 1] + ' ' + enParas[i + 2])
      : null
  );
  const trF2 = Array.from({ length: Math.max(0, n - 1) }, (_, j) =>
    paragraphAnchorFeatures(cleanStoryTr[j] + ' ' + cleanStoryTr[j + 1])
  );
  const trF3 = Array.from({ length: Math.max(0, n - 2) }, (_, j) =>
    !trF[j].divider && !trF[j + 1].divider && !trF[j + 2].divider
      ? paragraphAnchorFeatures(cleanStoryTr[j] + ' ' + cleanStoryTr[j + 1] + ' ' + cleanStoryTr[j + 2])
      : null
  );

  function scoreShiftedTwoByTwo(i, j) {
    const e0 = enF[i];
    const e1 = enF[i + 1];
    const t0 = trF[j];
    const t1 = trF[j + 1];
    if (e0.divider || e1.divider || t0.divider || t1.divider) return null;
    const enQ = (e0.quotes > 0 ? 1 : 0) + (e1.quotes > 0 ? 1 : 0);
    const trQ = (t0.quotes > 0 ? 1 : 0) + (t1.quotes > 0 ? 1 : 0);
    if (enQ > trQ) return null;
    if (e0.whispers + e1.whispers > t0.whispers + t1.whispers) return null;

    let best = null;
    const lead0 = cleanStoryTr[j].match(/^(?:\([^()]+\)|“[^”]+”|[^.!?…]+(?:[.!?…]+[)”’]*)?)\s+([\s\S]+)$/u);
    if (lead0) {
      const leadStr = cleanStoryTr[j].slice(0, cleanStoryTr[j].length - lead0[1].length).trim();
      const restStr = `${lead0[1].trim()} ${cleanStoryTr[j + 1]}`;
      const sA = pairSimilarityScore(e0, paragraphAnchorFeatures(leadStr));
      const sB = pairSimilarityScore(e1, paragraphAnchorFeatures(restStr));
      if (sA >= 3.2 && sB >= 3.2) {
        best = sA + sB - 0.6;
      }
    }

    const lead1 = cleanStoryTr[j + 1].match(/^(?:\([^()]+\)|“[^”]+”|[^.!?…]+(?:[.!?…]+[)”’]*)?)\s+([\s\S]+)$/u);
    if (lead1) {
      const lead1Str = cleanStoryTr[j + 1].slice(0, cleanStoryTr[j + 1].length - lead1[1].length).trim();
      const headStr = `${cleanStoryTr[j]} ${lead1Str}`;
      const tailStr = lead1[1].trim();
      const sA = pairSimilarityScore(e0, paragraphAnchorFeatures(headStr));
      const sB = pairSimilarityScore(e1, paragraphAnchorFeatures(tailStr));
      if (sA >= 3.2 && sB >= 3.2) {
        const cand = sA + sB - 0.6;
        if (best === null || cand > best) best = cand;
      }
    }
    return best;
  }

  const SKIP_EN_PENALTY = -2.1;
  const SKIP_TR_PENALTY = -2.4;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(-Infinity));
  const bt = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(null));
  dp[0][0] = 0;

  for (let i = 0; i <= m; i++) {
    for (let j = 0; j <= n; j++) {
      const cur = dp[i][j];
      if (cur === -Infinity) continue;

      if (i < m && j < n) {
        const s11 = cur + pairSimilarityScore(enF[i], trF[j]);
        if (s11 > dp[i + 1][j + 1]) {
          dp[i + 1][j + 1] = s11;
          bt[i + 1][j + 1] = { di: 1, dj: 1 };
        }
      }
      if (i + 1 < m && j < n) {
        const s21 = cur + pairSimilarityScore(enF2[i], trF[j]) - 0.35;
        if (s21 > dp[i + 2][j + 1]) {
          dp[i + 2][j + 1] = s21;
          bt[i + 2][j + 1] = { di: 2, dj: 1 };
        }
      }
      if (i + 2 < m && j < n && enF3[i] && !trF[j].divider) {
        const mergedEn3 = enF3[i];
        const en3Quotes = enF[i].quotes + enF[i + 1].quotes + enF[i + 2].quotes;
        const en3Whispers = enF[i].whispers + enF[i + 1].whispers + enF[i + 2].whispers;
        if (
          trF[j].quotes >= en3Quotes &&
          trF[j].whispers >= en3Whispers &&
          trF[j].wordCount >= Math.max(4, Math.floor(mergedEn3.wordCount * 0.45))
        ) {
          const rawS31 = pairSimilarityScore(mergedEn3, trF[j]);
          if (rawS31 >= 3.2) {
            const s31 = cur + rawS31 - 0.85;
            if (s31 > dp[i + 3][j + 1]) {
              dp[i + 3][j + 1] = s31;
              bt[i + 3][j + 1] = { di: 3, dj: 1 };
            }
          }
        }
      }
      if (i < m && j + 1 < n) {
        const s12 = cur + pairSimilarityScore(enF[i], trF2[j]) - 0.25;
        if (s12 > dp[i + 1][j + 2]) {
          dp[i + 1][j + 2] = s12;
          bt[i + 1][j + 2] = { di: 1, dj: 2 };
        }
      }
      if (i < m && j + 2 < n && !enF[i].divider && trF3[j]) {
        const mergedTr3 = trF3[j];
        if (mergedTr3.wordCount >= Math.max(3, Math.floor(enF[i].wordCount * 0.35))) {
          const rawS13 = pairSimilarityScore(enF[i], mergedTr3);
          if (rawS13 >= 2.5) {
            const s13 = cur + rawS13 - 0.55;
            if (s13 > dp[i + 1][j + 3]) {
              dp[i + 1][j + 3] = s13;
              bt[i + 1][j + 3] = { di: 1, dj: 3 };
            }
          }
        }
      }
      if (i + 1 < m && j + 1 < n) {
        const shiftedScore = scoreShiftedTwoByTwo(i, j);
        if (shiftedScore !== null) {
          const s22 = cur + shiftedScore;
          if (s22 > dp[i + 2][j + 2]) {
            dp[i + 2][j + 2] = s22;
            bt[i + 2][j + 2] = { di: 2, dj: 2 };
          }
        }
      }
      if (i < m) {
        const extraPenalty = enF[i].quotes > 0 || enF[i].whispers > 0 || enF[i].ellipsisStart ? -0.4 : 0;
        const s10 = cur + SKIP_EN_PENALTY + extraPenalty;
        if (s10 > dp[i + 1][j]) {
          dp[i + 1][j] = s10;
          bt[i + 1][j] = { di: 1, dj: 0 };
        }
      }
      if (j < n) {
        const s01 = cur + SKIP_TR_PENALTY;
        if (s01 > dp[i][j + 1]) {
          dp[i][j + 1] = s01;
          bt[i][j + 1] = { di: 0, dj: 1 };
        }
      }
    }
  }

  const steps = [];
  let ci = m;
  let cj = n;
  while (ci > 0 || cj > 0) {
    const step = bt[ci][cj];
    if (!step) break;
    steps.push({ i: ci - step.di, j: cj - step.dj, di: step.di, dj: step.dj });
    ci -= step.di;
    cj -= step.dj;
  }
  steps.reverse();

  const pairs = [];
  const rawOmitted = [];
  for (const st of steps) {
    if (st.di > 0 && st.dj === 0) {
      rawOmitted.push({
        enIndex: st.i,
        enText: enParas[st.i],
        insertAtTrIndex: st.j,
      });
    } else if (st.di > 0 && st.dj > 0) {
      pairs.push({
        enIndices: Array.from({ length: st.di }, (_, k) => st.i + k),
        trIndices: Array.from({ length: st.dj }, (_, k) => st.j + k),
      });
    }
  }

  const curStoryHead = cleanStoryTr[0] || '';
  const coveredByPrev = [];
  const coveredByNext = [];
  const omitted = rawOmitted.filter((om) => {
    if (
      om.enIndex === 0 &&
      om.insertAtTrIndex === 0 &&
      isCoveredByPrevStoryTail(om.enText, prevStoryTail, prevEnTail, curStoryHead, enParas[1] || '')
    ) {
      coveredByPrev.push(om);
      return false;
    }
    if (
      om.enIndex === m - 1 &&
      om.insertAtTrIndex === n &&
      isCoveredByNextStoryHead(om.enText, nextStoryHead, nextEnHead)
    ) {
      coveredByNext.push(om);
      return false;
    }
    return true;
  });

  return { pairs, omitted, coveredByPrev, coveredByNext };
}

function isTruncatedEndingParagraph(enLast, trLast, neighborCtx = {}) {
  const trS = String(trLast || '').trim();
  const enS = String(enLast || '').trim();
  if (!trS || !enS) return false;
  if (isSceneDividerText(trS) || /^\s*ÇN\s*:/u.test(trS)) return false;

  // Sağlam ", o kadar." / "O kadar." cümle sonunu yanlış pozitiften muaf tut
  if (/(?:,\s*|^)o\s+kadar\.$/iu.test(trS)) return false;

  const nextStory = extractStoryParagraphsOnly(neighborCtx.nextTrParas);
  const nextStoryHead = nextStory.length ? nextStory[0] : String(neighborCtx.nextStoryHead || '').trim();
  const nextEnHead = String(neighborCtx.nextEnHead || '').trim();

  // Sonraki sayfaya sarkan ve orada devam ettirilen cümleleri (ör. virgül veya üç noktayla bağlananlar) kesik sayma
  if (
    nextStoryHead &&
    (/[,—–…]$/u.test(trS) || !/[.!?…”"’)~}\*⋆◇:]$/u.test(trS)) &&
    (isEnSentenceSplitAcrossBoundary(enS, nextEnHead) || /^(?:\.{2,}|…|[\p{Ll}])/u.test(nextStoryHead))
  ) {
    if (!/\s+(?:elini|yüzünü|başını|gözlerini|sesini|kolunu|hiç)\.$/u.test(trS)) {
      return false;
    }
  }

  const tailClause = trS.split(/[,;—–]\s*/).pop() || trS;
  // Yarım kalmış nesne/edat ile noktalanmış cümle sonu (ör. "..., Masachika elini.")
  if (
    /\s+(?:bir|ve|ama|fakat|ancak|çünkü|için|gibi|kadar|olarak|diye|ile|elini|yüzünü|başını|gözlerini|sesini|kolunu)\.$/u.test(
      tailClause
    ) &&
    tailClause.split(/\s+/).length <= 5
  ) {
    return true;
  }
  // Tırnak içi yarım bağlaçla kapanmış kesik replik sonu (ör. "...o yüzden”")
  if (/\s+(?:o\s+yüzden|bu\s+yüzden|çünkü|ama|fakat|yani|ve)[”"]$/iu.test(trS) && !/[.!?…—][”"]$/u.test(enS)) {
    return true;
  }
  // Kaynak cümle sonu noktalaması taşırken TR paragrafının noktalamasız bitmesi; (...) monolog kapanışı ")" geçerli terminaldir
  if (/[.!?…”"’)}\*]$/u.test(enS) && !/[.!?…”"’)—~}\*⋆◇:]$/u.test(trS)) {
    return true;
  }
  return false;
}

function detectPageAlignmentIssues(enRawText, trParas, neighborCtx = {}) {
  const cleanEnParas = extractCleanSourceParagraphs(enRawText);
  const list = Array.isArray(trParas) ? trParas : [];
  const storyTr = extractStoryParagraphsOnly(list);
  if (!cleanEnParas.length) {
    return {
      cleanEnParas,
      omitted: [],
      coveredByPrev: [],
      coveredByNext: [],
      truncatedEnding: false,
      fidelity: null,
    };
  }

  const prevEnParas = Array.isArray(neighborCtx.prevEnParas)
    ? neighborCtx.prevEnParas
    : neighborCtx.prevEnRawText
      ? extractCleanSourceParagraphs(neighborCtx.prevEnRawText)
      : [];
  const nextEnParas = Array.isArray(neighborCtx.nextEnParas)
    ? neighborCtx.nextEnParas
    : neighborCtx.nextEnRawText
      ? extractCleanSourceParagraphs(neighborCtx.nextEnRawText)
      : [];
  const enrichedNeighborCtx = {
    ...neighborCtx,
    prevEnParas,
    nextEnParas,
    nextEnHead: nextEnParas[0] || neighborCtx.nextEnHead || '',
  };

  const cleanedEnJoined = cleanEnParas.join('\n\n');
  const fidelity = scorePage(cleanedEnJoined, trText(list));
  const enEllipsisCount = cleanEnParas.filter((p) => /^(?:\.{2,}|…)(?!\s*[”"])/.test(p)).length;
  const trEllipsisCount = storyTr.filter((p) => /^(?:\.{2,}|…)(?!\s*[”"])/.test(p)).length;
  const alignment = alignParagraphsOnPage(cleanEnParas, storyTr, enrichedNeighborCtx);

  const absorbedQuotePairs = alignment.coveredByPrev.reduce(
    (acc, om) => acc + Math.ceil(paragraphAnchorFeatures(om.enText).quotes / 2),
    0
  );
  const hasQuoteDeficit = Math.max(0, fidelity.enDlg - absorbedQuotePairs) > fidelity.trDlg;
  const hasRatioDeficit = fidelity.ratio !== null && fidelity.ratio < 0.58;
  const hasWhisperDeficit = (fidelity.enRu || 0) > (fidelity.trRu || 0);
  const hasEllipsisDrop = enEllipsisCount > trEllipsisCount;
  const truncatedEnding =
    cleanEnParas.length > 0 &&
    storyTr.length > 0 &&
    isTruncatedEndingParagraph(
      cleanEnParas[cleanEnParas.length - 1],
      storyTr[storyTr.length - 1],
      enrichedNeighborCtx
    );

  // Yalnızca gerçek yapısal açık (eksik tırnak, eksik üç nokta paragrafı, düşük kelime oranı veya net çok kelimeli paragraf düşüşü) varsa raporla
  const confirmedOmitted = alignment.omitted.filter((om) => {
    const f = paragraphAnchorFeatures(om.enText);
    if (hasQuoteDeficit && (f.quotes > 0 || f.singleQuotes > 0)) return true;
    if (hasEllipsisDrop && f.ellipsisStart) return true;
    if (hasRatioDeficit && f.wordCount >= 4) return true;
    if (f.whispers > 0 && hasWhisperDeficit) return true;
    if (f.quotes > 0 && f.wordCount >= 5 && cleanEnParas.length >= storyTr.length + 1) return true;
    if (f.wordCount >= 12 && fidelity.ratio < 0.72 && cleanEnParas.length >= storyTr.length + 1) return true;
    return false;
  });

  return {
    cleanEnParas,
    omitted: confirmedOmitted,
    coveredByPrev: alignment.coveredByPrev,
    coveredByNext: alignment.coveredByNext,
    truncatedEnding,
    hasQuoteDeficit,
    hasRatioDeficit,
    hasEllipsisDrop,
    fidelity,
  };
}

/**
 * (Varsa) bilingual.json dosyasını güncellenen finalData sayfalarıyla eşzamanlı tutar.
 */
function syncVolumePersistence(volCfg, finalData, touchedPageKeys = null) {
  if (!volCfg || !finalData) return { syncedQualityPages: 0, syncedBilingualPages: 0 };
  const touchedSet = touchedPageKeys ? new Set([...touchedPageKeys].map(String)) : null;
  let syncedBilingualPages = 0;

  if (volCfg.bilingualFile && fs.existsSync(volCfg.bilingualFile)) {
    const bilingualRaw = fs.readFileSync(volCfg.bilingualFile, 'utf8');
    const isPrettyBilingual = /\n\s+"/u.test(bilingualRaw);
    const trailingNewline = bilingualRaw.endsWith('\n') ? '\n' : '';
    const bilingualData = JSON.parse(bilingualRaw);
    let biDirty = false;
    for (const bKey of Object.keys(bilingualData)) {
      if (!Object.prototype.hasOwnProperty.call(finalData, bKey)) {
        delete bilingualData[bKey];
        biDirty = true;
        syncedBilingualPages++;
      }
    }
    for (const [pg, paras] of Object.entries(finalData)) {
      if (!Array.isArray(paras)) continue;
      const existingBi = bilingualData[pg];
      const hasExistingBi =
        Object.prototype.hasOwnProperty.call(bilingualData, pg) && Array.isArray(existingBi);
      const shouldUpdate = touchedSet
        ? !hasExistingBi || touchedSet.has(pg)
        : !hasExistingBi || existingBi.length !== paras.length;
      if (!shouldUpdate) continue;
      let nextBi;
      if (hasExistingBi && existingBi.length === paras.length) {
        nextBi = paras.map((tr, idx) => {
          const prev = existingBi[idx];
          if (prev && typeof prev === 'object' && typeof prev.g === 'string') {
            return prev.d === tr ? prev : { g: prev.g, d: tr };
          }
          return { g: tr, d: tr };
        });
      } else if (hasExistingBi) {
        const used = new Set();
        const tokenize = (s) =>
          new Set(
            String(s || '')
              .toLocaleLowerCase('tr')
              .replace(/[^\p{L}\p{N}]+/gu, ' ')
              .trim()
              .split(/\s+/)
              .filter((w) => w.length >= 2)
          );
        const biTokens = existingBi.map((prev) =>
          prev && typeof prev === 'object' && typeof prev.d === 'string' ? tokenize(prev.d) : new Set()
        );
        const mapped = new Array(paras.length).fill(null);

        // 1) Exact match on prev.d === tr
        paras.forEach((tr, pIdx) => {
          const matchIdx = existingBi.findIndex(
            (prev, idx) => !used.has(idx) && prev && typeof prev === 'object' && prev.d === tr
          );
          if (matchIdx !== -1) {
            used.add(matchIdx);
            mapped[pIdx] = existingBi[matchIdx];
          }
        });

        // 2) Substring or token-overlap fallback to preserve original g on touched/split paragraphs
        paras.forEach((tr, pIdx) => {
          if (mapped[pIdx]) return;
          const trToks = tokenize(tr);
          let bestIdx = -1;
          let bestScore = 0;
          existingBi.forEach((prev, idx) => {
            if (used.has(idx) || !prev || typeof prev !== 'object' || typeof prev.g !== 'string') return;
            const prevD = typeof prev.d === 'string' ? prev.d : '';
            if (prevD && tr.length >= 6 && (prevD.includes(tr) || tr.includes(prevD))) {
              const sc = 2 + Math.min(tr.length, prevD.length) / Math.max(tr.length, prevD.length, 1);
              if (sc > bestScore) {
                bestScore = sc;
                bestIdx = idx;
              }
              return;
            }
            if (trToks.size === 0 || biTokens[idx].size === 0) return;
            let inter = 0;
            for (const tok of trToks) {
              if (biTokens[idx].has(tok)) inter++;
            }
            const overlap = inter / Math.max(1, Math.min(trToks.size, biTokens[idx].size));
            if (overlap >= 0.35 && overlap > bestScore) {
              bestScore = overlap;
              bestIdx = idx;
            }
          });
          if (bestIdx !== -1) {
            used.add(bestIdx);
            mapped[pIdx] = { g: existingBi[bestIdx].g, d: tr };
          } else {
            mapped[pIdx] = { g: tr, d: tr };
          }
        });

        nextBi = mapped;
      } else {
        nextBi = paras.map((tr) => ({ g: tr, d: tr }));
      }
      if (JSON.stringify(existingBi) !== JSON.stringify(nextBi)) {
        bilingualData[pg] = nextBi;
        biDirty = true;
        syncedBilingualPages++;
      }
    }
    if (biDirty) {
      const serializedBi = isPrettyBilingual
        ? JSON.stringify(bilingualData, null, 2) + '\n'
        : JSON.stringify(bilingualData) + trailingNewline;
      fs.writeFileSync(volCfg.bilingualFile, serializedBi);
    }
  }

  return { syncedQualityPages: 0, syncedBilingualPages };
}

/**
 * Yalnızca eksik veya kesik kaynak segmentlerini translateChunk ile çevirip hizalı konuma yerleştirir;
 * komşu sayfaları kontrol ederek sayfa geçişlerinde mükerrer cümle eklenmesini önler;
 * sağlam edebî paragrafları, bağımsız ÇN: notlarını ve bilingual.json dosyalarını korur/eşler.
 */
async function backfillVolume(volKey, opts = {}) {
  const volCfg = resolveVolume(volKey);
  if (!volCfg) throw new Error(`Bilinmeyen cilt: ${volKey}`);
  if (!fs.existsSync(volCfg.sourceFile) || !fs.existsSync(volCfg.finalFile)) {
    throw new Error(`Eksik kaynak veya çeviri dosyası: Cilt ${volCfg.key}`);
  }

  const glossary = loadGlossary();
  const sourcePages = JSON.parse(fs.readFileSync(volCfg.sourceFile, 'utf8'));
  const finalData = JSON.parse(fs.readFileSync(volCfg.finalFile, 'utf8'));
  const srcByPage = new Map(sourcePages.map((sp, idx) => [String(sp.page || idx + 1), sp]));

  const { KNOWN_PAGE_SPLIT_QUOTES } = require('./qc/cli');
  const knownSplit = (KNOWN_PAGE_SPLIT_QUOTES && KNOWN_PAGE_SPLIT_QUOTES[volCfg.key]) || new Set();

  const report = {
    vol: volCfg.key,
    repairedPages: [],
    insertedParagraphs: 0,
    retranslatedTruncated: 0,
    skippedManualOverrides: 0,
  };
  const touchedPages = new Set();

  for (const srcPage of sourcePages) {
    const pageNum = Number(srcPage.page);
    const pageKey = String(srcPage.page);
    if (srcPage.pending || !srcPage.text || !String(srcPage.text).trim()) continue;

    const prevPageKey = String(pageNum - 1);
    const nextPageKey = String(pageNum + 1);
    const prevSrcPage = srcByPage.get(prevPageKey);
    const nextSrcPage = srcByPage.get(nextPageKey);

    const hasKnownSplitIndex = [...knownSplit].some((k) => k.startsWith(`${pageKey}.`));
    const currentParas = Array.isArray(finalData[pageKey]) ? [...finalData[pageKey]] : [];
    const neighborCtx = {
      prevTrParas: finalData[prevPageKey] || [],
      nextTrParas: finalData[nextPageKey] || [],
      prevEnRawText: prevSrcPage && !prevSrcPage.pending ? prevSrcPage.text || '' : '',
      nextEnRawText: nextSrcPage && !nextSrcPage.pending ? nextSrcPage.text || '' : '',
    };
    const diag = detectPageAlignmentIssues(srcPage.text, currentParas, neighborCtx);

    if (!diag.omitted.length && !diag.truncatedEnding) continue;

    if (hasKnownSplitIndex && diag.omitted.length > 0 && !opts.allowSplitIndexShift) {
      continue;
    }

    if (opts.dryRun) {
      report.repairedPages.push({
        page: pageNum,
        omitted: diag.omitted.length,
        truncatedEnding: diag.truncatedEnding,
      });
      continue;
    }

    const cnNotes = currentParas.filter((t) => /^\s*ÇN\s*:/u.test(String(t || '')));
    const storyParas = extractStoryParagraphsOnly(currentParas);

    // 1) Kesik sayfa sonu paragrafı varsa komşu sayfa başıyla birlikte uzlaştırarak çevir
    if (diag.truncatedEnding && storyParas.length > 0 && diag.cleanEnParas.length > 0) {
      const lastEn = diag.cleanEnParas[diag.cleanEnParas.length - 1];
      const nextCleanEn = nextSrcPage && nextSrcPage.text ? extractCleanSourceParagraphs(nextSrcPage.text) : [];
      const nextEnHead = nextCleanEn[0] || '';
      const nextParasAll = Array.isArray(finalData[nextPageKey]) ? [...finalData[nextPageKey]] : [];
      const nextStory = extractStoryParagraphsOnly(nextParasAll);
      const nextCn = nextParasAll.filter((t) => /^\s*ÇN\s*:/u.test(String(t || '')));
      const nextHasSplitQuote = [...knownSplit].some((k) => k.startsWith(`${nextPageKey}.`));
      const spansIntoNext =
        nextEnHead &&
        nextStory.length > 0 &&
        isEnSentenceSplitAcrossBoundary(lastEn, nextEnHead) &&
        !nextHasSplitQuote;

      const prevCtx = storyParas.slice(Math.max(0, storyParas.length - 3), storyParas.length - 1);
      if (spansIntoNext && nextStory[0].split(/\s+/).length <= 6) {
        // İki sayfaya bölünmüş tek cümleyi birleştirip cümle bütünlüğüyle çevir ve iki sayfaya paylaştır
        const [reconciledFull] = await translateChunk(
          [`${lastEn} ${nextEnHead}`],
          prevCtx,
          glossary,
          `${volCfg.slug}_backfill`,
          opts
        );
        if (reconciledFull) {
          const words = reconciledFull.split(/\s+/).filter(Boolean);
          const splitAt = Math.max(2, Math.min(words.length - 2, Math.ceil(words.length * 0.6)));
          if (words.length >= 6) {
            storyParas[storyParas.length - 1] = `${words.slice(0, splitAt).join(' ')}…`;
            nextStory[0] = `…${words.slice(splitAt).join(' ')}`;
            finalData[nextPageKey] = [...nextStory, ...nextCn];
            touchedPages.add(nextPageKey);
          } else {
            storyParas[storyParas.length - 1] = reconciledFull;
          }
          report.retranslatedTruncated++;
        }
      } else {
        const [retranslatedLast] = await translateChunk(
          [lastEn],
          prevCtx,
          glossary,
          `${volCfg.slug}_backfill`,
          opts
        );
        if (retranslatedLast) {
          storyParas[storyParas.length - 1] = retranslatedLast;
          report.retranslatedTruncated++;
        }
      }
    }

    // 2) Atlanmış paragrafları yalnızca kendi konumlarına ekle (mevcut sağlam paragraflara dokunma)
    if (diag.omitted.length > 0) {
      const textsToTranslate = diag.omitted.map((o) => o.enText);
      const prevCtx = storyParas.slice(0, 3);
      const translatedMissing = await translateChunk(
        textsToTranslate,
        prevCtx,
        glossary,
        `${volCfg.slug}_backfill`,
        opts
      );

      // Sondan başa doğru ekle ki hedef dizinler kaymasın
      const insertions = diag.omitted
        .map((o, idx) => ({ insertAt: o.insertAtTrIndex, trText: translatedMissing[idx] }))
        .filter((x) => Boolean(x.trText))
        .sort((a, b) => b.insertAt - a.insertAt);

      for (const ins of insertions) {
        const pos = Math.max(0, Math.min(storyParas.length, ins.insertAt));
        storyParas.splice(pos, 0, ins.trText);
        report.insertedParagraphs++;
      }
    }

    const updatedPageParas = [...storyParas, ...cnNotes];
    finalData[pageKey] = updatedPageParas;
    touchedPages.add(pageKey);
    report.repairedPages.push({
      page: pageNum,
      omitted: diag.omitted.length,
      truncatedEnding: diag.truncatedEnding,
    });
  }

  if (!opts.dryRun && touchedPages.size > 0) {
    fs.writeFileSync(volCfg.finalFile, JSON.stringify(finalData, null, 2) + '\n');
    syncVolumePersistence(volCfg, finalData, touchedPages);
  }

  return report;
}

function alignSourceForPage(srcPageObj, trParas) {
  const raw = srcPageObj && srcPageObj.text ? String(srcPageObj.text) : '';
  if (!raw.trim()) return trParas.map(() => '');
  const extracted = extractSourceParagraphs(raw);
  const storyCount = trParas.filter((t) => !/^\s*ÇN\s*:/u.test(String(t || ''))).length;
  if (extracted.length === trParas.length) return extracted;
  if (extracted.length === storyCount) {
    let sIdx = 0;
    return trParas.map((t) => (/^\s*ÇN\s*:/u.test(String(t || '')) ? '' : extracted[sIdx++] || ''));
  }
  const compactPage = normalizeWhisperBraces(raw);
  return trParas.map((t) => (/^\s*ÇN\s*:/u.test(String(t || '')) ? '' : compactPage));
}

async function polishExistingVolume(volCfg, opts = {}) {
  const glossary = loadGlossary();
  const data = JSON.parse(fs.readFileSync(volCfg.finalFile, 'utf8'));
  const srcPages = fs.existsSync(volCfg.sourceFile)
    ? JSON.parse(fs.readFileSync(volCfg.sourceFile, 'utf8'))
    : [];
  const srcByPage = new Map(
    (Array.isArray(srcPages) ? srcPages : []).map((p, idx) => [String(p.page || idx + 1), p])
  );
  const { KNOWN_PAGE_SPLIT_QUOTES } = require('./qc/cli');
  const knownSplit = (KNOWN_PAGE_SPLIT_QUOTES && KNOWN_PAGE_SPLIT_QUOTES[volCfg.key]) || new Set();

  let changed = 0;
  const pageKeys = Object.keys(data).sort((a, b) => Number(a) - Number(b));

  // LLM sağlayıcısı varsa kaynak metin + komşu paragraf bağlamıyla iki dilli edebî revizyon uygula
  const touchedPages = new Set();
  if (hasLlmProvider(opts)) {
    const flatItems = [];
    for (const pg of pageKeys) {
      const arr = data[pg];
      if (!Array.isArray(arr)) continue;
      const enAligned = alignSourceForPage(srcByPage.get(pg), arr);
      arr.forEach((t, i) => {
        flatItems.push({
          pg,
          i,
          key: `${pg}.${i}`,
          en: enAligned[i] || '',
          tr: t,
          preserveOddQuotes: knownSplit.has(`${pg}.${i}`),
        });
      });
    }

    const targets = flatItems
      .map((item, flatIdx) => ({ item, flatIdx, q: score(item.pg, item.i, item.tr) }))
      .filter(({ item, q }) => shouldPolishParagraph(item.en, item.tr, q, opts));

    const EDIT_BATCH = 8;
    for (let b = 0; b < targets.length; b += EDIT_BATCH) {
      const slice = targets.slice(b, b + EDIT_BATCH);
      const firstFlat = slice[0].flatIdx;
      const lastFlat = slice[slice.length - 1].flatIdx;
      const previous = flatItems
        .slice(Math.max(0, firstFlat - 2), firstFlat)
        .map((x) => x.tr);
      const next = flatItems
        .slice(lastFlat + 1, Math.min(flatItems.length, lastFlat + 3))
        .map((x) => x.tr);

      const edited = await editChunkViaLlm(
        slice.map((s) => s.item.en),
        slice.map((s) => s.item.tr),
        { previous, next },
        glossary,
        {
          ...opts,
          preserveOddQuotesFlags: slice.map((s) => s.item.preserveOddQuotes),
        }
      );

      if (edited && edited.length === slice.length) {
        slice.forEach((s, k) => {
          if (edited[k] && edited[k] !== data[s.item.pg][s.item.i]) {
            data[s.item.pg][s.item.i] = edited[k];
            s.item.tr = edited[k];
            touchedPages.add(String(s.item.pg));
            changed++;
          }
        });
      }
    }
  }

  for (const pg of pageKeys) {
    const arr = data[pg];
    if (!Array.isArray(arr)) continue;
    let pageChanged = false;
    const nextArr = arr
      .map((t, i) => {
        if (/^\s*ÇN\s*:/u.test(String(t || ''))) return String(t).trim();
        const preserveOddQuotes = knownSplit.has(`${pg}.${i}`);
        const next = refineLiteraryTurkish(t, glossary, { preserveOddQuotes });
        if (next !== t) {
          changed++;
          pageChanged = true;
        }
        return next;
      })
      .filter(Boolean);
    if (nextArr.length !== arr.length) pageChanged = true;
    if (pageChanged) touchedPages.add(String(pg));
    data[pg] = nextArr;
  }

  fs.writeFileSync(volCfg.finalFile, JSON.stringify(data, null, 2) + '\n');
  syncVolumePersistence(volCfg, data, touchedPages);
  console.log(`✓ Cilt ${volCfg.key} edebî cila tamamlandı: ${changed} paragraf iyileştirildi (${volCfg.finalRel}).`);
  return data;
}

function shouldPolishParagraph(en, tr, q, opts = {}) {
  const trStr = String(tr || '');
  if (!trStr || /^\s*ÇN\s*:/u.test(trStr)) return false;
  if (opts && opts.force) return true;
  const qualScore = q && typeof q.score === 'number' ? q.score : score('0', 0, trStr).score;
  if (qualScore >= 2) return true;
  if (detectParagraphArgoIssues(en, trStr).length > 0) return true;
  const { detectPairMeaningIssues } = require('./qc/audit_meaning');
  if (detectPairMeaningIssues(en, trStr).length > 0) return true;
  if (findEnSlangMatches(trStr).length > 0) return true;
  return false;
}

function resolveChapterStartPages(volCfg, sourcePages = []) {
  const startSet = new Set();

  if (volCfg && volCfg.titlesFile && fs.existsSync(volCfg.titlesFile)) {
    try {
      const meta = JSON.parse(fs.readFileSync(volCfg.titlesFile, 'utf8'));
      if (meta && Array.isArray(meta.chapters)) {
        for (const ch of meta.chapters) {
          const sp = Number(ch && ch.startPage);
          if (Number.isFinite(sp) && sp >= 1) startSet.add(sp);
        }
      }
    } catch {}
  }

  if (startSet.size === 0 && volCfg && volCfg.key) {
    try {
      const chs = chaptersOf(volCfg.key);
      for (const ch of chs) {
        const sp = Number(ch && (ch.from || ch.page));
        if (Number.isFinite(sp) && sp >= 1) startSet.add(sp);
      }
    } catch {}
  }

  if (startSet.size === 0 && Array.isArray(sourcePages)) {
    const headingRe =
      /^(?:Prologue|Epilogue|Afterword|Interlude|Chapter\s+\d+|Side\s+Story|Short\s+Story|Önsöz|Sonsöz|Yazarın\s+Notu|Ara\s+Bölüm|Bölüm\s+\d+)(?!\p{L})/imu;
    for (const p of sourcePages) {
      const pNum = Number(p && p.page);
      const firstLines = String((p && p.text) || '')
        .trim()
        .split(/\n+/)
        .slice(0, 2)
        .join('\n');
      if (Number.isFinite(pNum) && pNum >= 1 && headingRe.test(firstLines)) {
        startSet.add(pNum);
      }
    }
  }

  return [...startSet].sort((a, b) => a - b);
}

function partitionEntriesByChapter(volCfg, pageEntries, sourcePages = [], chunkSize = 16) {
  if (!Array.isArray(pageEntries) || pageEntries.length === 0) return [];
  const startPages = resolveChapterStartPages(volCfg, sourcePages);

  const chapterForPage = (pageNum) => {
    if (!startPages.length) return 0;
    let bucket = 0;
    for (let i = 0; i < startPages.length; i++) {
      if (pageNum >= startPages[i]) bucket = i + 1;
      else break;
    }
    return bucket;
  };

  const groups = [];
  let currentBucket = null;
  let currentItems = [];

  for (const entry of pageEntries) {
    const bId = chapterForPage(Number(entry.pageKey));
    if (currentBucket === null || bId !== currentBucket) {
      if (currentItems.length > 0) {
        groups.push({ chapterBucket: currentBucket, entries: currentItems });
      }
      currentBucket = bId;
      currentItems = [entry];
    } else {
      currentItems.push(entry);
    }
  }
  if (currentItems.length > 0) {
    groups.push({ chapterBucket: currentBucket, entries: currentItems });
  }

  return groups.map((g) => {
    const chunks = [];
    for (let i = 0; i < g.entries.length; i += chunkSize) {
      chunks.push(g.entries.slice(i, i + chunkSize));
    }
    return { chapterBucket: g.chapterBucket, chunks };
  });
}

async function translateVolume(volKey, opts = {}) {
  const volCfg = typeof volKey === 'object' && volKey !== null ? volKey : resolveVolume(volKey);
  if (!volCfg) throw new Error(`Bilinmeyen cilt: ${volKey}`);

  if (opts.backfill) {
    return backfillVolume(volCfg.key || volKey, opts);
  }

  if (opts.polishOnly) {
    return polishExistingVolume(volCfg, opts);
  }

  if (!fs.existsSync(volCfg.sourceFile)) {
    throw new Error(`Kaynak dosya bulunamadı: ${volCfg.sourceFile} (önce ingest çalıştırın)`);
  }

  const glossary = opts.glossary && typeof opts.glossary === 'object' ? opts.glossary : loadGlossary();
  const sourcePages = JSON.parse(fs.readFileSync(volCfg.sourceFile, 'utf8'));
  const finalOut = {};
  const sourceParasByPage = {};
  const pageEntries = [];

  for (const p of sourcePages) {
    const key = String(p.page);
    if (p.pending || !p.text || !String(p.text).trim()) {
      finalOut[key] = [];
      sourceParasByPage[key] = [];
      continue;
    }
    const paras = extractSourceParagraphs(p.text);
    sourceParasByPage[key] = paras;
    finalOut[key] = new Array(paras.length).fill('');
    paras.forEach((txt, idx) => {
      pageEntries.push({ pageKey: key, paraIdx: idx, text: txt });
    });
  }

  const CHUNK_SIZE = opts.chunkSize || 16;
  const chapterQueues = partitionEntriesByChapter(volCfg, pageEntries, sourcePages, CHUNK_SIZE);
  const totalChunks = chapterQueues.reduce((sum, q) => sum + q.chunks.length, 0);

  const hasLlmKey = hasLlmProvider(opts);
  const concurrency = opts.concurrency || (hasLlmKey ? 3 : 8);

  console.log(
    `\n=== Cilt ${volCfg.key} Çevirisi Başlatıldı ===\n` +
      `  Sayfa: ${sourcePages.length} | Paragraf: ${pageEntries.length} | Bölüm: ${chapterQueues.length} | Parça: ${totalChunks} | Motor: ${
        hasLlmKey
          ? 'LLM Edebî Çeviri + Editör'
          : getDeeplKey()
            ? 'DeepL + Deterministik İmla'
            : 'Parçalı Çeviri + Deterministik İmla'
      }`
  );

  let completedChunks = 0;
  let chapterCursor = 0;

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, chapterQueues.length)) }, async () => {
    while (true) {
      const qIdx = chapterCursor++;
      if (qIdx >= chapterQueues.length) break;
      const chapterQueue = chapterQueues[qIdx];
      let rollingContext = [];

      for (const chunk of chapterQueue.chunks) {
        const texts = chunk.map((x) => x.text);
        const ctxSnap = rollingContext.slice(-3);
        const translated = await translateChunk(texts, ctxSnap, glossary, volCfg.slug || '4', opts);
        rollingContext = translated.slice(-3);

        chunk.forEach((item, k) => {
          finalOut[item.pageKey][item.paraIdx] = translated[k];
        });

        completedChunks++;
        if (completedChunks % 15 === 0 || completedChunks === totalChunks) {
          process.stdout.write(`  ilerleme: ${completedChunks}/${totalChunks} parça tamamlandı\r`);
        }
      }
    }
  });

  await Promise.all(workers);
  if (totalChunks > 0) process.stdout.write('\n');

  // Boş kalan yuvaları sessizce silmek yerine yeniden dene; hâlâ boşsa açık hata fırlat
  for (const k of Object.keys(finalOut)) {
    const srcSlots = sourceParasByPage[k] || [];
    if (srcSlots.length === 0) {
      finalOut[k] = [];
      continue;
    }
    finalOut[k] = await resolveEmptyTranslationSlots(k, finalOut[k], srcSlots, async (retryTexts) =>
      translateChunk(retryTexts, [], glossary, volCfg.slug || '4', opts)
    );
  }

  ensureDir(path.dirname(volCfg.finalFile));
  fs.writeFileSync(volCfg.finalFile, JSON.stringify(finalOut, null, 2) + '\n');
  syncVolumePersistence(volCfg, finalOut, Object.keys(finalOut));

  // Bölüm başlıklarını Türkçeye çevir
  await translateChaptersJson(volCfg, glossary, opts);

  const totalParas = Object.values(finalOut).reduce((a, b) => a + b.length, 0);
  console.log(`✓ Cilt ${volCfg.key} çevirisi yazıldı: ${totalParas} paragraf -> ${volCfg.finalRel}`);
  return finalOut;
}

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    if (args.includes('--help') || args.includes('-h')) {
      console.log(
        'Kullanım: node scripts/translate_llm.js --volume <v> [--concurrency N] [--force] [--polish-only] [--backfill] [--dry-run] [--llm-edit]'
      );
      process.exit(0);
    }

    const volKey = parseVolumeArg(args, '4');
    const concIdx = args.indexOf('--concurrency');
    const concurrency = concIdx > -1 && args[concIdx + 1] ? Number(args[concIdx + 1]) : undefined;
    const force = args.includes('--force');
    const polishOnly = args.includes('--polish-only') || args.includes('--edit');
    const backfill = args.includes('--backfill');
    const dryRun = args.includes('--dry-run');
    const includeOverriddenDefects = args.includes('--include-overrides');
    const syncQualityOverrides = args.includes('--sync-overrides');
    const llmEdit = args.includes('--llm-edit');

    try {
      const out = await translateVolume(volKey, {
        concurrency,
        force,
        polishOnly,
        backfill,
        dryRun,
        includeOverriddenDefects,
        syncQualityOverrides,
        llmEdit,
      });
      if (backfill) {
        console.log(
          `✓ Cilt ${volKey} hizalama/tamamlama özeti: ${out.repairedPages.length} sayfa, +${out.insertedParagraphs} paragraf, ${out.retranslatedTruncated} kesik son onarıldı (korunan el düzeltmesi: ${out.skippedManualOverrides}).`
        );
      }
    } catch (err) {
      console.error(`✗ Cilt ${volKey} çeviri hatası:`, err.message);
      process.exit(1);
    }
  })();
}

async function resolveEmptyTranslationSlots(pageKey, translatedSlots, sourceSlots = [], retryTranslateFn = null) {
  const normalized = (Array.isArray(translatedSlots) ? translatedSlots : []).map((x) => String(x || '').trim());
  const expectedLen = Array.isArray(sourceSlots) && sourceSlots.length > 0 ? sourceSlots.length : normalized.length;
  while (normalized.length < expectedLen) normalized.push('');

  const emptyIndices = [];
  for (let idx = 0; idx < expectedLen; idx++) {
    const srcText =
      Array.isArray(sourceSlots) && sourceSlots[idx] !== undefined ? String(sourceSlots[idx] || '').trim() : ' ';
    if (srcText && !normalized[idx]) {
      emptyIndices.push(idx);
    }
  }

  if (emptyIndices.length > 0 && typeof retryTranslateFn === 'function') {
    const retrySources = emptyIndices.map((idx) => String(sourceSlots[idx] || '').trim());
    const retried = await retryTranslateFn(retrySources, emptyIndices);
    if (Array.isArray(retried)) {
      emptyIndices.forEach((slotIdx, rIdx) => {
        const candidate = String(retried[rIdx] || '').trim();
        if (candidate) normalized[slotIdx] = candidate;
      });
    }
  }

  const stillEmpty = [];
  for (let idx = 0; idx < expectedLen; idx++) {
    const srcText =
      Array.isArray(sourceSlots) && sourceSlots[idx] !== undefined ? String(sourceSlots[idx] || '').trim() : ' ';
    if (srcText && !normalized[idx]) {
      stillEmpty.push(idx);
    }
  }

  if (stillEmpty.length > 0) {
    throw new Error(
      `Boş çeviri yuvası tespit edildi (sayfa ${pageKey}, paragraf indeksleri: ${stillEmpty.join(', ')}) — sessiz silme engellendi`
    );
  }

  return normalized.filter((_, idx) => {
    const srcText =
      Array.isArray(sourceSlots) && sourceSlots[idx] !== undefined ? String(sourceSlots[idx] || '').trim() : ' ';
    return Boolean(srcText);
  });
}

module.exports = {
  CHARACTER_VOICE_GUIDE,
  FIXED_CHAPTER_TR,
  extractSourceParagraphs,
  extractCleanSourceParagraphs,
  normalizeWhisperBraces,
  normalizeStretchedSlang,
  refineLiteraryTurkish,
  alignParagraphsOnPage,
  extractStoryParagraphsOnly,
  isCoveredByPrevStoryTail,
  isTruncatedEndingParagraph,
  detectPageAlignmentIssues,
  syncVolumePersistence,
  backfillVolume,
  extractGoogleBatchItemText,
  googleBatchTranslate,
  resolveEmptyTranslationSlots,
  resolveTranslationEngineDescriptor,
  computeChunkCacheKey,
  shouldPolishParagraph,
  partitionEntriesByChapter,
  translateChunk,
  buildLlmMessages,
  buildLlmEditMessages,
  translateChunkViaLlm,
  editChunkViaLlm,
  polishExistingVolume,
  translateChaptersJson,
  translateVolume,
};
