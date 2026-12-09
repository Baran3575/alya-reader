// Argo/sertlik sadakati: kaynak (EN) küfür/argo yoğunluğu ile çevirideki (TR)
// karşılık yoğunluğunu sayfa bazında karşılaştırır. Çeviri yumuşatılmışsa listeler.
// node scripts/qc/argo.js [--vol 4] [--page N] [--md] [--top 12]
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const MAP = {
  '4': ['data/source.json', 'data/paragraphs_final.json'],
  '4.5': ['data45/source.json', 'data45/paragraphs_final.json'],
  '5': ['data5/source.json', 'data5/paragraphs_final.json'],
  '6': ['data6/source.json', 'data6/paragraphs_final.json'],
  '7': ['data7/source.json', 'data7/paragraphs_final.json'],
  '8': ['data8/source.json', 'data8/paragraphs_final.json'],
  '9': ['data9/source.json', 'data9/paragraphs_final.json'],
  '9.5': ['data95/source.json', 'data95/paragraphs_final.json'],
  '10': ['data10/source.json', 'data10/paragraphs_final.json'],
  '11': ['data11/source.json', 'data11/paragraphs_final.json'],
  '12': ['data12/source.json', 'data12/paragraphs_final.json'],
};

// Ağır hakaretler: bunlar yumuşatılırsa kapı düşer.
const EN_HARD = [
  'bastard', 'bastards', 'bitch', 'bitches', 'fuck', 'fucking', 'fucked', 'motherfucker',
  'cunt', 'asshole', 'dick', 'dumbass', 'prick', 'slut', 'sluts', 'whore',
  'son of a bitch', 'jackass',
];
// Hafif küfür/argo: rapor edilir, kapıyı düşürmez (crap -> "hay aksi" doğaldır).
const EN_MILD = ['shit', 'shitty', 'bullshit', 'crap', 'piss', 'damn', 'damned', 'hell'];
const EN_STRONG = EN_HARD.concat(EN_MILD);
// Yumuşatılmaya açık hakaretler ("brat" / "punk" -> "velet" / "serseri" yapılmamalıdır).
const EN_SOFTENABLE_INSULTS = ['brat', 'brats', 'punk', 'punks'];
// Hafif küfür için kabul edilen doğal karşılıklar ("Like hell" / "No way in hell" için doğal ret kalıpları dahil; düz "cehennem" kalkesi hariçtir).
const TR_MILD = [
  'saçmalık', 'saçma', 'hay aksi', 'tüh', 'zırva', 'palavra', 'berbat', 'boş laf', 'edebiyat',
  'ne münasebet', 'hadi oradan', 'çok beklersin', 'yok daha neler', 'ne gezer', 'asla olmaz', 'hayatta olmaz',
];
const TR_STRONG = [
  'piç', 'orospu', 'sürtük', 'kaltak', 'şıllık', 'fahişe', 'kahpe', 'şerefsiz',
  'sik', 'siktir', 'sikeyim', 'siktiğimin', 'sikindirik', 'sikik', 'amına', 'amk', 'bok', 'boktan', 'boku',
  'göt', 'götveren', 'yavşak', 'pislik', 'dallama', 'gerizekalı', 'embesil', 'aptal', 'salak',
  'hıyar', 'dingil', 'angut', 'manyak', 'sapık', 'azgın', 'rezil', 'alçak', 'aşağılık',
  'lanet', 'kahretsin', 'sikerim', 'pezevenk', 'kaltağın',
  'lan', 'ulan', 'sıçtık', 'sıçtım', 'zırva', 'palavra',
  'kahrolası', 'lanet olası', 'siktiriboktan', 'sahtekâr', 'düpedüz',
  'düzenbaz', 'adi', 'bela',
];
const SARCASTIC_HELL_EN_RE =
  /(?<!\p{L})(?:like\s+hell|no\s+way\s+in\s+hell)(?!\p{L})|(?:^|[“"‘'—–]\s*|[.!?]\s+)the\s+hell\s+(?:i|you|he|she|it|we|they)(?:\s+(?:am|are|is|was|were|will|would|can|could|do|did|does|have|had|shall|should|might|say|care|won[’']t)|[’'](?:m|re|s|ll|d|ve))(?!\p{L})/iu;
const LITERAL_HELL_CALQUE_TR_RE = /(?<!\p{L})cehennem(?:\s+gibi|de\s+olamaz|de\s+yok|\s+yok)(?!\p{L})/iu;
// Sıfır tolerans yumuşatma kelimeleri ("velet" / "serseri" yasaktır).
const TR_FORBIDDEN_SOFTENERS = ['velet', 'serseri'];
// Yumuşatma işaretleri: argo yerine geçmiş zayıf sözcükler.
const TR_WEAK = [
  'velet', 'yaramaz', 'haylaz', 'afacan', 'yumurcak', 'şımarık', 'edepsiz',
  'terbiyesiz', 'utanmaz', 'arsız', 'densiz', 'küstah', 'serseri', 'çapkın',
  'zampara', 'kaba', 'saygısız', 'ahlaksız', 'kötü adam', 'kötü çocuk',
];

// Dini ünlem ve deyim denetimi:
// 1) "Allah" ve İslami deyimler tüm ciltlerde sıfır toleransla yasaktır.
const ALLAH_TR_RE =
  /(?<!\p{L})(?:allah\p{L}*|vallah\p{L}*|billah\p{L}*|tallahi|inşallah|maşallah|estağfurullah|bismillah\p{L}*|elhamdülillah|sübhanallah)(?!\p{L})/giu;
// 2) "Tanrı / Tanrım / Aman Tanrım" yalnızca kaynak metinde "oh my" veya "god / goddess / deity" vb. varsa geçerlidir ("good" 2 'o' içerdiğinden dışlanır).
const TANRI_TR_RE = /(?<!\p{L})tanrı\p{L}*(?!\p{L})/giu;
const GOD_WORD_EN = '(?:god|g+o{3,}d+)';
const EN_TANRI_BACKED_RE = new RegExp(
  `(?<!\\p{L})(?:oh,?\\s*m+y+(?:\\s+${GOD_WORD_EN})?|my\\s+${GOD_WORD_EN}|thank\\s+${GOD_WORD_EN}|good\\s+${GOD_WORD_EN}|dear\\s+${GOD_WORD_EN}|for\\s+${GOD_WORD_EN}[’']?s\\s+sake|by\\s+${GOD_WORD_EN}|${GOD_WORD_EN}(?:s|dess|desses|ly|like|send)?|deit(?:y|ies)|divine|almighty|kami(?:-sama)?|lord)(?!\\p{L})`,
  'giu'
);

// Yapay ("çeviri kokan") karşılıklar: kapıyı düşürmez, uyarı verir.
const TR_ARTIFICIAL = ['siktiriboktan', 'sikindirik', 'amına koyayım', 'siktiğimin'];

const { range } = require('./chapters.js');

function unwrapEN(t) {
  return String(t || '')
    .replace(/Page\s+\d+\s*Goldenagato[^\n]*/giu, ' ')
    .replace(/Goldenagato\s*\|\s*mp4directs\.\s*com/giu, ' ')
    .replace(/\n(?!\n)/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

// Türkçe ek alır: sözcük kökü önek olarak eşleşir (hıyar -> hıyarın).
const count = (text, list, stem = false) => {
  let n = 0;
  const hits = [];
  for (const w of list) {
    const re = stem ? new RegExp(`(?<![\\p{L}])${w}`, 'giu') : new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, 'giu');
    const m = String(text || '').match(re);
    if (m) {
      n += m.length;
      hits.push(`${w}×${m.length}`);
    }
  }
  return { n, hits };
};

const dialogues = (t) => String(t || '').match(/“[^”]{1,400}”/gu) || [];

function evaluatePageArgo(en, trText) {
  const enStr = String(en || '');
  const trStr = String(trText || '');
  const enS = count(enStr, EN_STRONG);
  const trS = count(trStr, TR_STRONG, true);
  const trW = count(trStr, TR_WEAK, true);
  const enH = count(enStr, EN_HARD);
  const trM = count(trStr, TR_MILD, true);
  const enInsults = count(enStr, EN_SOFTENABLE_INSULTS);
  const trForbiddenSoft = count(trStr, TR_FORBIDDEN_SOFTENERS, true);
  const hardDef = enH.n ? Math.max(0, enH.n - trS.n) : 0;
  const mildDef = Math.max(0, (enS.n - enH.n) - trS.n - trM.n);
  const hellCalque = SARCASTIC_HELL_EN_RE.test(enStr) && LITERAL_HELL_CALQUE_TR_RE.test(trStr);
  const weakSoftening = trForbiddenSoft.n > 0;
  const allahHits = trStr.match(ALLAH_TR_RE) || [];
  const trTanriHits = trStr.match(TANRI_TR_RE) || [];
  const enTanriHits = enStr.match(EN_TANRI_BACKED_RE) || [];
  const unbackedTanriCount = Math.max(0, trTanriHits.length - enTanriHits.length);
  return {
    enS,
    trS,
    trW,
    enH,
    trM,
    enInsults,
    trForbiddenSoft,
    hardDef,
    mildDef,
    deficit: hardDef + mildDef,
    hellCalque,
    weakSoftening,
    allahCount: allahHits.length,
    allahHits,
    trTanriCount: trTanriHits.length,
    enTanriCount: enTanriHits.length,
    unbackedTanriCount,
  };
}

function detectParagraphArgoIssues(en, tr) {
  const trStr = String(tr || '');
  if (!trStr || /^\s*ÇN\s*:/u.test(trStr)) return [];
  const ev = evaluatePageArgo(en, trStr);
  const issues = [];
  if (ev.hardDef > 0) issues.push('hard-profanity-drop');
  if (ev.hellCalque) issues.push('sarcastic-hell-calque');
  if (ev.weakSoftening) issues.push('weak-insult-softening');
  if (ev.allahCount > 0) issues.push('allah-idiom');
  if (ev.unbackedTanriCount > 0) issues.push('unbacked-tanri');
  return issues;
}

function runArgoCli(cliArgs = process.argv.slice(2)) {
  const only = cliArgs.includes('--vol') ? cliArgs[cliArgs.indexOf('--vol') + 1] : null;
  const pageArg = cliArgs.includes('--page') ? Number(cliArgs[cliArgs.indexOf('--page') + 1]) : null;
  const hasChFlag = cliArgs.includes('--bolum') || cliArgs.includes('--chapter');
  const chIdx = cliArgs.includes('--bolum') ? cliArgs.indexOf('--bolum') : cliArgs.indexOf('--chapter');
  const chArg = hasChFlag ? (cliArgs[chIdx + 1] && !cliArgs[chIdx + 1].startsWith('--') ? cliArgs[chIdx + 1] : '') : null;
  const md = cliArgs.includes('--md');
  const topN = cliArgs.includes('--top') ? Number(cliArgs[cliArgs.indexOf('--top') + 1]) : 12;

  if (only && !MAP[only]) {
    console.error(`✗ Bilinmeyen cilt: ${only}`);
    process.exit(1);
  }

  const rows = [];
  const calqueRows = [];
  const weakSofteningRows = [];
  const allahRows = [];
  const unbackedTanriRows = [];
  for (const [vol, [sf, tf]] of Object.entries(MAP)) {
    if (only && vol !== only) continue;
    const srcPath = path.join(ROOT, sf);
    const trPath = path.join(ROOT, tf);
    if (!fs.existsSync(srcPath) || !fs.existsSync(trPath)) continue;
    const src = JSON.parse(fs.readFileSync(srcPath, 'utf8'));
    const srcArr = Array.isArray(src) ? src : Object.values(src);
    const tr = JSON.parse(fs.readFileSync(trPath, 'utf8'));
    const cr = hasChFlag ? range(vol, chArg) : null;
    if (hasChFlag && !cr) {
      console.error(`✗ Bölüm bulunamadı (Cilt ${vol}): "${chArg}"`);
      process.exit(1);
    }
    const maxPage = Math.max(
      srcArr.length,
      ...Object.keys(tr)
        .map((k) => Number(k))
        .filter((n) => Number.isFinite(n))
    );
    for (let i = 0; i < maxPage; i++) {
      const page = i + 1;
      if (pageArg && page !== pageArg) continue;
      if (cr && (page < cr.from || page > cr.to)) continue;
      const en = unwrapEN(srcArr[i] && srcArr[i].text).replace(/\(TN:[\s\S]*?(?:\)|$)/gu, ' ');
      const arr = tr[String(page)] || [];
      const storyParas = arr.filter((t) => !/^\s*ÇN\s*:/u.test(String(t)));
      if (!en && storyParas.length === 0) continue;
      const trText = storyParas.join('\n');
      const ev = evaluatePageArgo(en, trText);
      if (ev.hellCalque) {
        calqueRows.push({ vol, page, enDlg: dialogues(en), trDlg: dialogues(trText) });
      }
      if (ev.weakSoftening) {
        weakSofteningRows.push({
          vol,
          page,
          hits: ev.trForbiddenSoft.hits.join(' '),
          enHits: ev.enInsults.hits.concat(ev.enH.hits).join(' '),
        });
      }
      if (ev.allahCount > 0) {
        allahRows.push({ vol, page, hits: ev.allahHits.join(', ') });
      }
      if (ev.unbackedTanriCount > 0) {
        unbackedTanriRows.push({
          vol,
          page,
          enTanri: ev.enTanriCount,
          trTanri: ev.trTanriCount,
          excess: ev.unbackedTanriCount,
        });
      }
      if (!ev.enS.n || ev.deficit <= 0) continue;
      rows.push({
        vol,
        page,
        enN: ev.enH.n || ev.enS.n,
        hard: ev.enH.n,
        enHits: (ev.enH.n ? ev.enH.hits : ev.enS.hits).join(' '),
        trN: ev.trS.n,
        trW: ev.trW.hits.join(' '),
        deficit: ev.deficit,
        hardDef: ev.hardDef,
        enDlg: dialogues(en).filter((d) => new RegExp((ev.enH.n ? EN_HARD : EN_STRONG).join('|'), 'iu').test(d)),
        trDlg: dialogues(trText),
      });
    }
  }

  if (pageArg && rows.length === 0) {
    for (const [vol, [sf, tf]] of Object.entries(MAP)) {
      if (only && vol !== only) continue;
      const src = JSON.parse(fs.readFileSync(path.join(ROOT, sf), 'utf8'));
      const srcArr = Array.isArray(src) ? src : Object.values(src);
      const en = unwrapEN(srcArr[pageArg - 1] && srcArr[pageArg - 1].text);
      console.log(`== C${vol} s.${pageArg} ==`);
      console.log('EN argo:', count(en, EN_STRONG).hits.join(' ') || '(yok)');
      dialogues(en).forEach((d) => console.log('  EN| ' + d));
      const tr = JSON.parse(fs.readFileSync(path.join(ROOT, tf), 'utf8'));
      (tr[String(pageArg)] || []).forEach((t, i) => console.log(`  TR${i}| ${t}`));
    }
    return;
  }

  if (pageArg) {
    for (const r of rows) {
      console.log(`== C${r.vol} s.${r.page} · EN argo ${r.enN} (${r.enHits}) · TR sert ${r.trN} ${r.trW ? '· zayıf: ' + r.trW : ''}`);
      r.enDlg.forEach((d) => console.log('  EN| ' + d));
      r.trDlg.forEach((d) => console.log('  TR| ' + d));
    }
    return;
  }

  const total = rows.reduce((a, b) => a + b.deficit, 0);
  const hardCount = rows.filter((r) => r.hardDef > 0).length;
  const hardRows = rows.filter((r) => r.hardDef > 0);
  const artHits = [];
  for (const m of TR_ARTIFICIAL) {
    const re = new RegExp(`(?<![\\p{L}])${m}(?![\\p{L}])`, 'iu');
    for (const [vol, pair] of Object.entries(MAP)) {
      if (only && vol !== only) continue;
      const tr = JSON.parse(fs.readFileSync(path.join(ROOT, pair[1]), 'utf8'));
      for (const [pg, arr] of Object.entries(tr)) {
        const pNum = Number(pg);
        if (hasChFlag) {
          const cr = range(vol, chArg);
          if (cr && (pNum < cr.from || pNum > cr.to)) continue;
        }
        for (const x of arr) if (re.test(String(x))) artHits.push(`C${vol} s.${pg}: ${m}`);
      }
    }
  }
  if (artHits.length) console.warn(`! Yapay küfür uyarısı (${artHits.length}): ${artHits.slice(0, 5).join(' · ')}`);
  if (cliArgs.includes('--check')) {
    if (
      hardRows.length ||
      calqueRows.length ||
      weakSofteningRows.length ||
      allahRows.length ||
      unbackedTanriRows.length
    ) {
      if (hardRows.length) {
        console.error(`✗ Argo sadakati: ${hardRows.length} sayfada ağır hakaret yumuşatılmış`);
        for (const r of hardRows.slice(0, 10)) console.error(`   C${r.vol} s.${r.page} EN ${r.enN} -> TR ${r.trN}`);
      }
      if (calqueRows.length) {
        console.error(`✗ Argo sadakati: ${calqueRows.length} sayfada sarkastik "hell" düz "cehennem" kalkesiyle çevrilmiş`);
        for (const r of calqueRows.slice(0, 10)) console.error(`   C${r.vol} s.${r.page}`);
      }
      if (weakSofteningRows.length) {
        console.error(`✗ Argo sadakati: ${weakSofteningRows.length} sayfada "velet/serseri" yumuşatması bulundu`);
        for (const r of weakSofteningRows.slice(0, 10)) {
          console.error(`   C${r.vol} s.${r.page} (${r.hits})`);
        }
      }
      if (allahRows.length) {
        console.error(`✗ Dini deyim yasağı: ${allahRows.length} sayfada "Allah" / İslami deyim kullanımı bulundu`);
        for (const r of allahRows.slice(0, 10)) console.error(`   C${r.vol} s.${r.page} (${r.hits})`);
      }
      if (unbackedTanriRows.length) {
        console.error(`✗ Kaynağa sadakat: ${unbackedTanriRows.length} sayfada kaynakta karşılığı olmayan "Tanrı/Tanrım" kullanımı bulundu`);
        for (const r of unbackedTanriRows.slice(0, 10)) {
          console.error(`   C${r.vol} s.${r.page} EN ${r.enTanri} -> TR ${r.trTanri}`);
        }
      }
      process.exit(1);
    }
    console.log('✓ Argo sadakati: yumuşatılmış sayfa, Allah kullanımı veya kaynaksız Tanrım eklemesi yok');
    return;
  }
  console.log(`Ağır hakaret açığı: ${hardCount} sayfa · hafif küfür notu: ${rows.length - hardCount} sayfa · toplam eksiklik: ${total}`);
  for (const r of rows.sort((a, b) => b.deficit - a.deficit).slice(0, topN)) {
    console.log(`  C${r.vol} s.${r.page}  EN ${r.enN} (${r.enHits}) -> TR ${r.trN}${r.trW ? ' · zayıf: ' + r.trW : ''}`);
  }

  if (md) {
    const out = ['# Argo / Sertlik Sadakati', '', `Yumuşatılmış sayfa: **${rows.length}** · eksik sertlik: **${total}**`, ''];
    for (const r of rows.sort((a, b) => a.deficit - b.deficit ? b.deficit - a.deficit : 0)) {
      out.push(`## Cilt ${r.vol} · s.${r.page} (EN ${r.enN} → TR ${r.trN})`, '');
      r.enDlg.forEach((d) => out.push('- EN: ' + d));
      r.trDlg.forEach((d) => out.push('- TR: ' + d));
      out.push('');
    }
    fs.writeFileSync(path.join(ROOT, 'docs/argo-review.md'), out.join('\n'));
    console.log('yazıldı: docs/argo-review.md');
  }
}

if (require.main === module) {
  runArgoCli();
}

module.exports = {
  EN_HARD,
  EN_MILD,
  EN_STRONG,
  EN_SOFTENABLE_INSULTS,
  TR_MILD,
  TR_STRONG,
  TR_WEAK,
  TR_FORBIDDEN_SOFTENERS,
  ALLAH_TR_RE,
  TANRI_TR_RE,
  EN_TANRI_BACKED_RE,
  count,
  evaluatePageArgo,
  detectParagraphArgoIssues,
  runArgoCli,
};
