// Metne sadakat kapısı: çeviri, kaynak sayfayla yapısal olarak eşleşmeli.
// Ölçüt: scripts/qc/fidelity.js (diyalog, {…}, özel adlar, uzunluk oranı).
const assert = require('assert');
const {
  analyze,
  scorePage,
  findSourceAbsentEllipses,
  findUnbackedDuplicateParagraphs,
  findCrossPageSplitIssues,
  PAIRS,
} = require('../scripts/qc/fidelity.js');
const { detectPairMeaningIssues } = require('../scripts/qc/audit_meaning.js');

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
    for (const dup of r.unbackedDuplicates || []) {
      problems.push(
        `C${r.vol} s.${dup.firstKey} == s.${dup.secondKey}: kaynaksız yinelenen paragraf (${dup.text.slice(0, 80)})`
      );
    }
    for (const ell of r.sourceAbsentEllipses || []) {
      problems.push(
        `C${r.vol} s.${ell.key}: kaynaksız üç nokta paragrafı [${ell.kind}] (${ell.text})`
      );
    }
    for (const sp of r.crossPageSplits || []) {
      problems.push(
        `C${r.vol} s.${sp.prevKey} -> s.${sp.nextKey}: sayfalar arası bozuk cümle bölünmesi [${sp.reasons.join(', ')}]`
      );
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
  if (mode === 'unbacked_duplicate') {
    const src = {
      pages: [
        {
          page: 174,
          text: [
            'Even knowing that, it would be cruel to blame Takeshi.',
            'Ah~... Alya is starting to get irritated...',
            'Seeing Alisa’s eyebrow twitch, Masachika decided to step in.',
            'But then, Takeshi would become more and more demoralized... Well, it’s better that I don’t say it out loud. It can’t be helped.',
          ].join('\n\n'),
        },
      ],
    };
    const tr = {
      '174': [
        'Bunu bilse bile Takeshi’yi suçlamak acımasızlık olurdu.',
        'Ah~… Alya sinirlenmeye başlıyor…',
        'Alisa’nın kaşının seğirdiğini gören Masachika araya girmeye karar verdi.',
        'Ah~… Alya sinirlenmeye başlıyor…',
      ],
    };
    const unbackedDuplicates = findUnbackedDuplicateParagraphs(src, tr);
    const row = { page: 174, ...scorePage(src.pages[0].text, tr['174'].join('\n')) };
    return [{ vol: 'sim', rows: [row], avg: row.score, low: 0, unbackedDuplicates }];
  }
  if (mode === 'excess_ellipsis') {
    const src = {
      pages: [
        {
          page: 72,
          text: [
            'Even while silently moving his pen over the paper, Masachika felt a strange pressure from across the table.',
            '“Are you really going to finish this by just studying alone?”',
          ].join('\n\n'),
        },
      ],
    };
    const tr = {
      '72': [
        'Kalemini kâğıt üzerinde sessizce gezdirirken bile Masachika masanın karşısından tuhaf bir baskı hissediyordu.',
        '…',
        '“Bunu gerçekten tek başına çalışarak mı bitireceksin?”',
        '“……”',
      ],
    };
    const sourceAbsentEllipses = findSourceAbsentEllipses(src, tr);
    const row = { page: 72, ...scorePage(src.pages[0].text, tr['72'].join('\n')) };
    return [{ vol: 'sim', rows: [row], avg: row.score, low: 0, sourceAbsentEllipses }];
  }
  if (mode === 'cross_page_split') {
    const src = {
      pages: [
        {
          page: 123,
          text: '“But, we’re all friends, right? Don’t you think it’s okay to assert what',
        },
        {
          page: 124,
          text: 'you want to do? After all, there’s just me here right now, right?”',
        },
      ],
    };
    const tr = {
      '123': [
        '“Ama hepimiz arkadaşız, değil mi? Kendini ifade etmende sakınca yok.”',
      ],
      '124': [
        '(Yapmak ister misin? Sonuçta şu anda burada bir tek ben varım, değil mi?)',
      ],
    };
    const crossPageSplits = findCrossPageSplitIssues(src, tr);
    const row = { page: 123, ...scorePage(src.pages[0].text, tr['123'].join('\n')) };
    return [{ vol: 'sim', rows: [row], avg: row.score, low: 0, crossPageSplits }];
  }
  throw new Error(`Bilinmeyen FIDELITY_SIMULATE modu: ${mode}`);
}

