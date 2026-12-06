// Eğitilen modele dayalı monoton öbek tabanlı çözücü (EN -> TR).
// Amaç: romanın kendi terimleriyle kısa cümleleri çevirebilmek; uzun paragraflarda
// yeniden sıralama yapmadığı için DeepL kadar akıcı değildir -> yeniden sıralayıcıda aday olarak kullanılır.
const fs = require('fs');
const path = require('path');
const { tokenize, words } = require('./tokenize');

let MODEL = null;
let MODEL_PATH = null;
let WARM_PROMISE = null;
let WARM_PATH = null;

function resolveModelPath(customPath) {
  return path.resolve(customPath || process.env.ALYA_MT_MODEL || path.join(__dirname, 'model.json'));
}

function loadModel(customPath) {
  const targetPath = resolveModelPath(customPath);
  if (!MODEL || MODEL_PATH !== targetPath) {
    MODEL = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
    MODEL_PATH = targetPath;
  }
  return MODEL;
}

function warmModel(customPath) {
  const targetPath = resolveModelPath(customPath);
  if (MODEL && MODEL_PATH === targetPath) {
    return Promise.resolve(MODEL);
  }
  if (WARM_PROMISE && WARM_PATH === targetPath) {
    return WARM_PROMISE;
  }
  WARM_PATH = targetPath;
  const p = fs.promises
    .readFile(targetPath, 'utf8')
    .then((raw) => {
      const parsed = JSON.parse(raw);
      if (resolveModelPath(customPath) === targetPath || !MODEL) {
        MODEL = parsed;
        MODEL_PATH = targetPath;
      }
      if (WARM_PROMISE === p) {
        WARM_PROMISE = null;
        WARM_PATH = null;
      }
      return parsed;
    })
    .catch((err) => {
      if (WARM_PROMISE === p) {
        WARM_PROMISE = null;
        WARM_PATH = null;
      }
      throw err;
    });
  WARM_PROMISE = p;
  return p;
}

function lmLogp(lm, ctx2, ctx1, w) {
  if (!ctx2) {
    const uni = lm.uni[w];
    return uni ? Math.log10(uni) : -4.5;
  }
  const tri = lm.tri[ctx2 + ' ' + ctx1];
  if (tri && tri[w]) return Math.log10(tri[w]);
  const uni = lm.uni[w];
  if (uni) return Math.log10(uni) - 0.6; // geri çekilme cezası
  return -4.5; // bilinmeyen kelime
}

const PUNCT = new Set(['.', ',', '!', '?', ';', ':', '(', ')', '"', "'", '…', '—', '–', '~', '-']);

function keepBalancedBraces(rawToks) {
  const keep = new Array(rawToks.length).fill(true);
  let openIdx = -1;
  let innerWords = 0;
  for (let i = 0; i < rawToks.length; i++) {
    const t = rawToks[i];
    if (t === '{') {
      if (openIdx === -1) {
        openIdx = i;
        innerWords = 0;
      } else {
        keep[i] = false;
      }
    } else if (t === '}') {
      if (openIdx !== -1 && innerWords > 0) {
        openIdx = -1;
        innerWords = 0;
      } else {
        if (openIdx !== -1) {
          keep[openIdx] = false;
          openIdx = -1;
          innerWords = 0;
        }
        keep[i] = false;
      }
    } else if (openIdx !== -1) {
      innerWords++;
    }
  }
  if (openIdx !== -1) keep[openIdx] = false;
  return rawToks.filter((_, i) => keep[i]);
}

