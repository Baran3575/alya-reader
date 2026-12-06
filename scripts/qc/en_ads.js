// İngilizce kaynakta ve Türkçe paragraflarda reklam, filigran, dış URL ve [n]: dipnot sızıntılarını bulur.
const fs = require('fs');
const path = require('path');
const { VOLUME_KEYS, VOLUMES } = require('../lib/volumes');

const AD_RE =
  /(?:zerobooks|download\s+our\s+mobile\s+app|glucose\s+translations?|glikoz\s+çeviri\p{L}*|glucosetl|doxx\p{L}*|yen\s+press|patreon\.com|ko-fi(?:\.com|\s+links?|\s+bağlantı\p{L}*)|discord\.gg|join\s+our\s+discord|fandom\s+discord|discord\s+sunucumuza|follow\s+us\s+on|visit\s+www|https?:\/\/|www\.[a-z0-9-]+\.[a-z]{2,}|isbn|all\s+rights\s+reserved|tüm\s+hakları\s+saklıdır|kadokawa\s+corporation|translation\s+by|translated\s+by|proofread\s+by|tled\s+and\s+edited\s+by|fan\s+translations?|fan\s+translator['’]?s?\s+note|hayran\s+çeviri(?:si|miz|ci\p{L}*|\s+notu)|çeviri\s*,\s*(?:epub|pdf)\s*:\s*nacl|ben\s+nacl|i['’]m\s+nacl,\s+one\s+of\s+the\s+fan\s+translators|do\s+not\s+reupload|reprint\s+or\s+resell|ad-link\s+shorteners|kısaltıcı\s+bağlantı\p{L}*|other\s+series\s+we\s+fan\s+translate|solely\s+non-profit|victim\s+mentality\s+bullshit|emulate\s+the\s+attitude\s+and\s+personality\s+of\s+this\s+chapter|bölümün\s+anlatıcısının\s+tavrını\s+ve\s+kişiliğini\s+taklit|mağdur\s+edebiyatı\s+(?:zırvası|palavrası)|mp4directs|goldenagato|lightnovelreader)/iu;

const LEAKED_FOOTNOTE_RE = /(?:^\s*\[\d+\]\s*:|\s\[\d+\]\s*:\s+\S)/u;