function runDuplicateDetectorUnitTests() {
  // 1. Cilt 5 Bölüm 8 s.174 regresyonu: aynı sayfada kaynaksız yinelenen iç monolog yakalanmalı
  const v5p174Source = {
    pages: [
      {
        page: 174,
        text: [
          'Even knowing that, it would be harsh to blame him. Just having Alisa stand next to him was enough to throw him off balance.',
          'Ah~... Alya’s starting to get annoyed...',
          'Seeing Alisa’s brows furrow slightly every time the song stopped, Masachika thought about stepping in to calm things down.',
          'But then, Takeshi would become more and more demoralized... Well, it’s better that I don’t say it out loud. It can’t be helped.',
          'Just as Masachika made up his mind, Alisa spoke first.',
        ].join('\n\n'),
      },
    ],
  };
  const v5p174CorruptedTr = {
    '174': [
      'Bunu bilse bile onu suçlamak acımasızlık olurdu. Alisa’nın yanında durması bile onun dengesini bozmaya yeterdi.',
      'Ah~… Alya sinirlenmeye başlıyor…',
      'Şarkı her durduğunda Alisa’nın kaşlarının hafifçe çatıldığını gören Masachika ortamı yatıştırmak için araya girmeyi düşündü.',
      'Ah~… Alya sinirlenmeye başlıyor…',
      'Tam Masachika kararını vermişti ki Alisa ondan önce konuştu.',
    ],
  };
  const samePageDups = findUnbackedDuplicateParagraphs(v5p174Source, v5p174CorruptedTr);
  assert.strictEqual(samePageDups.length, 1, 'C5 s.174 kaynaksız yinelenen paragraf yakalanmalıydı');
  assert.strictEqual(samePageDups[0].firstKey, '174.1');
  assert.strictEqual(samePageDups[0].secondKey, '174.3');

  const simProblems = collectFidelityProblems(buildSimulatedResults('unbacked_duplicate'), { silent: true });
  assert.ok(
    simProblems.some((p) => p.includes('174.1 == s.174.3')),
    'collectFidelityProblems kaynaksız yinelenen paragrafı raporlamalı'
  );

  // 2. Komşu sayfalar arasında (|pB - pA| <= 2) kaynaksız yinelenen paragraf yakalanmalı
  const crossPageSource = {
    pages: [
      { page: 10, text: 'Masachika closed his notebook quietly.\n\n“Let’s head home before it gets dark.”' },
      { page: 11, text: 'Alisa nodded slightly and picked up her school bag from the chair.' },
    ],
  };
  const crossPageTr = {
    '10': ['Masachika defterini sessizce kapattı.', '“Hava kararmadan eve dönelim.”'],
    '11': ['“Hava kararmadan eve dönelim.”', 'Alisa hafifçe başını sallayıp çantasını sandalyeden aldı.'],
  };
  const crossDups = findUnbackedDuplicateParagraphs(crossPageSource, crossPageTr);
  assert.strictEqual(crossDups.length, 1, 'Komşu sayfadaki kaynaksız yinelenen paragraf yakalanmalıydı');
  assert.strictEqual(crossDups[0].firstKey, '10.1');
  assert.strictEqual(crossDups[0].secondKey, '11.0');

  // 3. İngilizce kaynakta gerçekten tekrarlanan replik veya nakarat yanlış pozitif üretmemeli
  const backedSource = {
    pages: [
      {
        page: 20,
        text: [
          '“Wait a second, wait a second!” Takeshi shouted hurriedly.',
          'Masachika sighed deeply and shook his head.',
          '“Wait a second, wait a second!” Takeshi shouted again from across the room.',
        ].join('\n\n'),
      },
    ],
  };
  const backedTr = {
    '20': [
      '“Bir saniye bekle, bir saniye bekle!” diye telaşla bağırdı Takeshi.',
      'Masachika derin bir iç çekip başını iki yana salladı.',
      '“Bir saniye bekle, bir saniye bekle!”',
    ],
  };
  assert.deepStrictEqual(
    findUnbackedDuplicateParagraphs(backedSource, backedTr),
    [],
    'Kaynakta karşılığı olan tekrar yanlış pozitif sayılmamalı'
  );
}

