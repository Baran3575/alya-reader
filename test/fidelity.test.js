// Metne sadakat kapısı: çeviri, kaynak sayfayla yapısal olarak eşleşmeli.
// Ölçüt: scripts/qc/fidelity.js (diyalog, {…}, özel adlar, uzunluk oranı).
const assert = require('assert');
const { analyze, scorePage, PAIRS } = require('../scripts/qc/fidelity.js');

const MIN_AVG = 97; // cilt ortalaması alt sınırı
const MIN_PAGE = 85; // tek sayfa taban puanı
const MIN_RATIO = 0.58; // aglütinatif TR/EN kelime oranı alt sınırı

function collectFidelityProblems(results, opts = {}) {
  const minAvg = opts.minAvg ?? MIN_AVG;
  const minPage = opts.minPage ?? MIN_PAGE;
  const minRatio = opts.minRatio ?? MIN_RATIO;
  const problems = [];

  for (const r of results) {
    const short = r.rows.filter((x) => typeof x.ratio === 'number' && !Number.isNaN(x.ratio) && x.ratio < minRatio);
    const worst = r.rows.slice().sort((a, b) => a.score - b.score)[0];
    if (!opts.silent) {
      console.log(
        `  Cilt ${r.vol}: ort ${r.avg.toFixed(1)} · <70: ${r.low}/${r.rows.length}` +
          (worst ? ` · en düşük s.${worst.page} (${worst.score})` : '')
      );
    }
    if (r.avg < minAvg) problems.push(`Cilt ${r.vol}: ortalama ${r.avg.toFixed(1)} < ${minAvg}`);
    for (const row of r.rows) {
      if (row.score < minPage) problems.push(`C${r.vol} s.${row.page}: puan ${row.score} < ${minPage}`);
      if (row.enDlg > row.trDlg) {
        problems.push(`C${r.vol} s.${row.page}: eksik diyalog tırnağı (EN ${row.enDlg} > TR ${row.trDlg})`);
      }
      if ((row.enRu || 0) > (row.trRu || 0)) {
        problems.push(`C${r.vol} s.${row.page}: eksik Rusça {…} fısıltısı (EN ${row.enRu} > TR ${row.trRu})`);
      }
    }
    for (const row of short) {
      problems.push(`C${r.vol} s.${row.page}: uzunluk oranı ${row.ratio.toFixed(2)} < ${minRatio} (içerik atlanmış)`);
    }
  }

  return problems;
}

function buildSimulatedResults(mode) {
  if (mode === 'empty') {
    const row = {
      page: 1,
      ...scorePage(
        'Masachika walked across the quiet student council room and looked out the window in silence.',
        ''
      ),
    };
    return [{ vol: 'sim', rows: [row], avg: row.score, low: row.score < 70 ? 1 : 0 }];
  }
  if (mode === 'omitted_dialogue') {
    const row = {
      page: 1,
      ...scorePage(
        '“Are you ready, Masachika?” Alisa asked softly as she stood beside the desk.\n\n“Yeah, let’s begin right away,” Masachika answered while picking up the stack of documents from the table.',
        '“Hazır mısın, Masachika?” diye sordu Alisa masanın yanında dururken ve Masachika belgeleri eline aldı.'
      ),
    };
    return [{ vol: 'sim', rows: [row], avg: row.score, low: row.score < 70 ? 1 : 0 }];
  }
  if (mode === 'missing_whisper') {
    const row = {
      page: 1,
      ...scorePage(
        'Alisa leaned closer to Masachika’s ear and murmured softly.\n\n{Thank you, Masachika.}\n\nMasachika blinked in surprise at her sudden Russian whisper.',
        'Alisa, Masachika’nın kulağına doğru eğilip usulca mırıldandı.\n“Teşekkür ederim, Masachika.”\nMasachika onun bu ani Rusça fısıltısı karşısında şaşkınlıkla gözlerini kırpıştırdı.'
      ),
    };
    return [{ vol: 'sim', rows: [row], avg: row.score, low: row.score < 70 ? 1 : 0 }];
  }
  throw new Error(`Bilinmeyen FIDELITY_SIMULATE modu: ${mode}`);
}

if (require.main === module) {
  console.log('Metne sadakat denetimi...');
  const simulateMode = process.env.FIDELITY_SIMULATE;
  const results = [];
  if (simulateMode) {
    results.push(...buildSimulatedResults(simulateMode));
  } else {
    for (const vol of Object.keys(PAIRS)) {
      const res = analyze(vol);
      if (res) results.push(res);
    }
  }

  const problems = collectFidelityProblems(results);
  assert.deepStrictEqual(problems, [], 'sadakat sorunları:\n  ' + problems.join('\n  '));
  console.log('  ✓ Tüm ciltlerde yapısal sadakat eşiklerin üstünde');
}

module.exports = {
  MIN_AVG,
  MIN_PAGE,
  MIN_RATIO,
  collectFidelityProblems,
  buildSimulatedResults,
};