function isOcrGarbleParagraph(text) {
  const ln = String(text || '').trim();
  if (!ln) return false;
  if (/^(?:⋆⋅☆⋅⋆|◇+|\*(?:\s*\*){2,})$/u.test(ln)) return false;
  if (/^\s*ÇN\s*:/u.test(ln)) return false;
  if (/^(?:HEMERE|HMERE)\s+TIS\s+S+/i.test(ln) || /^MMLC\s+S+/i.test(ln) || /^v1\s+Ar\s+l\s+O-p/i.test(ln)) {
    return true;
  }
  if (/^(?:WTk|Vay\s+ponnn|88\s+ay|ay\s+88|1\s+enel™?|ies\s+ato!)$/u.test(ln)) return true;
  if (/^[“"](?:19|ero|yp|Hal)[”"]$/u.test(ln)) return true;
  if (/^[“"]_\.\s/u.test(ln) || /!#!/.test(ln) || /£(?=\p{L})/u.test(ln) || /(?<=[…\s])S0\b/.test(ln)) return true;
  if (/(?<=\p{L})[O0]!(?=["”’\s]|$)/u.test(ln)) return true;
  if (/(?:\.{2,}|…|\?)\s*2(?=["”’\s]|$)/u.test(ln)) return true;
  if (/\|\s*ısıracağ/u.test(ln) || /\p{L}-\|\s/u.test(ln)) return true;

  const toks = ln.split(/\s+/).filter(Boolean);
  const letters = (ln.match(/\p{L}/gu) || []).length;
  const weirdSymbols = (ln.match(/[\\/|<>+=@^_§«»]/g) || []).length;
  const unmatchedParen = (ln.match(/\(/g) || []).length !== (ln.match(/\)/g) || []).length;
  const shortToks = toks.filter((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length <= 2).length;

  if (/^[“"‘{].*[”"’}]$/u.test(ln) && weirdSymbols === 0 && !unmatchedParen) {
    return false;
  }
  if (toks.length >= 4) {
    if ((weirdSymbols >= 1 || unmatchedParen) && letters / ln.length < 0.55) return true;
    if (shortToks / toks.length >= 0.58 && (weirdSymbols >= 2 || unmatchedParen)) return true;
    if (weirdSymbols >= 3) return true;
  }
  if (toks.length >= 2 && letters / ln.length < 0.42 && (weirdSymbols >= 1 || unmatchedParen)) return true;
  return false;
}

function scanSourceAds(volKey) {
  const cfg = VOLUMES[volKey];
  const sourceHits = [];
  if (cfg && fs.existsSync(cfg.sourceFile)) {
    const pages = JSON.parse(fs.readFileSync(cfg.sourceFile, 'utf8'));
    for (const p of pages) {
      if (!p.text) continue;
      const lines = String(p.text)
        .split(/\n/)
        .filter((l) => AD_RE.test(l) || LEAKED_FOOTNOTE_RE.test(l));
      if (lines.length) sourceHits.push({ page: p.page, lines });
    }
  }
  return sourceHits;
}

function scanVolumeAds(volKey) {
  const cfg = VOLUMES[volKey];
  const sourceHits = scanSourceAds(volKey);
  const finalWatermarkHits = [];
  const finalFootnoteHits = [];

  if (cfg && fs.existsSync(cfg.finalFile)) {
    const finalData = JSON.parse(fs.readFileSync(cfg.finalFile, 'utf8'));
    for (const [pg, arr] of Object.entries(finalData)) {
      if (!Array.isArray(arr)) continue;
      arr.forEach((t, i) => {
        const s = String(t || '');
        if (AD_RE.test(s)) {
          finalWatermarkHits.push({ key: `${pg}.${i}`, text: s.slice(0, 120) });
        }
        if (LEAKED_FOOTNOTE_RE.test(s)) {
          finalFootnoteHits.push({ key: `${pg}.${i}`, text: s.slice(0, 120) });
        }
      });
    }
  }

  return { sourceHits, finalWatermarkHits, finalFootnoteHits };
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  let sourceTotal = 0;
  let v45SourceTotal = 0;
  let v5To12SourceTotal = 0;
  let editableSourceTotal = 0;
  let finalTotal = 0;

  for (const k of VOLUME_KEYS) {
    const { sourceHits, finalWatermarkHits, finalFootnoteHits } = scanVolumeAds(k);
    if (sourceHits.length) {
      const roTag = k === '4' ? ' (salt okunur source.json)' : '';
      console.log(`Cilt ${k} [source.json]${roTag} - ${sourceHits.length} sayfa`);
      for (const h of sourceHits.slice(0, 3)) {
        console.log('   s.' + h.page, JSON.stringify(h.lines[0].slice(0, 90)));
      }
      sourceTotal += sourceHits.length;
      if (k === '4.5') v45SourceTotal += sourceHits.length;
      else if (k !== '4') v5To12SourceTotal += sourceHits.length;
      if (k !== '4') editableSourceTotal += sourceHits.length;
    }
    const trCombined = [...finalWatermarkHits, ...finalFootnoteHits];
    if (trCombined.length) {
      console.log(`Cilt ${k} [paragraphs_final.json] - ${trCombined.length} paragraf ihlali`);
      for (const h of trCombined.slice(0, 5)) {
        console.log('   s.' + h.key, JSON.stringify(h.text.slice(0, 90)));
      }
      finalTotal += trCombined.length;
    }
  }
  console.log(
    `toplam source: ${sourceTotal} sayfa (Cilt 4.5: ${v45SourceTotal}, Cilt 5–12: ${v5To12SourceTotal}) | paragraphs_final: ${finalTotal} paragraf`
  );
  if (check && (finalTotal > 0 || editableSourceTotal > 0)) {
    process.exit(1);
  }
}

module.exports = {
  AD_RE,
  LEAKED_FOOTNOTE_RE,
  isOcrGarbleParagraph,
  scanSourceAds,
  scanVolumeAds,
};
