// İki dilli anlam, kutupluluk (polarity) ve kalke denetimi (Cilt 4 – 12, salt okunur).
// Kullanım: node scripts/qc/audit_meaning.js [--vol <cilt>] [--json] [--check]
const fs = require('fs');
const { VOLUME_KEYS, VOLUMES } = require('../lib/volumes');
const { extractCleanSourceParagraphs, alignParagraphsOnPage } = require('../translate_llm');

const STANDALONE_CN_RE = /^\s*\(?ÇN\s*:/iu;

// 1. Sarkastik İngilizce ret kalıpları ("Like hell", "No way in hell", "my ass", bağımsız "As if")
const EN_HELL_DENIAL_RE = /(?<!\p{L})(?:like\s+hell|no\s+way\s+in\s+hell)(?!\p{L})/iu;
const TR_LITERAL_HELL_RE = /(?<!\p{L})cehennem\p{L}*/iu;

// Bedensel/deyimsel "my ass" kullanımlarını hariç tut ("got off my ass", "kick my ass", "pain in my ass")
const EN_PHYSICAL_MY_ASS_RE =
  /(?<!\p{L})(?:off|on|up|out\s+of|kick(?:ing|ed|s)?|kiss(?:ing|ed)?|save(?:d|s)?|saving|cover(?:ing|ed)?|haul(?:ing|ed)?|drag(?:ging|ged)?|bust(?:ing|ed)?|pain\s+in|flat\s+on|land(?:ed|ing)?\s+on|smack(?:ed)?|slap(?:ped)?|hit|hurt(?:s)?|ach(?:e|es|ed|ing))\s+my\s+ass(?!\p{L})/iu;
const EN_SARCASTIC_MY_ASS_RE =
  /(?:[”"’']\s*my\s+ass(?!\p{L})|(?:^|[“"‘'—–]\s*)my\s+ass\s*[!?.…,;”"’']|(?<!\p{L})\p{L}[\p{L}'’-]*\s+my\s+ass\s*[!?.…,;”"’'])/iu;
const TR_LITERAL_ASS_CALQUE_RE = /(?<!\p{L})(?:kıçım\p{L}*|götüm\p{L}*|popom\p{L}*)(?!\p{L})/iu;
const TR_SARCASTIC_ASS_STANDALONE_RE =
  /(?:[”"’']\s*kıçım\p{L}*|(?:^|[“"‘'—–]\s*)kıçım\p{L}*\s*[!?.…,;”"’']|(?<!\p{L})(?:beyefendi|centilmen|erkek\s+arkadaş\p{L}*)\s+kıçım\p{L}*)/iu;

const EN_STANDALONE_AS_IF_RE =
  /(?:^|[“"‘'—–]|[.!?]\s+)(?:yeah,\s*|hah,\s*|pfft,\s*|ha,\s*)?as\s+if\s*[.!?,…”"’']/iu;
const TR_STANDALONE_SANKI_CALQUE_RE =
  /(?:^|[“"‘'—–]|[.!?]\s+)(?:evet\s*,?\s*)?sanki\s*[.!?…”"’']/iu;

// Türkçe ret / olumsuzluk / alaycı reddiye belirteçleri
const TR_REJECTION_LEXICAL_RE =
  /(?<!\p{L})(?:değil\p{L}*|yok(?:tur)?|asla|hayır|hiçbir|hiç\s+de|olmaz|olamaz|imkânsız\p{L}*|mümkün\s+değil|ne\s+münasebet|hadi\s+oradan|çok\s+beklersin\p{L}*|ne\s+gezer|yok\s+daha\s+neler|nah|saçmalama\p{L}*|unut\s+onu|hayatta\s+olmaz|aklından\s+bile\s+geçirme|işi\s+yok|alakası\s+yok|olur\s+mu\s+öyle\s+şey|külahıma\s+anlat\p{L}*|pabucumun|palavra\p{L}*|kimi\s+kandırıyor\p{L}*|neresi|neyine|güya|sözde|ne\s+\p{L}+\s+ama)(?!\p{L})/iu;
const TR_VERBAL_NEG_RE =
  /(?<!\p{L})\p{L}{2,}(?:ma|me)(?:m|z|zsın|zsin|yız|yiz|zler|dım|dim|dık|dik|dı|di|mış|miş|yacak|yecek|yacaktı|yecekti|sın|sin|mak|mek|maya|meye)(?!\p{L})|(?<!\p{L})\p{L}{2,}(?:mıyor|miyor|muyor|müyor|amam|emem|amaz\p{L}*|emez\p{L}*|amad\p{L}*|emed\p{L}*|mayıp|meyip|madan|meden)(?!\p{L})|(?<!\p{L})\p{L}{2,}(?:ymiş|ymuş|ymüş)(?!\p{L})/iu;

// 2. "quote unquote" -> "alıntı" kalkesi
const EN_QUOTE_UNQUOTE_RE = /(?<!\p{L})quote[- ]*(?:un|on)[- ]*quote(?!\p{L})/iu;
const TR_LITERAL_ALINTI_RE = /(?<!\p{L})alıntı\p{L}*/iu;

// 3. "barely / scarcely / hardly ... when" zamansal tersine çevirme
const EN_BARELY_WHEN_RE =
  /(?<!\p{L})(?:had\s+)?(?:barely|scarcely|hardly)(?!\p{L})[^.!?]{1,110}(?<!\p{L})when(?!\p{L})/iu;
const TR_BARELY_NEGATED_EVENT_RE =
  /(?<!\p{L})(?:aklından\s+bile\s+geçme\p{L}*|bile\s+\p{L}*(?:mamıştı|memişti)|henüz\s+[^.!?]{0,60}\p{L}*(?:mamıştı|memişti))(?!\p{L})/iu;
const TR_TEMPORAL_IMMEDIACY_RE =
  /(?<!\p{L})(?:daha\s+yeni|henüz|ancak|geçmişti\s+ki|olmuştu\s+ki|etmişti\s+ki|varmıştı\s+ki|demişti\s+ki|düşmüştü\s+ki|başlamıştı\s+ki|bitirmişti\s+ki|çıkmıştı\s+ki|\p{L}+(?:masıyla|mesiyle)\s+[^.!?]{1,80}(?:bir\s+oldu|ki))(?!\p{L})/iu;

// 4. "Much less would/could/did..." veya olumsuz + "much less" kapsam tersine çevirmesi
const EN_INVERTED_MUCH_LESS_RE =
  /(?:^|[.!?]\s+)much\s+less\s+(?:would|could|should|did|do|does|can|will|had|dare)\b|(?<!\p{L})(?:never|not|no\s+one|nobody|nothing|hardly|barely|scarcely)(?!\p{L})[^.!?]{0,120},\s*much\s+less\s+(?:would|could|dare|interfere|challenge|do|say|go|make|take|touch)/iu;
const TR_AFFIRMATIVE_COK_DAHA_AZ_RE =
  /(?<!\p{L})çok\s+daha\s+az\b[^.!?]{0,80}(?<!\p{L})(?:vardır|eder(?:di)?|olur(?:du)?|yapabilir\p{L}*|cesaret\p{L}*\s+vardır)(?!\p{L})/iu;

// 5. Sızmış OCR / ligatür kalıntıları (*nif* vb.)
const TR_LEAKED_NIF_RE = /\*nif\*/iu;

// Hızlı sayfa ön filtresi: pahalı DP paragraf hizalamasını yalnızca tetikleyici kalıp içeren sayfalarda çalıştırır
const EN_PAGE_MEANING_TRIGGER_RE =
  /(?:like\s+hell|no\s+way\s+in\s+hell|my\s+ass|(?:^|[“"‘'—–\n]|[.!?]\s+)(?:yeah,\s*|hah,\s*|pfft,\s*|ha,\s*)?as\s+if\s*[.!?,…”"’']|quote[- \n]*(?:un|on)[- \n]*quote|(?:barely|scarcely|hardly)[\s\S]{1,140}\bwhen\b|much\s+less)/iu;

function hasTurkishRejectionOrNegation(trText) {
  const s = String(trText || '');
  return TR_REJECTION_LEXICAL_RE.test(s) || TR_VERBAL_NEG_RE.test(s);
}

function isSarcasticMyAss(enText) {
  const s = String(enText || '');
  if (!/(?<!\p{L})my\s+ass(?!\p{L})/iu.test(s)) return false;
  const stripped = s.replace(EN_PHYSICAL_MY_ASS_RE, '');
  return EN_SARCASTIC_MY_ASS_RE.test(stripped);
}

function extractHellDenialDialogues(enText) {
  const quotes = String(enText || '').match(/[“"]([^”"]+)[”"]/g) || [];
  return quotes.filter((q) => EN_HELL_DENIAL_RE.test(q));
}

function detectPairMeaningIssues(enText, trText) {
  const en = String(enText || '').trim();
  const tr = String(trText || '').trim();
  const issues = [];

  if (TR_LEAKED_NIF_RE.test(tr)) {
    issues.push({
      kind: 'leaked-nif-token',
      reason: 'Türkçe metinde onarılmamış "*nif*" OCR/ligatür kalıntısı var',
    });
  }

  if (!en || !tr) return issues;

  // 1a. "Like hell" / "No way in hell"
  if (EN_HELL_DENIAL_RE.test(en)) {
    if (TR_LITERAL_HELL_RE.test(tr)) {
      issues.push({
        kind: 'sarcastic-hell-calque',
        reason: 'Sarkastik ret ("Like hell" / "No way in hell") kelimesi kelimesine "cehennem" ile çevrilmiş',
      });
    } else {
      const enHellQuotes = extractHellDenialDialogues(en);
      const trQuotes = tr.match(/[“"]([^”"]+)[”"]/g) || [];
      if (enHellQuotes.length > 0 && trQuotes.length > 0) {
        const anyRejectedQuote = trQuotes.some((q) => hasTurkishRejectionOrNegation(q));
        if (!anyRejectedQuote) {
          issues.push({
            kind: 'sarcastic-hell-polarity-flip',
            reason: 'Tırnak içi "Like hell" / "No way in hell" reddiyesi olumlu ifadeye dönmüş',
          });
        }
      } else if (!hasTurkishRejectionOrNegation(tr)) {
        issues.push({
          kind: 'sarcastic-hell-polarity-flip',
          reason: '"Like hell" / "No way in hell" reddiyesi olumlu ifadeye dönmüş',
        });
      }
    }
  }

  // 1b. Sarkastik "my ass"
  if (isSarcasticMyAss(en)) {
    if (TR_LITERAL_ASS_CALQUE_RE.test(tr)) {
      issues.push({
        kind: 'my-ass-calque',
        reason: 'Sarkastik "my ass" reddiyesi kelimesi kelimesine ("kıçım" vb.) çevrilmiş',
      });
    } else if (!hasTurkishRejectionOrNegation(tr)) {
      issues.push({
        kind: 'my-ass-polarity-flip',
        reason: 'Sarkastik "my ass" reddiyesi çeviride ret/alay anlamını yitirmiş',
      });
    }
  }

  // 1c. Bağımsız "As if." / "Yeah, as if."
  if (EN_STANDALONE_AS_IF_RE.test(en)) {
    if (TR_STANDALONE_SANKI_CALQUE_RE.test(tr)) {
      issues.push({
        kind: 'standalone-as-if-calque',
        reason: 'Bağımsız sarkastik "As if." ifadesi kelimesi kelimesine "Sanki." / "Evet sanki." olarak bırakılmış',
      });
    } else if (!hasTurkishRejectionOrNegation(tr)) {
      issues.push({
        kind: 'standalone-as-if-polarity-flip',
        reason: 'Bağımsız "As if." reddiyesi çeviride ret anlamını yitirmiş',
      });
    }
  }

  // 2. "quote unquote" -> "alıntı" kalkesi
  if (EN_QUOTE_UNQUOTE_RE.test(en) && TR_LITERAL_ALINTI_RE.test(tr)) {
    issues.push({
      kind: 'quote-unquote-calque',
      reason: '"quote unquote" deyimi kelimesi kelimesine "alıntı" köküyle çevrilmiş ("sözüm ona" / "sözde" kullanılmalı)',
    });
  }

  // 3. "barely / scarcely / hardly ... when" tersine çevirmesi
  if (EN_BARELY_WHEN_RE.test(en)) {
    const hasPastNegation = /(?<!\p{L})\p{L}{2,}(?:mamıştı|memişti)(?!\p{L})/iu.test(tr);
    if (TR_BARELY_NEGATED_EVENT_RE.test(tr) || (hasPastNegation && !TR_TEMPORAL_IMMEDIACY_RE.test(tr))) {
      issues.push({
        kind: 'barely-when-inversion',
        reason: '"barely/scarcely/hardly ... when" kalıbındaki gerçekleşmiş ilk eylem Türkçede gerçekleşmemiş gibi olumsuzlanmış',
      });
    }
  }

  // 4. "Much less would..." kapsam tersine çevirmesi
  if (EN_INVERTED_MUCH_LESS_RE.test(en)) {
    if (TR_AFFIRMATIVE_COK_DAHA_AZ_RE.test(tr) || !hasTurkishRejectionOrNegation(tr)) {
      issues.push({
        kind: 'much-less-polarity-flip',
        reason: '"much less" olumsuz kapsam pekiştirmesi olumlu/kıyaslamalı ifadeye dönmüş',
      });
    }
  }

  return issues;
}

function mapStoryIndexToRawIndex(trAll) {
  const map = [];
  for (let i = 0; i < trAll.length; i++) {
    if (!STANDALONE_CN_RE.test(String(trAll[i] || ''))) {
      map.push(i);
    }
  }
  return map;
}

function auditVolumeMeaning(vol, opts = {}) {
  const cfg = VOLUMES[vol];
  if (!cfg) throw new Error(`Bilinmeyen cilt: ${vol}`);
  const srcArr = opts.srcPages || JSON.parse(fs.readFileSync(cfg.sourceFile, 'utf8'));
  const trData = opts.trData || JSON.parse(fs.readFileSync(cfg.finalFile, 'utf8'));
  const violations = [];
  const seenKeys = new Set();

  const recordViolation = (entry) => {
    const dedup = `${entry.vol}:${entry.page}:${entry.trKey}:${entry.kind}`;
    if (seenKeys.has(dedup)) return;
    seenKeys.add(dedup);
    violations.push(entry);
  };

  for (let pi = 0; pi < srcArr.length; pi++) {
    const pageObj = srcArr[pi];
    if (!pageObj) continue;
    const pageNum = Number(pageObj.page);
    const pageKey = String(pageObj.page);
    const trAll = Array.isArray(trData[pageKey]) ? trData[pageKey] : [];
    const rawIdxMap = mapStoryIndexToRawIndex(trAll);
    const cleanTr = rawIdxMap.map((idx) => String(trAll[idx] || ''));
    const rawPageText = String(pageObj.text || '');
    for (let si = 0; si < cleanTr.length; si++) {
      const trPara = cleanTr[si];
      if (TR_LEAKED_NIF_RE.test(trPara)) {
        const rawIdx = rawIdxMap[si];
        const enParasForNif = extractCleanSourceParagraphs(rawPageText, pageNum, vol);
        recordViolation({
          vol,
          page: pageNum,
          trKey: `${pageKey}.${rawIdx}`,
          kind: 'leaked-nif-token',
          reason: 'Türkçe metinde onarılmamış "*nif*" OCR/ligatür kalıntısı var',
          en: enParasForNif[Math.min(si, Math.max(0, enParasForNif.length - 1))] || '',
          tr: trPara,
        });
      }
    }

    const normalizedRawCheck = rawPageText.replace(/-\s*\n\s*/g, '');
    if (!EN_PAGE_MEANING_TRIGGER_RE.test(normalizedRawCheck)) continue;

    const enParas = extractCleanSourceParagraphs(rawPageText, pageNum, vol);
    const fullEnPage = enParas.join('\n');
    for (let si = 0; si < cleanTr.length; si++) {
      const trPara = cleanTr[si];
      const rawIdx = rawIdxMap[si];
      if (isSarcasticMyAss(fullEnPage) && TR_SARCASTIC_ASS_STANDALONE_RE.test(trPara)) {
        recordViolation({
          vol,
          page: pageNum,
          trKey: `${pageKey}.${rawIdx}`,
          kind: 'my-ass-calque',
          reason: 'Sarkastik "my ass" reddiyesi kelimesi kelimesine ("kıçım" vb.) çevrilmiş',
          en: enParas.find((e) => isSarcasticMyAss(e)) || '',
          tr: trPara,
        });
      }
      if (EN_QUOTE_UNQUOTE_RE.test(fullEnPage) && TR_LITERAL_ALINTI_RE.test(trPara)) {
        recordViolation({
          vol,
          page: pageNum,
          trKey: `${pageKey}.${rawIdx}`,
          kind: 'quote-unquote-calque',
          reason: '"quote unquote" deyimi kelimesi kelimesine "alıntı" köküyle çevrilmiş ("sözüm ona" / "sözde" kullanılmalı)',
          en: enParas.find((e) => EN_QUOTE_UNQUOTE_RE.test(e)) || '',
          tr: trPara,
        });
      }
    }

    if (!enParas.length || !cleanTr.length) continue;

    const prevObj = pi > 0 ? srcArr[pi - 1] : null;
    const nextObj = pi + 1 < srcArr.length ? srcArr[pi + 1] : null;
    const prevEn = prevObj ? extractCleanSourceParagraphs(prevObj.text || '', Number(prevObj.page), vol) : [];
    const nextEn = nextObj ? extractCleanSourceParagraphs(nextObj.text || '', Number(nextObj.page), vol) : [];
    const prevTr = prevObj
      ? (trData[String(prevObj.page)] || []).filter((t) => !STANDALONE_CN_RE.test(String(t || '')))
      : [];
    const nextTr = nextObj
      ? (trData[String(nextObj.page)] || []).filter((t) => !STANDALONE_CN_RE.test(String(t || '')))
      : [];

    const alignment = alignParagraphsOnPage(enParas, cleanTr, {
      prevEnTail: prevEn.slice(-2),
      prevStoryTail: prevTr.slice(-2),
      nextEnHead: nextEn.slice(0, 2),
      nextStoryHead: nextTr.slice(0, 2),
    });

    for (const pair of alignment.pairs) {
      if (!pair.enIndices.length || !pair.trIndices.length) continue;
      const enCombined = pair.enIndices.map((i) => enParas[i]).join(' ');
      const trCombined = pair.trIndices.map((i) => cleanTr[i]).join(' ');
      const pairIssues = detectPairMeaningIssues(enCombined, trCombined);
      const rawIndices = pair.trIndices.map((si) => rawIdxMap[si]);
      const trKey = `${pageKey}.${rawIndices.join(',')}`;
      for (const issue of pairIssues) {
        recordViolation({
          vol,
          page: pageNum,
          trKey,
          kind: issue.kind,
          reason: issue.reason,
          en: enCombined,
          tr: trCombined,
        });
      }
    }
  }

  return violations;
}

function selectVolumes(args) {
  const selected = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if ((a === '--vol' || a === '--volume' || a === '-v') && args[i + 1]) {
      selected.push(...String(args[i + 1]).split(',').map((x) => x.trim()).filter(Boolean));
      i++;
    } else if (/^--vol(?:ume)?=/.test(a)) {
      selected.push(...a.split('=')[1].split(',').map((x) => x.trim()).filter(Boolean));
    }
  }
  return selected.length ? selected : [...VOLUME_KEYS];
}

function auditAllVolumes(volumes = VOLUME_KEYS) {
  const violations = [];
  const byVolume = {};
  for (const vol of volumes) {
    const v = auditVolumeMeaning(vol);
    byVolume[vol] = v;
    violations.push(...v);
  }
  return { ok: violations.length === 0, violations, byVolume };
}

function runCli(args = process.argv.slice(2)) {
  const asJson = args.includes('--json');
  const doCheck = args.includes('--check');
  const targets = selectVolumes(args);

  for (const v of targets) {
    if (!VOLUMES[v]) {
      console.error(`✗ Bilinmeyen cilt: ${v}`);
      return { ok: false, exitCode: 1, violations: [] };
    }
  }

  const report = auditAllVolumes(targets);

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.violations.length === 0) {
    console.log(`✓ Anlam ve kutupluluk denetimi geçti (${targets.length} cilt, 0 ihlal)`);
  } else {
    const stream = doCheck ? console.error : console.log;
    stream(`✗ Anlam ve kutupluluk ihlali: ${report.violations.length} paragraf`);
    for (const row of report.violations.slice(0, 25)) {
      stream(`  [Cilt ${row.vol} s.${row.trKey}] (${row.kind}) ${row.reason}`);
      stream(`    EN: ${row.en.slice(0, 140)}`);
      stream(`    TR: ${row.tr.slice(0, 140)}`);
    }
  }

  const exitCode = doCheck && !report.ok ? 1 : 0;
  return { ...report, exitCode };
}

if (require.main === module) {
  const res = runCli();
  process.exit(res.exitCode);
}

module.exports = {
  detectPairMeaningIssues,
  isSarcasticMyAss,
  hasTurkishRejectionOrNegation,
  auditVolumeMeaning,
  auditAllVolumes,
  selectVolumes,
  runCli,
};
