// Çeviri kalite taraması: paragraf başına çeviri kokusu (calque aileleri),
// mekanik yeniden yazım izleri ve uzun cümle yığılmalarını puanlar.
// Kullanım: node scripts/qc/quality.js [TR dosyası] [--top N]
const fs = require('fs');
const path = require('path');

// Ağırlıklı izler: [ad, regex, puan] — tüm Türkçe sözcük sınırları Unicode (?<!\p{L})...(?!\p{L}) kullanır
const SIGNS = [
  ['kalıp: bir şekilde/biçimde', /(?<!\p{L})bir\s+(?:şekilde|biçimde)(?!\p{L})/gui, 2],
  ['kalıp: -lı bir şekilde/biçimde', /(?<!\p{L})\p{L}{2,}(?:lı|li|lu|lü)\s+(?:bir\s+)?(?:şekilde|biçimde)(?!\p{L})/gui, 3],
  ['kalıp: bir nevi', /(?<!\p{L})bir\s+nevi(?!\p{L})/gui, 2],
  ['kalıp: söz konusu / iş oraya gelince', /(?<!\p{L})(?:söz\s+konusu|[iİ]ş\s+oraya\s+gelince)(?!\p{L})/gui, 3],
  [
    'kalıp: -ma/-me hakkında',
    /(?<!\p{L})(?!(?:anime|kelime|malzeme|mahkeme|düğme|çeşme|küme|gurme|kademe|sinema|drama|tema|klima|travma|diploma|aroma|karizma|elma|firma|forma|krema)(?:sı|si)?\s)\p{L}{2,}(?:ma|me|mak|mek|ması|mesi)\s+hakkında(?!\p{L})/gui,
    3,
  ],
  ['kalıp: olmasına rağmen', /(?<!\p{L})olmasına\s+rağmen(?!\p{L})/gui, 1],
  ['kalıp: açısından/bakımından', /(?<!\p{L})(?:açısından|bakımından)(?!\p{L})/gui, 1],
  ['kalıp: konusunda', /(?<!\p{L})konusunda(?!\p{L})/gui, 1],
  ['kalıp: yönelik', /(?<!\p{L})yönelik(?!\p{L})/gui, 1],
  ['kalıp: adeta', /(?<!\p{L})(?:adeta|âdeta)(?!\p{L})/gui, 1],
  ['kalıp: sanki', /(?<!\p{L})sanki(?!\p{L})/gui, 1],
  [
    'kalıp: işitsel duruyordu',
    /(?<!\p{L})(?:ses(?:i|in|ini|ine|inden|iyle|im|imiz|leri|leriyle|le|te|ten)?|kulağa|kahkaha\p{L}*|fısıltı\p{L}*|mırıltı\p{L}*|çığlığ\p{L}*)(?!\p{L})[^.!?…]{0,80}?(?<!(?:ıp|ip|up|üp)\s)(?<!\p{L})duruyordu(?!\p{L})|(?<!(?:ıp|ip|up|üp)\s)(?<!\p{L})duruyordu(?!\p{L})[^.!?…]{0,50}?(?<!\p{L})(?:ses(?:i|in|ini|ine|inden|iyle|im|imiz|leri|leriyle|le|te|ten)?|kulağa)(?!\p{L})/gui,
    3,
  ],
  [
    'kalıp: duygusal/bitmişlik duruyordu',
    /(?<!\p{L})(?:şaşkın|şaşırmış|telaşlı|telaşlanmış|endişeli|heyecanlı|hevesli|memnun|üzgün|mutlu|rahatsız|kayıtsız|[iİ]lgisiz|bunalmış|sersemlemiş|utangaç|utanmış|öfkeli|sinirli|gergin|tedirgin|kararsız|tereddütlü|cesareti\s+kırılmış|kafası\s+karışmış|\p{L}{2,}(?:mış|miş|muş|müş))\s+duruyordu(?!\p{L})/gui,
    2,
  ],
  [
    'kalıp: gibiydi/görünüyordu/duruyordu',
    /(?<!\p{L})(?:gibiydi|görünüyordu|gibi\s+duruyordu|öyle\s+duruyordu)(?!\p{L})/gui,
    1,
  ],
  ['kalıp: fark etmeden', /(?<!\p{L})(?:farkında\s+olmadan|fark\s+etmeden)(?!\p{L})/gui, 1],
  ['edilgen: -ilmektedir', /(?<!\p{L})\p{L}+[ıiuü]lm(?:aktadır|ektedir|ıştır|iştir|uştur|üştür)(?!\p{L})/gui, 3],
  ['edilgen zinciri', /(?:ildi|ıldı|uldu|üldü)(?!\p{L})[^.!?]{0,120}?(?:ildi|ıldı|uldu|üldü)(?!\p{L})/gu, 2],
  [
    'bozuk yeniden yazım izi',
    /(?<!\p{L})(?:[bB]ildiknden|[bB]u\s+bu|[oO]\s+olan|[oO]\s+olmadığı\p{L}*|[nN]edense\s+tuhaf|[iİ]ronik\s+bir\s+cilveyle|[tT]uhaf\s+bir\s+h[aâ]lde|(?:[hH]iç\s+)?(?:[bB]eklenmedik|[uU]mmadık)\s+anda|(?:[çÇ]ok|[hH]iç|[tT]amamen)\s+hiç|[kK]ısa\s+ve\s+kısaca|[eE]ğilerek\s+eğil\p{L}*|[şŞ]aka\s+dolaylı\s+yoldan|[vV]ücudunu\s+kıvranmasına|(?:[oO]lmayan|[bB]ambaşka)\s+bir\s+yolla|\p{L}*[aıouAIOUâÂûÛ]\s+(?:mi|misin|misiniz|miyiz|miyim|miydi|Mİ|MİSİN|MİSİNİZ|MİYİZ|MİYİM|MİYDİ)|\p{L}*[eiöüEİÖÜîÎ]\s+(?:mı|mısın|mısınız|mıyız|mıyım|mıydı|MI|MISIN|MISINIZ|MIYIZ|MIYIM|MIYDI))(?!\p{L})/gu,
    4,
  ],
  ['İngilizce kalıntı', /(?<!\p{L})(?:the|and|with|that|this|from|have|would|could|should|about|there|their|which)(?!\p{L})/gui, 3],
  [
    'İngilizce ünlem / argo',
    /(?<![\p{L}’'])(?:u+h+(?:-oh|-huh|-uh)?|u+m+|u+g+h+|h+m+p+h*|h+u+m+p+h+|mm-?hmm+|mhm+|p+f{2,}t*|h+u+h+|boing|t+c+h+|t+s+k+|e{2,}p+|e{2,}k+|ta-?da+|p+h+e+w+|w+h+e+w+|a+h+e+m+|t+e+e+-?h+e+e*|o{2,}f+|m+e+h+|m+w+a+h+|w+h+o+a+|w+o+a+h+|o+u+c+h+|b+l+e+h+|s+n+r+k+|smack|clack|bang|buzz|g+r{2,}|y+a{2,}y+|munch|snif|sniff|hic|hisss+)(?!\p{L})/gui,
    3,
  ],
  ['ham yıldız imi (*)', /\*/g, 3],
  ['çevirmen notu', /(?<!\p{L})TN\s*:/gu, 5],
  ['düz tırnak', /["']/g, 2],
  ['çift boşluk', / {2,}/g, 1],
  ['nokta tekrarı', /([!?.])\1{1,}/g, 2],
  ['tire ile başlayan cümle', /(?:^|[.!?]\s)—\s/g, 1],
];

// Yüksek kesinlikli çeviri kalıbı (calque) dedektörleri — SIGNS puanını şişirmeden ayrı bütçe (ratchet) olarak izlenir
const CALQUE_SIGNS = [
  ['calque: yanıt/cevap olarak', /(?<!\p{L})(?:yanıt|cevap)\s+olarak(?!\p{L})/gui],
  ['calque: bir ses çıkardı', /(?<!\p{L})bir\s+ses\s+çıkard\p{L}*(?!\p{L})/gui],
  ['calque: beklen(il)diği gibi', /(?<!\p{L})beklen(?:il)?diği\s+gibi(?!\p{L})/gui],
  ['calque: bir sebepten/nedenden dolayı', /(?<!\p{L})bir\s+(?:sebepten|nedenden)\s+dolayı(?!\p{L})/gui],
  ['calque: tarif edilemez (bir) yüz/ifade', /(?<!\p{L})tarif\s+edilemez\s+(?:bir\s+)?(?:yüz\p{L}*|ifade\p{L}*)(?!\p{L})/gui],
  ['calque: potansiyel olarak', /(?<!\p{L})potansiyel\s+olarak(?!\p{L})/gui],
  ['calque: bakımından/açısından bakıldığında', /(?<!\p{L})(?:bakımından|açısından)\s+bakıldığında(?!\p{L})/gui],
];

function detectCalques(text) {
  const s = String(text || '');
  const matches = [];
  let count = 0;
  for (const [name, re] of CALQUE_SIGNS) {
    const m = s.match(re);
    if (m && m.length > 0) {
      count += m.length;
      matches.push({ name, count: m.length, samples: m });
    }
  }
  return { count, matches };
}

function sentences(t) {
  return t.split(/(?<=[.!?…])\s+/).filter(Boolean);
}

// Kademeli uzun cümle puanlaması (28-31 kelimeye yığılmayı önler):
// <= 27 kelime: 0 | 28-33 kelime: +1 | 34-39 kelime: +2 | 40+ kelime: +3
function sentenceLengthPenalty(wordCount) {
  if (wordCount >= 40) return 3;
  if (wordCount >= 34) return 2;
  if (wordCount >= 28) return 1;
  return 0;
}

function score(p, i, x) {
  if (x === undefined && typeof p === 'string') {
    x = p;
    p = '0';
    i = 0;
  }
  const notes = [];
  let s = 0;
  for (const [name, re, w] of SIGNS) {
    let target = x;
    if (name === 'İngilizce kalıntı') {
      target = x.replace(/https?:\s*\/\/[^\n]+/gi, '');
    } else if (name === 'ham yıldız imi (*)') {
      if (/^\s*(?:\*\s*){3,}\s*$/u.test(x) || /^\s*ÇN\s*:/u.test(x)) continue;
    }
    const m = target.match(re);
    if (m) {
      s += w * Math.min(m.length, 3);
      notes.push(name + (m.length > 1 ? '×' + m.length : ''));
    }
  }
  const sents = sentences(x);
  const words = x.split(/\s+/).filter(Boolean);
  let tier1 = 0;
  let tier2 = 0;
  let tier3 = 0;
  for (const q of sents) {
    const pLen = sentenceLengthPenalty(q.split(/\s+/).filter(Boolean).length);
    if (pLen === 1) tier1++;
    else if (pLen === 2) tier2++;
    else if (pLen === 3) tier3++;
    s += pLen;
  }
  if (tier1 > 0) notes.push('orta-uzun cümle×' + tier1);
  if (tier2 > 0) notes.push('uzun cümle×' + tier2);
  if (tier3 > 0) notes.push('çok uzun cümle×' + tier3);

  if (words.length > 90 && sents.length < 3) {
    s += 2;
    notes.push('tek nefeslik blok');
  }
  const ve = (x.match(/(?<!\p{L})ve(?!\p{L})/gu) || []).length;
  if (ve >= 4) {
    s += ve - 3;
    notes.push('“ve”×' + ve);
  }
  const virgul = (x.match(/,/g) || []).length;
  if (virgul >= 7) {
    s += 1;
    notes.push('virgül yığını×' + virgul);
  }
  // aynı cümle başı iki kez
  const heads = sents.map((q) => q.split(/\s+/).slice(0, 2).join(' ').toLowerCase());
  const dupHead = heads.find((h, k) => heads.indexOf(h) !== k);
  if (dupHead && dupHead.length > 3) {
    s += 2;
    notes.push('tekrar eden cümle başı: ' + dupHead);
  }
  // aynı kelime 4+ kez
  const freq = {};
  for (const w of words) {
    const k = w.toLowerCase().replace(/[^\wçğıöşüâî]/gu, '');
    if (k.length < 5) continue;
    freq[k] = (freq[k] || 0) + 1;
  }
  const worst = Object.entries(freq).filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1])[0];
  if (worst) {
    s += 2;
    notes.push('kelime tekrarı: ' + worst[0] + '×' + worst[1]);
  }
  const calqueRes = detectCalques(x);
  const calqueNotes = calqueRes.matches.map((m) => m.name + (m.count > 1 ? '×' + m.count : ''));
  return {
    key: p + '.' + i,
    page: +p,
    idx: i,
    score: s,
    notes,
    calques: calqueRes.count,
    calqueNotes,
    words: words.length,
    text: x,
  };
}

function evaluateData(data, top = 25) {
  const rows = [];
  for (const [p, arr] of Object.entries(data)) arr.forEach((x, i) => rows.push(score(p, i, x)));

  rows.sort((a, b) => b.score - a.score || b.words - a.words);
  const total = rows.length;
  const flagged = rows.filter((r) => r.score >= 3);
  const sum = rows.reduce((a, r) => a + r.score, 0);
  const avg = total > 0 ? Number((sum / total).toFixed(2)) : 0;
  const calqueRows = rows.filter((r) => r.calques > 0);
  const calques = calqueRows.reduce((a, r) => a + r.calques, 0);
  const calqueKeys = calqueRows.map((r) => r.key);
  return {
    total,
    avg,
    flagged: flagged.length,
    calques,
    calqueRows,
    calqueKeys,
    rows,
    flaggedRows: flagged,
  };
}

if (require.main === module) {
  const TR = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'data/paragraphs_final.json';
  const topArg = process.argv.indexOf('--top');
  const TOP = topArg > -1 ? Number(process.argv[topArg + 1]) : 25;

  const data = JSON.parse(fs.readFileSync(path.resolve(TR), 'utf8'));
  const res = evaluateData(data, TOP);

  console.log('=== ' + path.basename(TR) + ' ===');
  console.log(
    'paragraf:',
    res.total,
    '| ortalama puan:',
    res.avg.toFixed(2),
    '| 3+ puanlı:',
    res.flagged,
    '| calque:',
    res.calques
  );
  const byNote = {};
  for (const r of res.flaggedRows) {
    for (const n of r.notes) {
      const k = n.replace(/×\d+$/, '').replace(/:.*$/, '');
      byNote[k] = (byNote[k] || 0) + 1;
    }
  }
  console.log(
    'iz dağılımı:',
    Object.entries(byNote)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => k + ' ' + v)
      .join(' · ')
  );
  console.log('\n--- en kötü ' + TOP + ' ---');
  for (const r of res.rows.slice(0, TOP)) {
    console.log('s' + r.key + ' [' + r.score + '] ' + r.notes.join(', '));
    console.log('   ' + r.text.slice(0, 200).replace(/\n/g, ' '));
  }

  if (process.argv.includes('--json')) {
    fs.writeFileSync('data/quality_queue.json', JSON.stringify(res.flaggedRows.slice(0, 200), null, 0));
    console.log('\nkuyruk: data/quality_queue.json');
  }
}

module.exports = { SIGNS, CALQUE_SIGNS, detectCalques, sentences, sentenceLengthPenalty, score, evaluateData };