function runEllipsisDetectorUnitTests() {
  // 1. Kaynaksız yalın ve tırnaklı üç nokta paragrafları yakalanmalı
  const src = {
    pages: [
      {
        page: 72,
        text: 'Masachika looked across the table.\n\n“Are you studying alone?”',
      },
    ],
  };
  const trBad = {
    '72': [
      'Masachika masanın karşısına baktı.',
      '…',
      '“Tek başına mı çalışıyorsun?”',
      '“……”',
    ],
  };
  const hits = findSourceAbsentEllipses(src, trBad);
  assert.strictEqual(hits.length, 2, 'Hem yalın hem tırnaklı kaynaksız üç nokta yakalanmalı');
  assert.strictEqual(hits[0].key, '72.1');
  assert.strictEqual(hits[0].kind, 'bare');
  assert.strictEqual(hits[1].key, '72.3');
  assert.strictEqual(hits[1].kind, 'quoted');

  const scored = scorePage(src.pages[0].text, trBad['72'].join('\n'));
  assert.strictEqual(scored.excessEll, 2, 'scorePage excessEll=2 raporlamalı');
  assert.ok(scored.score < 100, 'scorePage kaynaksız üç nokta için puan düşürmeli');

  const simProblems = collectFidelityProblems(buildSimulatedResults('excess_ellipsis'), { silent: true });
  assert.ok(
    simProblems.some((p) => p.includes('kaynaksız üç nokta paragrafı [bare]')),
    'collectFidelityProblems kaynaksız yalın üç noktayı raporlamalı'
  );
  assert.ok(
    simProblems.some((p) => p.includes('kaynaksız üç nokta paragrafı [quoted]')),
    'collectFidelityProblems kaynaksız tırnaklı üç noktayı raporlamalı'
  );

  // 2. Kaynakta karşılığı olan yalın (C10 s.50) ve tırnaklı (C10 s.101) üç noktalar yanlış pozitif üretmemeli
  const backedSrc = {
    pages: [
      { page: 50, text: 'This time, I’ll…\n…\n…\nThe clock signaled.' },
      { page: 101, text: '“……” Masachika quietly watched Ayano as she lowered her head.' },
    ],
  };
  const backedTr = {
    '50': ['Bu kez…', '…', '…', 'Saat çaldı.'],
    '101': ['“……”', 'Masachika başını eğen Ayano’yu sessizce izledi.'],
  };
  assert.deepStrictEqual(
    findSourceAbsentEllipses(backedSrc, backedTr),
    [],
    'Kaynakta karşılığı olan üç noktalar yanlış pozitif sayılmamalı'
  );
}