function translate(en, { beam = 40, maxLen = 0, debug = false } = {}) {
  const model = loadModel();
  const toks = keepBalancedBraces(tokenize(en, 'en').filter((t) => !PUNCT.has(t)));
  const n = toks.length;
  if (!n) return '';
  const inBrace = new Array(n).fill(false);
  let braceOpen = false;
  for (let i = 0; i < n; i++) {
    if (toks[i] === '{') braceOpen = true;
    else if (toks[i] === '}') braceOpen = false;
    else inBrace[i] = braceOpen;
  }

  maxLen = maxLen || Math.ceil(n * 2.6) + 6;
  let beams = [{ pos: 0, out: [], score: 0, l1: '<s>', l2: '' }];

  while (true) {
    const active = beams.filter((b) => b.pos < n);
    if (!active.length) break;
    const cand = [];
    for (const b of active) {
      const curTok = toks[b.pos];
      if (curTok === '{' || curTok === '}') {
        cand.push({
          ...b,
          pos: b.pos + 1,
          out: b.out.concat(curTok),
        });
        continue;
      }

      const outCounts = new Map();
      for (const prev of b.out) {
        if (prev !== '{' && prev !== '}') outCounts.set(prev, (outCounts.get(prev) || 0) + 1);
      }

      let matched = false;
      for (let len = 1; len <= 4 && b.pos + len <= n; len++) {
        const edgeTok = toks[b.pos + len - 1];
        if (edgeTok === '{' || edgeTok === '}') break;
        const key = toks.slice(b.pos, b.pos + len).join(' ');
        const entry = model.phrases[key];
        if (!entry) continue;
        for (const [tr, count] of entry) {
          const trToks = tr.split(' ');
          if (b.out.length + trToks.length > maxLen) continue;
          let lp = 0;
          let repPenalty = 0;
          let l1 = b.l1;
          let l2 = b.l2;
          for (let k = 0; k < trToks.length; k++) {
            const w = trToks[k];
            lp += lmLogp(model.lm, l2, l1, w);
            let prior = outCounts.get(w) || 0;
            for (let j = 0; j < k; j++) {
              if (trToks[j] === w) prior++;
            }
            if (w === l1) {
              repPenalty += 3.5;
            }
            if (prior > 0) {
              repPenalty += prior * 1.6;
            }
            l2 = l1;
            l1 = w;
          }
          const phr = Math.log10(count) * 0.35;
          cand.push({
            pos: b.pos + len,
            out: b.out.concat(trToks),
            score: b.score + lp + phr - repPenalty + len * 0.25,
            l1,
            l2,
          });
          matched = true;
        }
      }

      if (!matched) {
        if (inBrace[b.pos]) {
          // {...} içindeki bilinmeyen Rusça/özel kelimeleri yetim süslü parantez bırakmadan koru
          cand.push({
            ...b,
            pos: b.pos + 1,
            out: b.out.concat(curTok),
            score: b.score - 2.5,
            l2: b.l1,
            l1: curTok,
          });
        } else {
          // bilinmeyen kelime: atla
          cand.push({ ...b, pos: Math.min(b.pos + 1, n), score: b.score - 2.5 });
        }
      }
    }
    cand.sort((a, b) => b.score - a.score);
    // çeşitlilik: aynı pos+son 2 kelime tekrarını at
    const seen = new Set();
    beams = [];
    for (const c of cand) {
      const sig = c.pos + '|' + c.out.slice(-2).join(' ');
      if (seen.has(sig)) continue;
      seen.add(sig);
      beams.push(c);
      if (beams.length >= beam) break;
    }
  }

  const norm = (b) => b.score / Math.pow(Math.max(8, b.out.length), 0.75);
  const best = beams.filter((b) => b.pos >= n).sort((a, b) => norm(b) - norm(a))[0] || beams.sort((a, b) => norm(b) - norm(a))[0];
  if (!best || !best.out.length) return '';
  let text = best.out
    .join(' ')
    .replace(/\s+([.,!?;:…)\]}])/g, '$1')
    .replace(/([(\[{])\s+/g, '$1')
    .replace(/\{\s*\}/g, '')
    .trim();
  if (!text) return '';
  text = text.replace(/^([^\p{L}]*)(\p{L})/u, (_, pre, ch) => pre + ch.toLocaleUpperCase('tr'));
  if (!/[.!?…"'}]$/.test(text)) text += '.';
  text = text.replace(/\s{2,}/g, ' ').replace(/\s+([,.;:!?)\]}])/g, '$1');
  if (debug) console.log('skor:', best.score.toFixed(2));
  return text;
}

if (require.main === module) {
  const line = process.argv.slice(2).join(' ') || 'I have never heard of a belly fetish.';
  console.log(translate(line, { debug: true }));
}

module.exports = { translate, loadModel, warmModel, lmLogp };
