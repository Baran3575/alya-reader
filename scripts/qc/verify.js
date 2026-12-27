// 5 geçişin sonucunu ölçer
const fs = require('fs');
const path = require('path');
const { AD_RE, LEAKED_FOOTNOTE_RE, isOcrGarbleParagraph } = require('./en_ads');

const EXEMPT_LOANWORDS_RE =
  /(?<![\p{L}-])(?:Otaku(?:\p{L}|['’]\p{L}+)*|Dere(?:['’]\p{L}+)?|Tsundere|Kuudere|Yandere|Dandere|Senpai|Sensei|Yuri|Onii-chan|Onee-chan|Nii-sama|Onee-sama|Ojou-sama|Slit-Paisen(?:['’]\p{L}+)?|Animate|LINE|YouTube|Twitter|Instagram|TikTok|RPG|MVP|VIP|BGM|SNS|cosplay\p{L}*)(?![\p{L}-])/gui;

const EN_RESIDUE_RE =
  /(?<!\p{L})(?:the|and|with|that|this|from|have|would|could|should|about|there|their|which|because|through|between|without|before|after|while|where|another|something|anything|everything|nothing|someone|anyone|everyone|girlfriend|boyfriend|actually|probably|maybe|welcome|hello)(?!\p{L})/gui;

const EN_SLANG_RE =
  /(?<![\p{L}’'])(?:amirite|n-whoa|welp|kinda|sorta|dunno|gotcha|gonna|wanna|gotta|lemme|gimme|outta|ain[’']t|li[’']l|lil[’']|m[’']?kay|mkay|okay|okie|alrighty?|aight|roger|geez|jeez|sheesh|yikes|oops|whoops|eww+|bruh|dude|brocon|siscon|yeah|yep|yup|nope|nah|shadap|whaat|vaaat|munch|snif|sniff|hic|hisss+|hack!|u+h+(?:-oh|-huh|-uh)?|u+m+|u+g+h+|h+m+p+h*|h+u+m+p+h+|mm-?hmm+|mhm+|p+f{2,}t*|h+u+h+|boing|t+c+h+|t+s+k+|e{2,}p+|e{2,}k+|ta-?da+|p+h+e+w+|w+h+e+w+|a+h+e+m+|t+e+e+-?h+e+e*|o{2,}f+|m+e+h+|m+w+a+h+|w+h+o+a+|w+o+a+h+|o+u+c+h+|b+l+e+h+|s+n+r+k+|smack|clack|bang|buzz|g+r{2,}|y+a{2,}y+|yardım\s+edemedi\s+ama|Sağ\s*(?:\.{2,}|…)*\s*[?!])(?!\p{L})/gui;

const STRETCHED_EN_STEM_RE =
  /^(?:amirite|okay|mkay|m[’']kay|kay|ka+|like|but|geez|jeez|sheesh|hurt|maybe|go|goo|eww|ew|wave|it|is|fan|much|cute|well|vell|shadap|me|my|back|man|wow|here|high|beam|what|vat|good|agood|sis|yeah|yay|yeay|hey|heya|huh|eek|eep|no|so|why|wait|stop|stare|sta+|please|sorry|help|sweet|nice|cool|alright|right|boys?|girls?|love|c[’']mon|cmon|nuo+|err+|u-?u+m+|whoo+)$/iu;

function collapseRepeatedLetters(str, maxRepeat = 1) {
  const rep = maxRepeat === 2 ? '$1$1' : '$1';
  return String(str || '').replace(/(\p{L})\1{2,}/gui, rep);
}

function stripTokenAffixes(tok) {
  return String(tok || '')
    .replace(/^[’']+/, '')
    .replace(/[’']+$/, '')
    .replace(/(?<=\p{L}{2})[’']\p{L}*$/u, '');
}

function findEnResidueMatches(text) {
  const clean = String(text || '').replace(/https?:\s*\/\/[^\n]+/gi, ' ').replace(EXEMPT_LOANWORDS_RE, ' ');
  const hits = [];
  for (const m of clean.matchAll(EN_RESIDUE_RE)) hits.push(m[0]);
  const tokens = clean.match(/[\p{L}’']+/gu) || [];
  for (const tok of tokens) {
    const bare = stripTokenAffixes(tok);
    const c1 = collapseRepeatedLetters(bare, 1);
    if (c1 !== bare) {
      const c2 = collapseRepeatedLetters(bare, 2);
      EN_RESIDUE_RE.lastIndex = 0;
      const m1 = EN_RESIDUE_RE.test(c1);
      EN_RESIDUE_RE.lastIndex = 0;
      const m2 = EN_RESIDUE_RE.test(c2);
      if (m1 || m2) hits.push(tok);
    }
  }
  EN_RESIDUE_RE.lastIndex = 0;
  return [...new Set(hits)];
}

function findEnSlangMatches(text) {
  const clean = String(text || '').replace(/https?:\s*\/\/[^\n]+/gi, ' ').replace(EXEMPT_LOANWORDS_RE, ' ');
  const hits = [];
  for (const m of clean.matchAll(EN_SLANG_RE)) hits.push(m[0]);
  const tokens = clean.match(/[\p{L}’']+(?:!)?/gu) || [];
  for (const rawTok of tokens) {
    const tok = rawTok.replace(/!$/, '');
    const bare = stripTokenAffixes(tok);
    const c1 = collapseRepeatedLetters(bare, 1);
    if (c1 !== bare) {
      const c2 = collapseRepeatedLetters(bare, 2);
      EN_SLANG_RE.lastIndex = 0;
      const s1 = EN_SLANG_RE.test(c1);
      EN_SLANG_RE.lastIndex = 0;
      const s2 = EN_SLANG_RE.test(c2);
      if (s1 || s2 || STRETCHED_EN_STEM_RE.test(c1) || STRETCHED_EN_STEM_RE.test(c2)) {
        hits.push(tok);
      }
    }
  }
  EN_SLANG_RE.lastIndex = 0;
  return [...new Set(hits)];
}
const HYBRID_HONORIFIC_RE = /(?<!\p{L})(?:Vice-Başkan(?:-san)?|Başkan(?:\s+Yardımcısı)?-(?:san|sama|kun|chan)|Öğrenci\s+Meclisi|Başkan\s+Vekili|Yarık-paisen|Rus\s+Deresi|Rusça\s+Cilve)(?!\p{L})/gui;
const BROKEN_SUFFIX_RE = /(?<!\p{L})(?:sunucu[iıe]\p{L}*|Başkan\s+Yardımcısı’[ıa](?!\p{L}))/gu;
const TR_BACK_VOWELS = new Set(['a', 'ı', 'o', 'u', 'A', 'I', 'O', 'U']);
const TR_FRONT_VOWELS = new Set(['e', 'i', 'ö', 'ü', 'E', 'İ', 'Ö', 'Ü']);
const TR_ALL_VOWELS = new Set([...TR_BACK_VOWELS, ...TR_FRONT_VOWELS]);
const SUFFIX_HARMONY_EXEMPT_STEMS = new Set([
  'fortitude',
  'cosplay',
  'jack',
  'mary',
  'tunnel',
  'general',
  'sisters',
  'bookwalker',
  'crossdresser',
]);
const BUFFER_SILENT_E_EXEMPT_STEMS = new Set([
  'beatrice',
  'fame',
  'clarique',
  'fortitude',
  'line',
  'youtube',
  'animate',
  'google',
  'apple',
  'iphone',
  'nike',
  'chrome',
  'skype',
  'alice',
  'claire',
  'grace',
  'kate',
  'mike',
  'luke',
  'jake',
  'george',
  'charles',
  'james',
  'bruce',
  'steve',
  'dave',
  'joe',
  'lee',
  'marie',
  'sophie',
  'charlotte',
  'anne',
  'jane',
]);
const JP_HONORIFIC_STEM_RE = /-(?:chan|san|kun|sama|senpai|paisen|hime|sensei|neesan|niisan|neesama|niisama)$/iu;
const APOSTROPHE_PROPER_SUFFIX_RE = /(?<![\p{L}\-])([\p{L}]+(?:-[\p{L}]+)*)[’']([\p{L}]+)(?!\p{L})/gu;
const INVARIANT_TR_SUFFIX_RE = /^(?:ki|ken|yor)/iu;
const ALL_CAPS_ACRONYM_RE = /^[A-ZÇĞİÖŞÜ]{2,}$/u;

function findBrokenSuffixMatches(text) {
  const s = String(text || '');
  const hits = [];
  BROKEN_SUFFIX_RE.lastIndex = 0;
  for (const m of s.matchAll(BROKEN_SUFFIX_RE)) {
    hits.push(m[0]);
  }
  BROKEN_SUFFIX_RE.lastIndex = 0;

  for (const m of s.matchAll(APOSTROPHE_PROPER_SUFFIX_RE)) {
    const full = m[0];
    const stem = m[1];
    const suf = m[2];
    const isHonorific = JP_HONORIFIC_STEM_RE.test(stem);
    const isProperNoun = /^[A-ZÇĞİÖŞÜ]/u.test(stem);
    if (!isHonorific && !isProperNoun) continue;
    if (ALL_CAPS_ACRONYM_RE.test(stem)) continue;

    const stemLower = stem.toLocaleLowerCase('tr');

    // 1. Ünlüyle biten özel ad / hitap + ünlüyle başlayan ekte kaynaştırma ünsüzü (y/n) zorunluluğu
    const lastCh = stem[stem.length - 1];
    const firstSufCh = suf[0];
    if (TR_ALL_VOWELS.has(lastCh) && TR_ALL_VOWELS.has(firstSufCh)) {
      if (!BUFFER_SILENT_E_EXEMPT_STEMS.has(stemLower)) {
        hits.push(full);
        continue;
      }
    }

    // 2. Büyük ünlü uyumu (kalın / ince ünlü uyumu) denetimi
    if (INVARIANT_TR_SUFFIX_RE.test(suf)) continue;
    if (SUFFIX_HARMONY_EXEMPT_STEMS.has(stemLower)) continue;

    let lv = null;
    for (let i = stem.length - 1; i >= 0; i--) {
      if (TR_ALL_VOWELS.has(stem[i])) {
        lv = stem[i];
        break;
      }
    }
    let fv = null;
    for (let i = 0; i < suf.length; i++) {
      if (TR_ALL_VOWELS.has(suf[i])) {
        fv = suf[i];
        break;
      }
    }
    if (!lv || !fv) continue;
    if (TR_BACK_VOWELS.has(lv) !== TR_BACK_VOWELS.has(fv)) {
      hits.push(full);
    }
  }

  return hits;
}
// Yalnızca İngilizce kısaltma (TN:) ve köşeli dipnot ([1]:–[9]:) kusur sayılır; Türkçe "ÇN:" notları meşrudur.
const TN_RE = /(?:(?<!\p{L})TN\s*:|\[\s*[1-9]\s*\]\s*:)/gu;
const CN_RE = /(?<!\p{L})ÇN\s*:/gu;
const CORNER_QUOTE_RE = /[『』「」]/g;
const CYRILLIC_RE = /\p{Script=Cyrillic}+/gu;
const DOUBLE_ELLIPSIS_RE = /……/g;
const JP_TILDE_RE = /[~〜]/g;
const STANDALONE_ASTERISK_DIVIDER_RE = /^\s*(?:\*\s*){3,}\s*$/u;
const STANDALONE_CN_LINE_RE = /^\s*ÇN\s*:/u;

function hasLiteralAsteriskProse(text) {
  const s = String(text || '');
  if (!s.includes('*')) return false;
  if (STANDALONE_ASTERISK_DIVIDER_RE.test(s)) return false;
  if (STANDALONE_CN_LINE_RE.test(s)) return false;
  return true;
}

function hasUnbalancedDelim(str, open, close) {
  let depth = 0;
  let prev = '';
  for (const ch of str) {
    if (ch === open) {
      depth++;
      if (depth > 1) return true;
    } else if (ch === close) {
      if (prev === open) return true;
      depth--;
      if (depth < 0) return true;
    }
    prev = ch;
  }
  return depth !== 0;
}

function hasNestedDoubleQuotes(str) {
  const s = String(str || '');
  const quotes = s.match(/[“”]/g) || [];
  if (quotes.length < 2 || quotes.length % 2 !== 0) return false;
  let depth = 0;
  for (const ch of quotes) {
    if (ch === '“') {
      depth++;
      if (depth > 1) return true;
    } else {
      depth--;
      if (depth < 0) return true;
    }
  }
  if (quotes.length >= 4 && (/[\p{L}\p{N}]“/u.test(s) || /“\s/u.test(s))) {
    return true;
  }
  return false;
}

const SEN_PRON_RE = /(?<!\p{L})(?:sen|seni|sana|sende|senden|senin|seninle|misin|mısın|musun|müsün)(?!\p{L})/iu;
const SEN_VERB_RE = /(?<!\p{L})[\p{L}]{2,}(?:yorsun|iyorsun|ıyorsun|uyorsun|üyorsun|acaksın|eceksin|malısın|melisin|bilirsin|amazsın|emezsin|mıyorsun|miyorsun|muyorsun|müyorsun|mışsın|mişsin|muşsun|müşsün)(?!\p{L})/iu;
const SIZ_PRON_RE = /(?<!\p{L})(?:siz|sizi|size|sizde|sizden|sizin|sizinle|misiniz|mısınız|musunuz|müsünüz)(?!\p{L})/iu;
const SIZ_VERB_RE = /(?<!\p{L})[\p{L}]{2,}(?:yorsunuz|iyorsunuz|ıyorsunuz|uyorsunuz|üyorsunuz|acaksınız|eceksiniz|malısınız|melisiniz|bilirsiniz|amazsınız|emezsiniz|mıyorsunuz|miyorsunuz|muyorsunuz|müyorsunuz|mışsınız|mişsiniz|muşsunuz|müşsünüz|dınız|diniz|dunuz|dünüz|tınız|tiniz|tunuz|tünüz|mayın|meyin|mayınız|meyiniz)(?!\p{L})/iu;
const PLURAL_CTX_RE = /(?<!\p{L})(?:ikiniz|ikinizi|ikinize|ikinizin|üçünüz|dördünüz|beşiniz|hepiniz|hepinize|hepinizin|sizler|sizleri|sizlere|millet|arkadaşlar|çocuklar|hanımlar|beyler|öğrenciler|üyeler|herkes|sen\s+ve\s+[\p{L}]+)(?!\p{L})/iu;
const VOCATIVE_SAMA_RE = /(?<![\p{L}-])(?!(?:Onii|Nii|Onee|Nee|Ani|Onii-chan|Ore|Ojou|Kami)-sama(?!\p{L}))[\p{L}]+-sama(?!’)(?!\p{L})/iu;
const VALID_LEADING_APOS_RE = /^(?:\d{2}(?:’?\p{L}+|s(?![\p{L}\p{N}])|(?![\p{L}\p{N}]))|(?:cause|em|kay|til|bout|tis|twas|scuse|sup)(?![\p{L}\p{N}]))/iu;

function isWordLikeChar(ch) {
  return Boolean(ch && /[\p{L}\p{N}□]/u.test(ch));
}

function stripInnerSingleQuotes(str) {
  const s = String(str || '');
  if (!s.includes('\u2018') && !s.includes('\u2019')) return s;

  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const prev = i > 0 ? s[i - 1] : '';
    const next = i + 1 < s.length ? s[i + 1] : '';
    const isOpenLeft =
      ch === '\u2018' && next && !/\s/u.test(next) && (!prev || /[\s\u201c"(\[{,:;…—–~-]/u.test(prev));
    const isLegacyOpenRight =
      ch === '\u2019' &&
      next &&
      !/\s/u.test(next) &&
      (!prev || /[\s\u201c"(\[{]/u.test(prev)) &&
      !VALID_LEADING_APOS_RE.test(s.slice(i + 1));

    if (isOpenLeft || isLegacyOpenRight) {
      let closeIdx = -1;
      let fallbackSuffixed = -1;
      let fallbackSuffixEnd = -1;
      const maxEnd = Math.min(s.length, i + 280);

      for (let j = i + 1; j < maxEnd; j++) {
        const cj = s[j];
        if (cj === '\n' || cj === '\u201d' || cj === '"') break;
        if (cj === '\u2018') break;
        if (cj === '\u2019') {
          const p = s[j - 1] || '';
          const nx = s[j + 1] || '';
          if (!p || /\s/u.test(p)) continue;
          if (/(?<![\p{L}\p{N}])ol$/iu.test(s.slice(Math.max(0, j - 3), j)) && /\s/u.test(nx)) continue;
          if (p === 'o' && nx === '-' && /jack-o$/iu.test(s.slice(Math.max(0, j - 6), j))) continue;
          if (!isWordLikeChar(p) || !isWordLikeChar(nx)) {
            closeIdx = j;
            break;
          }
          if (isLegacyOpenRight) break;
          if (fallbackSuffixed === -1) {
            const m = s.slice(j + 1).match(/^(\p{L}{1,6})(?=[\s\u201d"'\u2019)\],.!?;:…—–~-]|$)/u);
            if (m) {
              fallbackSuffixed = j;
              fallbackSuffixEnd = j + m[1].length;
            }
          }
        }
      }

      if (closeIdx !== -1) {
        const mSuf = s.slice(closeIdx + 1).match(/^(\p{L}{1,6})(?=[\s\u201d"'\u2019)\],.!?;:…—–~-]|$)/u);
        out += ' ';
        i = mSuf ? closeIdx + mSuf[1].length : closeIdx;
        continue;
      }
      if (fallbackSuffixed !== -1) {
        out += ' ';
        i = fallbackSuffixEnd;
        continue;
      }
    }

    out += ch;
  }

  return out;
}

function hasBrokenSingleQuotes(str) {
  const s = String(str || '');
  if (!s.includes('\u2018') && !s.includes('\u2019')) return false;

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\u2018') {
      const prev = i > 0 ? s[i - 1] : '';
      const next = i + 1 < s.length ? s[i + 1] : '';
      // Boşluktan önce gelen veya kelime/ünlem sonrasına ters düşmüş sol tek tırnak
      if (!next || /\s/u.test(next)) return true;
      if (prev && !/[\s\u201c"(\[{,:;…—–~-]/u.test(prev)) return true;

      // Eşleşen kapanış sağ tek tırnağını bul (kelime içi kesmeleri atlayarak)
      let closeIdx = -1;
      let fallbackSuffixed = -1;
      for (let j = i + 1; j < s.length; j++) {
        const cj = s[j];
        if (cj === '\n' || cj === '\u201d' || cj === '"') break;
        if (cj === '\u2018') {
          const pj = s[j - 1] || '';
          const nj = s[j + 1] || '';
          if (fallbackSuffixed !== -1 && /[\s\u201c"(\[{,:;—–-]/u.test(pj) && nj && !/\s/u.test(nj)) {
            break;
          }
          // Kapanmadan ikinci bir ‘ görülmesi ters kapanış (‘Ben bile…‘, ‘N’fu~‘yu) veya kapanmamış tırnaktır
          return true;
        }
        if (cj === '\u2019') {
          const p = s[j - 1] || '';
          const nx = s[j + 1] || '';
          if (!p || /\s/u.test(p)) continue;
          if (/(?<![\p{L}\p{N}])ol$/iu.test(s.slice(Math.max(0, j - 3), j)) && /\s/u.test(nx)) continue;
          if ((p === '…' || p === '~') && isWordLikeChar(nx) && s[i - 1] !== p) continue;
          if (!isWordLikeChar(p) || !isWordLikeChar(nx)) {
            closeIdx = j;
            break;
          }
          if (
            fallbackSuffixed === -1 &&
            /^\p{L}{1,6}(?:[\s\u201d"')\],.!?;:…—–~-]|$)/u.test(s.slice(j + 1))
          ) {
            fallbackSuffixed = j;
          }
        }
      }
      const resolvedClose = closeIdx !== -1 ? closeIdx : fallbackSuffixed;
      if (resolvedClose === -1) return true;
      i = resolvedClose;
      continue;
    }

    if (ch === '\u2019') {
      const prev = i > 0 ? s[i - 1] : '';
      const next = i + 1 < s.length ? s[i + 1] : '';
      const rest = s.slice(i + 1);
      if (isWordLikeChar(prev) && isWordLikeChar(next)) continue;
      if ((prev === '…' || prev === '~') && isWordLikeChar(next)) continue;
      if (prev === 'o' && next === '-' && /jack-o$/iu.test(s.slice(Math.max(0, i - 6), i))) continue;
      if ((!prev || /[\s\u201c"(\[{]/u.test(prev)) && VALID_LEADING_APOS_RE.test(rest)) continue;
      if (/(?<![\p{L}\p{N}])ol$/iu.test(s.slice(Math.max(0, i - 3), i)) && /\s/u.test(next)) continue;
      return true;
    }
  }

  return false;
}

function hasSamaSenMismatch(str) {
  const quotes = str.match(/“[^”]+”/g) || [];
  for (const q of quotes) {
    const outer = stripInnerSingleQuotes(q);
    if (VOCATIVE_SAMA_RE.test(outer) && (SEN_PRON_RE.test(outer) || SEN_VERB_RE.test(outer))) {
      return true;
    }
  }
  return false;
}

function hasSenSizCollision(str) {
  const quotes = str.match(/“[^”]+”/g) || [];
  for (const q of quotes) {
    const outer = stripInnerSingleQuotes(q);
    if (PLURAL_CTX_RE.test(outer)) continue;
    const sen = SEN_PRON_RE.test(outer) || SEN_VERB_RE.test(outer);
    const siz = SIZ_PRON_RE.test(outer) || SIZ_VERB_RE.test(outer);
    if (sen && siz) return true;
  }
  return false;
}

function runVerify(filePath) {
  const FILE = filePath ? path.resolve(filePath) : (process.env.ALYA_TR_FILE ? path.resolve(process.env.ALYA_TR_FILE) : path.join(__dirname, '..', '..', 'data', 'paragraphs_final.json'));
  const f = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const paras = [];
  for (const [p, arr] of Object.entries(f)) arr.forEach((t, i) => paras.push({ p, i, t }));

  const count = (re) => paras.reduce((a, x) => a + (x.t.match(re) || []).length, 0);
  // Türkçe harfler için Unicode sınır: \b "ı, ş, ğ" yanında çalışmaz
  const W = (s, flags = 'g') => new RegExp('(?<!\\p{L})' + s + '(?!\\p{L})', 'u' + flags);
  const countW = (s, flags = 'g') => count(W(s, flags));
  const rows = [];
  const row = (label, n, note = '') => rows.push([label, n, note]);

  row('1. noktalama', count(/\.{2,}/g), 'çift nokta');
  row('  ', count(/\s+[,.;:!?]/g), 'noktalama öncesi boşluk');
  row('  ', count(/[!?]\./g), '"?." kalıbı');
  row('  ', count(/["']/g), 'düz tırnak');
  let unbalQ = 0;
  let nestedQ = 0;
  let unbalP = 0;
  let unbalB = 0;
  let unbalS = 0;
  let brokenSingleQ = 0;
  for (const x of paras) {
    if ((x.t.match(/[“”]/g) || []).length % 2) unbalQ++;
    if (hasNestedDoubleQuotes(x.t)) nestedQ++;
    if ((x.t.match(/\(/g) || []).length !== (x.t.match(/\)/g) || []).length) unbalP++;
    if (hasUnbalancedDelim(x.t, '{', '}')) unbalB++;
    if (hasUnbalancedDelim(x.t, '[', ']')) unbalS++;
    if (hasBrokenSingleQuotes(x.t)) brokenSingleQ++;
  }
  row('  ', unbalQ, 'tek sayıda tırnak (sayfa bölünmesi olabilir)');
  row('  ', nestedQ, 'iç içe çift tırnak');
  row('  ', brokenSingleQ, 'ters / dengesiz tek tırnak');
  row('  ', unbalP, 'dengesiz parantez');
  row('  ', unbalB, 'dengesiz süslü parantez');
  row('  ', unbalS, 'dengesiz köşeli parantez');
  row('  ', count(CORNER_QUOTE_RE), 'Japonca köşe tırnağı');
  row('  ', count(CYRILLIC_RE), 'Kiril kalıntısı');
  row('  ', count(DOUBLE_ELLIPSIS_RE), 'Japonca çift üç nokta (……)');
  row('  ', count(JP_TILDE_RE), 'Japonca dalga/tilde (~ / 〜)');
  row('  ', paras.filter((x) => !x.t.trim()).length, 'boş paragraf');

  row('2. doğal ifade', countW('Ancak'), '"Ancak"');
  row('  ', countW('Ayrıca'), '"Ayrıca"');
  row('  ', countW('söz konusu'), '"söz konusu"');
  row('  ', countW('diye söyledi'), '"diye söyledi"');

  row('3. tekrar', countW('ardından', 'gi'), '"ardından"');
  row('  ', countW('bir şekilde', 'gi'), '"bir şekilde"');
  let worst = 0;
  let worstWord = '';
  for (const x of paras) {
    const ws = (x.t.toLocaleLowerCase('tr').match(/[\p{L}]{4,}/gu) || []);
    const m = new Map();
    for (const w of ws) m.set(w, (m.get(w) || 0) + 1);
    for (const [w, c] of m) if (c > worst) { worst = c; worstWord = w; }
  }
  row('  ', worst, 'tek paragrafta en çok yinelenen kelime: ' + worstWord);

  row('4. fiil/zarf', count(/maktadır|mektedir/g), '"-maktadır"');
  row('  ', count(/mıştır|miştir/g), '"-mıştır"');
  row('  ', countW('değildir'), '"değildir"');
  row('  ', countW('olmuştur'), '"olmuştur"');
  row('  ', countW('bulunmaktadır'), '"bulunmaktadır"');

  row('5. gramer', count(W('(herşey|birşey|herkez|yanlız|bir çok)', 'gi')), 'bitişik/imla hatası');
  row('  ', count(W('([\\p{L}]{3,})\\s+\\1', 'gi')), 'ikiz kelime');
  let samaSen = 0;
  let senSiz = 0;
  for (const x of paras) {
    if (hasSamaSenMismatch(x.t)) samaSen++;
    if (hasSenSizCollision(x.t)) senSiz++;
  }
  row('  ', samaSen, '-sama + sen kip uyumsuzluğu');
  row('  ', senSiz, 'tek replikte sen/siz çakışması');

  const countEnResidue = paras.reduce((a, x) => a + findEnResidueMatches(x.t).length, 0);
  const countEnSlang = paras.reduce((a, x) => a + findEnSlangMatches(x.t).length, 0);
  const countWatermark = paras.reduce((a, x) => a + (AD_RE.test(x.t) ? 1 : 0), 0);
  const countBracketFootnote = paras.reduce((a, x) => a + (LEAKED_FOOTNOTE_RE.test(x.t) ? 1 : 0), 0);
  const countOcrGarble = paras.reduce((a, x) => a + (isOcrGarbleParagraph(x.t) ? 1 : 0), 0);
  const countLiteralAsterisk = paras.reduce((a, x) => a + (hasLiteralAsteriskProse(x.t) ? 1 : 0), 0);
  const countBareEllipsis = paras.reduce((a, x) => a + (/^\s*(?:…|\.{2,})+\s*$/u.test(x.t) ? 1 : 0), 0);
  let samePageDupCount = 0;
  for (const arr of Object.values(f)) {
    if (!Array.isArray(arr) || arr.length < 2) continue;
    const seen = new Set();
    for (const raw of arr) {
      const s = String(raw || '').trim();
      if (!s || s.startsWith('ÇN:')) continue;
      const norm = s
        .replace(/[\u201c\u201d\u2018\u2019"'{}()\[\]….,!?;:—–~\-♪☆♡⋆⋅《》【】]/gu, ' ')
        .toLocaleLowerCase('tr')
        .replace(/\s+/g, ' ')
        .trim();
      if (!norm) continue;
      const wc = norm.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
      if (wc < 3) continue;
      if (seen.has(norm)) samePageDupCount++;
      else seen.add(norm);
    }
  }
  const countBrokenSuffix = paras.reduce((a, x) => a + findBrokenSuffixMatches(x.t).length, 0);
  row('6. yasaklı', countEnResidue, 'İngilizce kalıntı');
  row('  ', countEnSlang, 'İngilizce argo kalıntısı');
  row('  ', countLiteralAsterisk, 'ham yıldız imi (*)');
  row('  ', count(HYBRID_HONORIFIC_RE), 'Roshidere terminoloji/hitap ihlali');
  row('  ', countBrokenSuffix, 'bozuk ek / kök birleşimi');
  row('  ', count(TN_RE), 'çevirmen notu');
  row('  ', count(CN_RE), 'çevirmen notu (ÇN)');
  row('  ', countWatermark, 'filigran / reklam sızıntısı');
  row('  ', countBracketFootnote, 'köşeli dipnot kalıntısı ([n]:)');
  row('  ', countOcrGarble, 'OCR çöp / bozuk dizgi');
  row('  ', countBareEllipsis, 'yalın üç nokta paragrafı (bilgi)');
  row('  ', samePageDupCount, 'aynı sayfada yinelenen paragraf (bilgi)');

  return { rows, paras, pageCount: Object.keys(f).length };
}

if (require.main === module) {
  const { rows, paras, pageCount } = runVerify();
  for (const [label, n, note] of rows) console.log(String(n).padStart(6), (label + ' ' + note).padEnd(60));
  console.log('\nparagraf:', paras.length, '| sayfa:', pageCount);
}

module.exports = {
  TN_RE,
  DOUBLE_ELLIPSIS_RE,
  JP_TILDE_RE,
  runVerify,
  collapseRepeatedLetters,
  findEnResidueMatches,
  findEnSlangMatches,
  findBrokenSuffixMatches,
  hasLiteralAsteriskProse,
  hasUnbalancedDelim,
  hasNestedDoubleQuotes,
  hasBrokenSingleQuotes,
  stripInnerSingleQuotes,
  hasSamaSenMismatch,
  hasSenSizCollision,
};