function runCalqueDetectorUnitTests() {
  const truePositives = [
    [
      'Masachika let out a wry smile and looked away.',
      'Masachika alaycı bir gülümsemeyle başını çevirdi.',
      'wry-smile-calque',
    ],
    [
      'Alisa smiled wryly at his remark.',
      'Alisa onun sözüne alaycı gülümsedi.',
      'wry-smile-calque',
    ],
    [
      'Turning back to Alisa, who widened her eyes, Masachika told her without hesitation.',
      'Gözlerini genişleten Alisa’ya dönen Masachika, tereddüt etmeden ona anlattı.',
      'eyes-widened-calque',
    ],
    [
      'Alisa’s eyes widened at those words.',
      'Alisa’nın gözleri bu sözler üzerine genişledi.',
      'eyes-widened-calque',
    ],
    [
      'Having said that, he turned on his heel and called out to Touya.',
      'Bunu söyledikten sonra topuklarının üzerinde döndü ve Touya’ya seslendi.',
      'turned-on-heel-calque',
    ],
    [
      '“Quite right, the class chair has a different look……!”',
      '“Çok doğru, sınıf sandalyesinin farklı bir görünümü var……!”',
      'class-chair-polysemy',
    ],
    [
      'Sloppy, frequently has bed hair, and never acts like a gentleman!',
      'Özensiz, sık sık yatakta kılları var ve hiç centilmence davranmıyor!',
      'bed-hair-calque',
    ],
    [
      'A terrible fear ran down his spine, and he let out a spasmodic cry without realizing it.',
      'Omurgasından aşağıya korkunç bir korku indi ve istem dışı spazmodik bir çığlık attı.',
      'without-realizing-calque',
    ],
  ];
  for (const [enCase, trCase, expectedKind] of truePositives) {
    const found = detectPairMeaningIssues(enCase, trCase);
    assert.ok(
      found.some((x) => x.kind === expectedKind),
      `Expected ${expectedKind} for EN="${enCase}" / TR="${trCase}", got ${JSON.stringify(found)}`
    );
  }

  const validExclusions = [
    // Natural Turkish translations for all six patterns
    ['Masachika let out a wry smile and looked away.', 'Masachika buruk bir gülümsemeyle başını çevirdi.'],
    ['Alisa’s eyes widened at those words.', 'Alisa’nın gözleri bu sözler üzerine iri iri açıldı.'],
    ['Having said that, he turned on his heel and called out to Touya.', 'Bunu söyledikten sonra arkasını döndü ve Touya’ya seslendi.'],
    ['“Quite right, the class chair has a different look……!”', '“Çok doğru, sınıf başkanının farklı bir görünümü var……!”'],
    ['Sloppy, frequently has bed hair, and never acts like a gentleman!', 'Özensiz, sık sık dağınık uyku saçı oluyor ve hiç centilmence davranmıyor!'],
    ['He let out a spasmodic cry without realizing it.', 'Farkına varmadan spazmodik bir çığlık attı.'],
    // Context exclusions where English source does not trigger the calque rule
    ['She flashed a sarcastic smile at him.', 'Ona alaycı bir gülümseme fırlattı.'],
    ['The path widened before their eyes.', 'Yol gözlerinin önünde genişledi.'],
    ['She placed her bag on the classroom chair.', 'Çantasını sınıf sandalyesinin üzerine bıraktı.'],
    ['He flinched involuntarily when the door slammed.', 'Kapı çarpınca istem dışı irkildi.'],
    [
      'He flinched involuntarily, without realizing she was watching.',
      'Onun izlediğini fark etmeden istem dışı irkildi.',
    ],
  ];
  for (const [enClean, trClean] of validExclusions) {
    assert.deepStrictEqual(
      detectPairMeaningIssues(enClean, trClean),
      [],
      `Valid exclusion or clean translation must not be flagged: "${trClean}"`
    );
  }
}

function runCrossPageSplitDetectorUnitTests() {
  // 1. Konuşma diyaloğunun sonraki sayfada parantez içi düşünceye dönüşmesi yakalanmalı
  const dlgThoughtSrc = {
    pages: [
      {
        page: 123,
        text: '“Don’t you think it’s okay for you to express yourself more actively, and assert what',
      },
      {
        page: 124,
        text: 'you want to do? After all, there’s just me here right now, right? I’ll support you.”',
      },
    ],
  };
  const dlgThoughtTr = {
    '123': ['“Kendini daha aktif ifade etmenin ve ne istediğini söylemenin sorun olmadığını düşünmüyor musun?”'],
    '124': ['(Yapmak ister misin? Sonuçta burada yalnızca ben varım, değil mi? Seni destekleyeceğim.)'],
  };
  const thoughtHits = findCrossPageSplitIssues(dlgThoughtSrc, dlgThoughtTr);
  assert.strictEqual(thoughtHits.length, 1, 'Diyalog->düşünce dönüşümü yakalanmalı');
  assert.strictEqual(thoughtHits[0].boundaryKey, '123.0->124.0');
  assert.ok(thoughtHits[0].reasons.includes('dialogue-to-thought'));

  const simProblems = collectFidelityProblems(buildSimulatedResults('cross_page_split'), { silent: true });
  assert.ok(
    simProblems.some((p) => p.includes('123.0 -> s.124.0') && p.includes('dialogue-to-thought')),
    'collectFidelityProblems sayfalar arası bozuk bölünmeyi raporlamalı'
  );

  // 2. Sonraki sayfada düşen diyalog tırnağı ve bozuk açılış tırnağı yakalanmalı
  const droppedQuoteSrc = {
    pages: [
      {
        page: 112,
        text: '“He acts as if nothing has changed on the surface, but he actually looks quite worn',
      },
      {
        page: 113,
        text: 'out. He’s always been someone who cared deeply about his friends more than anyone else.”',
      },
    ],
  };
  const droppedQuoteTr = {
    '112': ['“Görünüşte hiçbir şey değişmemiş gibi davranıyor ama aslında oldukça yıpranmış görünüyor.”'],
    '113': ['O her zaman arkadaşlarına herkesten daha çok önem veren biri olmuştur.'],
  };
  const dropHits = findCrossPageSplitIssues(droppedQuoteSrc, droppedQuoteTr);
  assert.strictEqual(dropHits.length, 1, 'Düşen diyalog tırnağı yakalanmalı');
  assert.ok(dropHits[0].reasons.includes('dialogue-dropped-quote'));

  const garbledQuoteSrc = {
    pages: [
      {
        page: 71,
        text: '“It’s kind of hard to say, “I got hooked on the second',
      },
      {
        page: 72,
        text: 'season☆,” to that friend. So I guess I’m anxious about something like that?”',
      },
    ],
  };
  const garbledQuoteTr = {
    '71': ['“‘İkincisine bağımlı oldum’ demek biraz zor.”'],
    '72': ['Sezon☆, “diye o arkadaşıma. Yani sanırım böyle bir şeyden endişeleniyorum?”'],
  };
  const garbledHits = findCrossPageSplitIssues(garbledQuoteSrc, garbledQuoteTr);
  assert.strictEqual(garbledHits.length, 1, 'Bozuk açılış tırnağı yakalanmalı');
  assert.ok(garbledHits[0].reasons.includes('dialogue-garbled-quote'));

  // 3. Sarkık virgül, noktasız yarım kapanış, beklenmeyen küçük harf başlangıcı ve ÇN: atlama
  const punctSrc = {
    pages: [
      {
        page: 171,
        text: 'Although the letter stated that there would be no consequences, he wasn’t',
      },
      {
        page: 172,
        text: 'foolish enough to take it at face value. Therefore, he had no such plans.',
      },
      {
        page: 173,
        text: 'However, for them,',
      },
      {
        page: 174,
        text: 'it was not unusual for this level of commotion to occur.',
      },
    ],
  };
  const punctTr = {
    '171': ['Mektupta hiçbir sonuç doğurmayacağı belirtilse de o bunu', 'ÇN: Burada bir dipnot var.'],
    '172': ['ÇN: Sayfa başı dipnotu.', 'göründüğü gibi kabul edecek kadar aptal değildi.'],
    '173': ['Ancak onların gözünde,'],
    '174': ['Bu düzeyde bir kargaşa alışılmadık bir durum değildi.'],
  };
  const punctHits = findCrossPageSplitIssues(punctSrc, punctTr);
  assert.strictEqual(punctHits.length, 2, 'ÇN: notları atlanarak her iki bozuk sınır yakalanmalı');
  assert.strictEqual(punctHits[0].boundaryKey, '171.0->172.1');
  assert.ok(punctHits[0].reasons.includes('incomplete-ending'));
  assert.ok(punctHits[0].reasons.includes('lowercase-start'));
  assert.strictEqual(punctHits[1].boundaryKey, '173.0->174.0');
  assert.ok(punctHits[1].reasons.includes('dangling-comma'));

  // 4. Düzgün onarılmış bölünme ve bilinçli üç nokta devamı yanlış pozitif üretmemeli
  const cleanSrc = {
    pages: [
      {
        page: 10,
        text: '“He acts as if nothing has changed, but he looks worn',
      },
      {
        page: 11,
        text: 'out. He always cared deeply about his friends.”',
      },
      {
        page: 12,
        text: '(What if I let my',
      },
      {
        page: 13,
        text: 'guard down and she suddenly bites me―)',
      },
    ],
  };
  const cleanTr = {
    '10': ['“Hiçbir şey değişmemiş gibi davranıyor ama oldukça yıpranmış görünüyor.”'],
    '11': ['“Arkadaşlarına her zaman herkesten çok önem vermiştir.”'],
    '12': ['(Ya gardımı indirip…)'],
    '13': ['(…o da bir anda beni ısırsa―)'],
  };
  assert.deepStrictEqual(
    findCrossPageSplitIssues(cleanSrc, cleanTr),
    [],
    'Temiz onarılmış sınırlar ve üç noktalı devam yanlış pozitif üretmemeli'
  );
}

if (require.main === module) {
  runDuplicateDetectorUnitTests();
  runEllipsisDetectorUnitTests();
  runCalqueDetectorUnitTests();
  runCrossPageSplitDetectorUnitTests();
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
  runDuplicateDetectorUnitTests,
  runEllipsisDetectorUnitTests,
  runCalqueDetectorUnitTests,
  runCrossPageSplitDetectorUnitTests,
};
