// Kapsamlı İçe Aktarma, Çeviri Hattı, Sunucu ve Cilt 4–12 Bütünlük Testleri
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const { VOLUME_KEYS, VOLUMES, resolveVolume, parseVolumeArg } = require('../scripts/lib/volumes');
const {
  isSkippedSourceUrl,
  normalizeFlipBookUrl,
  parseSearchConfigJs,
  isCreditsOrTocPage,
  detectPageHeading,
  alignMidIllustrationsToBody,
} = require('../scripts/ingest/adapters/fliphtml5');
const { fixLigatures, selectVolumes } = require('../scripts/fix_en_ocr');
const { repairBoundaries } = require('../scripts/fix_boundaries');
const { solveAnubisHash, parseAnubisChallenge } = require('../scripts/ingest/lib/anubis');
const { classifyEpubHeading } = require('../scripts/ingest/adapters/epub11');
const {
  isTranslationInProgress,
  parseChapterHeadingMeta,
  parseSecreftlsBodyFlow,
} = require('../scripts/ingest/adapters/secreftls12');
const { cleanOcrText } = require('../scripts/ingest/adapters/glucosetl95');
const { polish, balanceCurlyQuotes, preservePairedSingleQuotes } = require('../scripts/merge');
const { notes, naturalize } = require('../scripts/naturalize');
const {
  CHARACTER_VOICE_GUIDE,
  FIXED_CHAPTER_TR,
  extractSourceParagraphs,
  extractCleanSourceParagraphs,
  normalizeWhisperBraces,
  normalizeStretchedSlang,
  refineLiteraryTurkish,
  alignParagraphsOnPage,
  isTruncatedEndingParagraph,
  detectPageAlignmentIssues,
  syncVolumePersistence,
  backfillVolume,
  buildLlmMessages,
  buildLlmEditMessages,
  editChunkViaLlm,
} = require('../scripts/translate_llm');
const { score: scoreQuality, sentenceLengthPenalty, evaluateData } = require('../scripts/qc/quality');
const {
  MIN_VOLUME_ILLUSTRATIONS,
  MIN_VOLUME_FRONT_ILLUSTRATIONS,
  MIN_VOLUME_BODY_ILLUSTRATIONS,
  validateVolumeIllustrations,
} = require('../scripts/qc/cli');
const { ART_SEED_PATH, getSeedArtPack, decodeWebpDataUri, isValidWebpBuffer } = require('../scripts/lib/art_seed');
const {
  server: appServer,
  buildBook,
  getBook,
  stripBalancedTranslatorNotes,
  isRuntimeOcrGarbleParagraph,
  isWatermarkPage,
  filterCleanParagraphs,
  isUsableSourcePage,
} = require('../server');

function testVolumeRegistry() {
  console.log('1. Testing shared volume registry (4 through 12)...');
  assert.deepStrictEqual(
    VOLUME_KEYS,
    ['4', '4.5', '5', '6', '7', '8', '9', '9.5', '10', '11', '12'],
    'All 11 volumes must be registered in canonical order'
  );
  assert.strictEqual(resolveVolume('9.5').dataDir, 'data95');
  assert.strictEqual(resolveVolume('9.5').imgPrefix, '/pages95/');
  assert.strictEqual(parseVolumeArg(['--volume', '11']), '11');
  assert.strictEqual(parseVolumeArg(['--vol=9.5']), '9.5');
  assert.ok(!fs.existsSync(path.join(ROOT, 'scripts45')), 'scripts45/ directory must be retired');
  console.log('   ✓ Shared volume registry and scripts45 retirement verified');
}

function testFlipHtml5UrlRules() {
  console.log('2. Testing FlipHTML5/AnyFlip URL normalization & skip guards...');
  assert.strictEqual(
    isSkippedSourceUrl('https://www.scribd.com/document/722853252/Alya-Sometimes-Hides-Her-Feelings-in-Russian-Vol-5'),
    true,
    'Fastly-challenged Scribd URL must be skipped'
  );
  assert.strictEqual(
    isSkippedSourceUrl('https://static.fliphtml5.com/resourceFiles/html5_templates/js/deString.js'),
    true,
    'WASM-encrypted deString.js must be skipped'
  );
  assert.strictEqual(
    normalizeFlipBookUrl('https://fliphtml5.com/utpiy/tlew/Alya_Sometimes_Hides_Her_Feelings_in_Russian%2C_Vol_8/'),
    'https://online.fliphtml5.com/utpiy/tlew/files/search/search_config.js',
    'Vol 8 catalog URL must normalize to online.fliphtml5.com search_config.js'
  );
  assert.strictEqual(
    normalizeFlipBookUrl('https://anyflip.com/bryaq/rmsk/'),
    'https://online.anyflip.com/bryaq/rmsk/files/search/search_config.js',
    'AnyFlip URL must normalize to online.anyflip.com search_config.js'
  );

  const samplePages = parseSearchConfigJs('var textForPages = ["Page 1 &quot;Hello&quot;", "Chapter 1: Test"];');
  assert.deepStrictEqual(samplePages, ['Page 1 "Hello"', 'Chapter 1: Test']);
  console.log('   ✓ FlipHTML5/AnyFlip normalizer and skip guards verified');
}

function testAnubisSolverAndOcrCleanup() {
  console.log('3. Testing Anubis SHA-256 PoW solver and OCR text cleanup...');
  const sampleHtml = '<script id="anubis_challenge" type="application/json">{"rules":{"difficulty":3},"challenge":{"id":"abc","randomData":"deadbeef"}}</script>';
  const parsed = parseAnubisChallenge(sampleHtml);
  assert.strictEqual(parsed.challenge.id, 'abc');
  const solved = solveAnubisHash('deadbeef', 3);
  assert.ok(solved.hash.startsWith('000'), 'PoW hash must meet difficulty prefix');

  const cleaned = cleanOcrText('“Right...2”\n\n“No, | don’t think | am wrong.”\n\n14');
  assert.strictEqual(cleaned[0], '“Right…?”');
  assert.strictEqual(cleaned[1], '“No, I don’t think I am wrong.”');
  assert.strictEqual(cleaned.length, 2, 'Standalone page numbers must be stripped');
  console.log('   ✓ Anubis PoW solver and OCR cleanup verified');
}

function testPostProcessorsAndTranslatorHelpers() {
  console.log('4. Testing post-processing fixes (merge, naturalize, fix_headings, whispers)...');
  const polished = polish('"Sweet..." it\'s Alya\'s whisper...');
  assert.strictEqual(polished, '“Sweet…” it’s Alya’s whisper…');
  assert.ok(!/["']/.test(polished), 'polish() must emit zero straight quotes');

  const balanced = balanceCurlyQuotes('“Unclosed quote example');
  assert.strictEqual((balanced.match(/“/g) || []).length, (balanced.match(/”/g) || []).length);

  const strippedNotes = notes('Masachika iç çekti (TN: Japanese pun here) ve yürüdü (ÇN: kelime oyunu).');
  assert.strictEqual(strippedNotes, 'Masachika iç çekti ve yürüdü.');
  assert.ok(!/TN:|ÇN:/i.test(naturalize('Test (TN: note) cümlesi (ÇN: not).')));
  const preservedCn = naturalize('ÇN: Rusçada “stoykost”, sarsılmaz irade anlamına gelir.');
  assert.ok(preservedCn.startsWith('ÇN:'), 'Standalone ÇN: footnote paragraphs must be preserved by naturalize()');

  // FlipHTML5 fan-translation credits filter & canonical Turkish headings
  assert.strictEqual(
    isCreditsOrTocPage('Glucose Translations\nTranslation & Editing: Fan Translation\nOur discord: https://discord.gg/example\nsolely non-profit'),
    true,
    'Fan translation credit pages must be detected and filtered'
  );
  assert.deepStrictEqual(
    detectPageHeading('Prologue\nEncounter\n“Hey, Alya,” Masachika said as he walked into the student council room.'),
    {
      enLabel: 'Prologue',
      label: 'Önsöz',
      enTitle: 'Encounter',
      consumedLines: 2,
    }
  );
  assert.deepStrictEqual(
    detectPageHeading('Chapter 2\nWait, Did My Cowlick Just\nStand Up?\n“Whoa,” Masachika muttered while staring into the bathroom mirror.'),
    {
      enLabel: 'Chapter 2',
      label: 'Bölüm 2',
      enTitle: 'Wait, Did My Cowlick Just Stand Up?',
      consumedLines: 3,
    }
  );
  assert.deepStrictEqual(
    detectPageHeading('Epilogue\nThe End\nMasachika looked out the window as the autumn breeze drifted past.'),
    {
      enLabel: 'Epilogue',
      label: 'Sonsöz',
      enTitle: 'The End',
      consumedLines: 2,
    }
  );
  assert.deepStrictEqual(detectPageHeading('Afterword\nHello everyone, thank you so much for picking up this volume.'), {
    enLabel: 'Afterword',
    label: 'Yazarın Notu',
    enTitle: 'Afterword',
    consumedLines: 1,
  });

  // fix_en_ocr ligature & --vol selector
  assert.strictEqual(fixLigatures('Public Relations Of icer and dif icult choices'), 'Public Relations Officer and difficult choices');
  assert.deepStrictEqual(selectVolumes(['--vol', '5,6,7']), ['5', '6', '7']);

  // fix_boundaries source-guided orphan fragment repair
  const sampleBoundaryData = {
    '11': ['Sağ işaret parmağını kaydırdı ve kenarını çekti.'],
    '12': ['Elbise. Sonra baştan çıkarıcı bir sesle fısıldadı.'],
  };
  const sampleBoundarySrc = [
    { page: 11, text: 'She slid her finger and pulled the edge of the' },
    { page: 12, text: 'dress. Then she whispered in a seductive voice.' },
  ];
  const boundaryRep = repairBoundaries(sampleBoundaryData, sampleBoundarySrc);
  assert.strictEqual(boundaryRep.fragments.length, 1, 'Orphan fragment across mid-sentence page break must be repaired');
  assert.ok(sampleBoundaryData['11'][0].includes('elbise.'), 'Fragment must attach to previous page');
  assert.strictEqual(sampleBoundaryData['12'][0], 'Sonra baştan çıkarıcı bir sesle fısıldadı.');

  assert.strictEqual(normalizeWhisperBraces('【Milashka...】 (TN: cute)'), '{Milashka...}');
  const refined = refineLiteraryTurkish('"Her zamanki Student Council planını ve herşeyi farketti!" (TN: test)', {
    'Student Council': 'Öğrenci Konseyi',
  });
  assert.ok(!/["']/.test(refined), 'refineLiteraryTurkish must convert straight quotes to curly quotes');
  assert.ok(!/TN:|ÇN:|herşeyi|farketti/i.test(refined), 'refineLiteraryTurkish must strip inline TN notes and fix orthography');
  assert.ok(refined.includes('Öğrenci Konseyi'), 'refineLiteraryTurkish must enforce glossary terms with Unicode boundaries');
  assert.ok(refined.includes('Her zamanki'), 'refineLiteraryTurkish must not blindly replace "her zamanki" with "bildik"');

  // fix_headings.js .deepl-key olmadan çıkış kodu 0 ile çalışmalı
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'fix_headings.js'), '--volume', '5', '--dry'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.ok(out.includes('fix_headings tamamlandı'));
  console.log('   ✓ Post-processor rules and optional .deepl-key verified');
}

async function testSecreftlsPendingHandling() {
  console.log('5. Testing SecreFTLs [Translation In Progress] pending state & footnote-ref unwrapping (Vol 12)...');
  assert.strictEqual(isTranslationInProgress('<p>[Translation In Progress]</p>'), true);
  assert.strictEqual(isTranslationInProgress('<p>Normal translated chapter text.</p>'.repeat(20)), false);
  const partialWithStoryHtml =
    '<p>Alisa stood off to the side like a <span class="footnote-ref fn-1">wallflower.</span></p>' +
    '<p><span class="footnote-ref fn-2">“Holy night? More like holy war!!”</span></p>' +
    '<p>Normal translated chapter story text continuing the scene cleanly.</p>'.repeat(6) +
    '<p>[Translation In Progress]</p>' +
    '<h1><strong>[Translation In Progress]</strong></h1>';
  assert.strictEqual(
    isTranslationInProgress(partialWithStoryHtml),
    false,
    'Chapters with >= 240 chars of story prose plus trailing [Translation In Progress] must not be dropped as pending'
  );
  const parsedItems = await parseSecreftlsBodyFlow({ body: partialWithStoryHtml });
  const parsedTexts = parsedItems.filter((x) => x.type === 'para').map((x) => x.text);
  assert.ok(
    parsedTexts.some((t) => t.includes('wallflower.')),
    'parseSecreftlsBodyFlow must unwrap inline footnote-ref spans and preserve story words'
  );
  assert.ok(
    parsedTexts.some((t) => t.includes('“Holy night? More like holy war!!”')),
    'parseSecreftlsBodyFlow must preserve full-paragraph footnote-ref dialogue lines'
  );
  assert.ok(
    !parsedTexts.some((t) => /Translation\s+In\s+Progress/i.test(t)),
    'parseSecreftlsBodyFlow must strip trailing [Translation In Progress] markers'
  );
  const head = parseChapterHeadingMeta('Chapter 2 - Christmas Eve with Everyone');
  assert.strictEqual(head.label, 'Bölüm 2');
  assert.strictEqual(parseChapterHeadingMeta('Prologue - Our First Dance Together').label, 'Önsöz');
  assert.strictEqual(parseChapterHeadingMeta('Epilogue - Finale').label, 'Sonsöz');
  assert.strictEqual(parseChapterHeadingMeta('Afterword').label, 'Yazarın Notu');

  assert.strictEqual(classifyEpubHeading('Prologue: A United Front', '', 'p1.xhtml').label, 'Önsöz');
  assert.strictEqual(classifyEpubHeading('Epilogue: A Joint Battle', '', 'p2.xhtml').label, 'Sonsöz');
  assert.strictEqual(classifyEpubHeading("Author's Afterword", '', 'p3.xhtml').label, 'Yazarın Notu');
  assert.strictEqual(classifyEpubHeading('Afterword', '', 'p4.xhtml').label, 'Yazarın Notu');
  assert.strictEqual(classifyEpubHeading('Side Story: Cold Heart', '', 'p5.xhtml').label, 'Yan Hikâye');

  assert.strictEqual(FIXED_CHAPTER_TR.Prologue, 'Önsöz');
  assert.strictEqual(FIXED_CHAPTER_TR.Epilogue, 'Sonsöz');
  assert.strictEqual(FIXED_CHAPTER_TR.Afterword, 'Yazarın Notu');

  const v12Chapters = JSON.parse(fs.readFileSync(VOLUMES['12'].titlesFile, 'utf8'));
  const ch2 = v12Chapters.chapters.find((c) => /Bölüm 2/.test(c.label));
  assert.ok(ch2, 'Volume 12 must include Chapter 2 metadata');
  assert.strictEqual(ch2.pending, true, 'Volume 12 Chapter 2 must be marked pending: true');

  const v12Final = JSON.parse(fs.readFileSync(VOLUMES['12'].finalFile, 'utf8'));
  assert.deepStrictEqual(
    v12Final[String(ch2.startPage)],
    [],
    'Pending chapter must have zero invented Turkish story paragraphs'
  );
  console.log('   ✓ Volume 12 Chapter 2 pending state and zero-invention invariant verified');
}

function testAllVolumesCanonicalArtifactsAndServer() {
  console.log('6. Verifying canonical files, illustrations, and server buildBook() for all 11 volumes...');
  for (const k of VOLUME_KEYS) {
    const cfg = VOLUMES[k];
    assert.ok(fs.existsSync(cfg.sourceFile), `Missing source.json for Vol ${k}`);
    assert.ok(fs.existsSync(cfg.finalFile), `Missing paragraphs_final.json for Vol ${k}`);
    assert.ok(fs.existsSync(cfg.titlesFile), `Missing chapters.json for Vol ${k}`);

    const src = JSON.parse(fs.readFileSync(cfg.sourceFile, 'utf8'));
    assert.ok(Array.isArray(src) && src.length > 0, `source.json must be non-empty array for Vol ${k}`);
    assert.ok(typeof src[0].page === 'number' && typeof src[0].img === 'string' && typeof src[0].text === 'string');

    const book = buildBook({
      key: cfg.key,
      dataDir: cfg.dataDir,
      imgPrefix: cfg.imgPrefix,
      volume: cfg.label,
      titlesFile: cfg.titlesFile,
    });
    assert.strictEqual(book.total, src.length, `Book page count mismatch for Vol ${k}`);
    assert.ok(book.chapters.length >= 4, `Expected chapters in Vol ${k}`);

    const artPages = book.pages.filter((p) => p.art);
    const minArt = MIN_VOLUME_ILLUSTRATIONS[k] || 12;
    assert.ok(
      artPages.length >= minArt,
      `Expected >= ${minArt} illustrations for Vol ${k}, got ${artPages.length}`
    );

    // Non-art pages must not carry dangling p.img paths
    for (const p of book.pages) {
      if (!p.art) {
        assert.strictEqual(p.img, null, `Vol ${k} non-art page p.${p.n} must keep img=null, got ${p.img}`);
      }
    }

    if (k === '4' || k === '4.5') {
      const seedPack = getSeedArtPack(k);
      assert.ok(seedPack, `Missing embedded seed pack for Vol ${k}`);
      for (const p of artPages) {
        const pad = String(p.n).padStart(3, '0');
        assert.ok(seedPack[pad], `Missing embedded art entry for Vol ${k} p.${p.n} (${pad})`);
        assert.ok(decodeWebpDataUri(seedPack[pad]), `Invalid embedded WebP data URI for Vol ${k} p.${p.n}`);
        assert.strictEqual(p.img, `${cfg.imgPrefix}${pad}.webp`, `Vol ${k} art page p.${p.n} must expose ${cfg.imgPrefix}${pad}.webp`);
      }
    } else {
      for (const p of artPages) {
        const diskFile = path.join(ROOT, 'public', p.img.replace(/^\/+/, ''));
        assert.ok(fs.existsSync(diskFile), `Missing WebP illustration file on disk: ${diskFile}`);
        assert.ok(isValidWebpBuffer(fs.readFileSync(diskFile)), `Invalid WebP header on disk: ${diskFile}`);
      }
    }

    const qcIllus = validateVolumeIllustrations(k);
    assert.strictEqual(qcIllus.ok, true, `QC illustration gate failed for Vol ${k}: ${JSON.stringify(qcIllus.fails)}`);
  }

  // Non-image / filtered watermark pages in Vol 4 and Vol 4.5 must never be misflagged as art=true
  const b4 = buildBook(VOLUMES['4']);
  const b45 = buildBook(VOLUMES['4.5']);
  for (const nonArtPage of [1, 2, 3, 12]) {
    const pg = b4.pages.find((p) => p.n === nonArtPage);
    assert.strictEqual(pg.art, false, `Vol 4 non-image page p.${nonArtPage} must have art=false`);
    assert.strictEqual(pg.img, null, `Vol 4 non-image page p.${nonArtPage} must have img=null`);
  }
  for (const nonArtPage of [1, 2, 3, 7, 347]) {
    const pg = b45.pages.find((p) => p.n === nonArtPage);
    assert.strictEqual(pg.art, false, `Vol 4.5 non-image/watermark page p.${nonArtPage} must have art=false`);
    assert.strictEqual(pg.img, null, `Vol 4.5 non-image/watermark page p.${nonArtPage} must have img=null`);
  }
  console.log('   ✓ All 11 volumes verified across source.json, chapters.json, seed/WebP assets, QC gate, and server.js');
}

function testVols5To7StructuralAndTocInvariants() {
  console.log('7. Verifying Vols 4.5, 6, 7, 8, 9, and 10 credits cleanup, canonical TOC labels, whispers, and ÇN notes...');
  const expectedEmptyCreditPages = [
    ['4.5', [7, 347]],
    ['6', [6]],
    ['7', [5]],
    ['8', [6]],
    ['9', [7]],
    ['10', [11, 255]],
  ];
  for (const [volKey, creditPages] of expectedEmptyCreditPages) {
    const cfg = VOLUMES[volKey];
    const srcArr = JSON.parse(fs.readFileSync(cfg.sourceFile, 'utf8'));
    const finalObj = JSON.parse(fs.readFileSync(cfg.finalFile, 'utf8'));
    const book = buildBook(cfg);
    for (const pgNum of creditPages) {
      const srcPage = srcArr.find((p) => p.page === pgNum);
      assert.ok(srcPage, `Vol ${volKey} source.json missing page ${pgNum}`);
      assert.strictEqual(srcPage.text, '', `Vol ${volKey} source.json credit page ${pgNum} must have empty text`);
      assert.deepStrictEqual(
        finalObj[String(pgNum)] || [],
        [],
        `Vol ${volKey} paragraphs_final.json credit page ${pgNum} must be empty`
      );
      const bookPage = book.pages.find((p) => p.n === pgNum);
      assert.ok(bookPage, `Vol ${volKey} buildBook() missing page ${pgNum}`);
      assert.deepStrictEqual(bookPage.tr, [], `Vol ${volKey} buildBook() page ${pgNum} must serve empty tr[]`);
      assert.deepStrictEqual(bookPage.en, [], `Vol ${volKey} buildBook() page ${pgNum} must serve empty en[]`);
    }
  }
  const v6Final = JSON.parse(fs.readFileSync(VOLUMES['6'].finalFile, 'utf8'));
  assert.strictEqual(v6Final['233'][0], '◇', 'Vol 6 page 233 must start with scene divider ◇');

  for (const k of ['5', '6', '7', '8', '9', '9.5', '10', '11', '12']) {
    const ch = JSON.parse(fs.readFileSync(VOLUMES[k].titlesFile, 'utf8'));
    assert.strictEqual(
      Object.keys(ch.titles).length,
      ch.chapters.length,
      `Vol ${k} titles{} key count must match chapters[] length`
    );
    for (const item of ch.chapters) {
      assert.ok(!/^(?:Prolog|Epilog|Afterword)$/i.test(item.label), `Vol ${k} TOC label must use Önsöz/Sonsöz/Yazarın Notu: ${item.label}`);
      assert.ok(!/&[a-z]+;/i.test(item.enTitle || ''), `Vol ${k} enTitle must not contain raw HTML entities: ${item.enTitle}`);
      assert.strictEqual(
        ch.titles[String(item.startPage)],
        item.title,
        `Vol ${k} titles["${item.startPage}"] must match chapters[].title`
      );
    }
  }

  const v4Ch = JSON.parse(fs.readFileSync(VOLUMES['4'].titlesFile, 'utf8'));
  const v45Ch = JSON.parse(fs.readFileSync(VOLUMES['4.5'].titlesFile, 'utf8'));
  const v5Ch = JSON.parse(fs.readFileSync(VOLUMES['5'].titlesFile, 'utf8'));
  const v7Ch = JSON.parse(fs.readFileSync(VOLUMES['7'].titlesFile, 'utf8'));
  const v10Ch = JSON.parse(fs.readFileSync(VOLUMES['10'].titlesFile, 'utf8'));
  assert.strictEqual(v4Ch['Chapter 2'], 'Otakular Gerçekten Sinir Bozucu');
  assert.strictEqual(v45Ch['Chapter 3'], 'Ruh Hâli ve İştah');
  assert.strictEqual(v45Ch['Chapter 4'], 'Abi Kompleksi ve Kız Kardeş Kompleksi');
  assert.strictEqual(v45Ch['Chapter 9'], 'Merhametli ve Kibirli');
  assert.strictEqual(v5Ch.titles['33'], 'Rüya Olması Gerçek Olduğu Anlamına Gelmez…');
  assert.strictEqual(v5Ch.titles['102'], 'Rus Dere ya da Kısaca Açığa Çıkan Aşk');
  assert.strictEqual(
    v5Ch.chapters.find((c) => c.startPage === 102).title,
    'Rus Dere ya da Kısaca Açığa Çıkan Aşk'
  );
  assert.strictEqual(v7Ch.titles['242'], 'Süvari Yarışı');
  assert.strictEqual(v10Ch.titles['175'], 'Meryem Ana, Hizmetçi ve Slit-Paisen');

  for (const k of ['5', '6', '7']) {
    const tr = JSON.parse(fs.readFileSync(VOLUMES[k].finalFile, 'utf8'));
    const allParas = Object.values(tr).flat();
    assert.ok(allParas.some((p) => p.startsWith('ÇN: ')), `Vol ${k} must contain standalone ÇN: footnotes`);
    for (const p of allParas) {
      if (p.includes('⋆⋅☆⋅⋆')) assert.strictEqual(p, '⋆⋅☆⋅⋆', `Vol ${k} star divider must be standalone: ${p}`);
      if (p.includes('◇')) assert.strictEqual(p, '◇', `Vol ${k} diamond divider must be standalone: ${p}`);
    }
  }
  console.log('   ✓ Vols 5–7 credits cleanup, TOC labels, standalone dividers, and ÇN footnotes verified');
}

function testFlipIllustrationPositionAlignment() {
  console.log('7. Testing FlipHTML5 position-based illustration alignment (no blind separator shifts)...');
  const activeBody = [
    { kind: 'prose', srcIdx: 10, text: 'Prologue opening scene with Alisa and Masachika talking.', heading: { label: 'Prolog', enTitle: 'Prologue' } },
    { kind: 'empty', srcIdx: 11 }, // Boş bölüm ayırıcı (illüstrasyon yok)
    { kind: 'prose', srcIdx: 12, text: 'Chapter 1 starts here in the student council room.', heading: { label: 'Bölüm 1', enTitle: 'Chapter 1' } },
    { kind: 'empty', srcIdx: 13 }, // Gerçek Bölüm 1 sahne illüstrasyonu (PDF s.14)
    { kind: 'prose', srcIdx: 14, text: 'She smiled mischievously as the shutter clicked behind them.' },
    { kind: 'prose', srcIdx: 15, text: 'Afterword thanks to Momoco-sensei for the wonderful art.', heading: { label: 'Sonsöz', enTitle: 'Afterword' } },
  ];

  // 1) PDF sayfa numarasına (pdfPage) göre eşleştirme + eksik yuva ekleme
  const byPdf = alignMidIllustrationsToBody(activeBody, [
    { buffer: Buffer.from('ch1-art'), pdfPage: 14 },
    { buffer: Buffer.from('afterword-art'), pdfPage: 17 },
  ]);
  // Boş ayırıcı (srcIdx 11) elenmeli, ch1-art Chapter 1 başlangıcından SONRA (index 2), afterword-art en sonda olmalı
  assert.strictEqual(byPdf.length, 6);
  assert.strictEqual(byPdf[0].kind, 'prose');
  assert.strictEqual(byPdf[1].heading.label, 'Bölüm 1', 'Blank separator before Chapter 1 must not receive Chapter 1 art');
  assert.strictEqual(byPdf[2].kind, 'art');
  assert.strictEqual(byPdf[2].buffer.toString(), 'ch1-art');
  assert.strictEqual(byPdf[5].kind, 'art');
  assert.strictEqual(byPdf[5].buffer.toString(), 'afterword-art');

  // 2) EPUB metin çapalarına (prevAnchor / nextAnchor) göre eşleştirme
  const byAnchor = alignMidIllustrationsToBody(activeBody, [
    {
      buffer: Buffer.from('epub-ch1-art'),
      prevAnchor: 'Chapter 1 starts here in the student council room.',
      nextAnchor: 'She smiled mischievously as the shutter clicked behind them.',
    },
  ]);
  assert.strictEqual(byAnchor.length, 5, 'Unmatched empty separator must be omitted');
  assert.strictEqual(byAnchor[1].heading.label, 'Bölüm 1');
  assert.strictEqual(byAnchor[2].kind, 'art');
  assert.strictEqual(byAnchor[2].buffer.toString(), 'epub-ch1-art');
  console.log('   ✓ Position-based PDF page & EPUB anchor matching verified');
}

function testVol5To7BodyIllustrationScanAlignment() {
  console.log('8. Verifying Vol 5, 6, and 7 body illustrations against neighboring PDF scan/*.webp pages...');

  const pyVerify = `
import json, os, sys
from PIL import Image

payload = json.loads(sys.argv[1])

def nvec(im, size=32):
    g = im.convert('L').resize((size, size), Image.Resampling.BILINEAR)
    px = list(g.tobytes())
    mean = sum(px) / len(px)
    var = sum((x - mean) ** 2 for x in px) / len(px)
    std = (var ** 0.5) or 1.0
    return [(x - mean) / std for x in px]

def corr(a, b):
    return sum(x * y for x, y in zip(a, b)) / len(a)

def crop_band(im):
    small = im.resize((96, 144), Image.Resampling.BILINEAR)
    w, h = small.size
    px = small.convert('L').tobytes()
    ys = [y for y in range(h) if sum(1 for v in px[y * w:(y + 1) * w] if v < 245) > w * 0.08]
    xs = [x for x in range(w) if sum(1 for y in range(h) if px[y * w + x] < 245) > h * 0.05]
    if ys and xs and (ys[-1] - ys[0]) > h * 0.20 and (xs[-1] - xs[0]) > w * 0.30:
        return small.crop((xs[0], ys[0], xs[-1] + 1, ys[-1] + 1))
    return small

def pair_score(clean_im, scan_im):
    vc_f, vc_c = nvec(clean_im), nvec(crop_band(clean_im))
    vs_f, vs_c = nvec(scan_im), nvec(crop_band(scan_im))
    best = max(corr(vc_f, vs_f), corr(vc_c, vs_c), corr(vc_f, vs_c))
    if clean_im.width > clean_im.height and scan_im.height > scan_im.width:
        g64 = scan_im.convert('L').resize((64, 96), Image.Resampling.BILINEAR)
        th = round(64 * clean_im.height / clean_im.width)
        if 8 <= th <= 96:
            for y in range(0, 96 - th + 1, 2):
                c = corr(vc_f, nvec(g64.crop((0, y, 64, y + th))))
                if c > best:
                    best = c
    return best

def color_sat(im):
    raw = im.convert('RGB').resize((48, 72), Image.Resampling.BILINEAR).tobytes()
    return sum(max(raw[i], raw[i+1], raw[i+2]) - min(raw[i], raw[i+1], raw[i+2]) for i in range(0, len(raw), 3)) / (len(raw) // 3)

out = {}
for vol, spec in payload.items():
    scan_cache = {}
    def get_scan(pdf_no):
        if pdf_no not in scan_cache:
            scan_cache[pdf_no] = Image.open(os.path.join(spec['scanDir'], f'{pdf_no:03d}.webp')).convert('RGB')
        return scan_cache[pdf_no]

    all_art_pdfs = spec['allArtPdfs']
    cover_im = Image.open(spec['coverPath']).convert('RGB')
    cover_corr = round(pair_score(cover_im, get_scan(1)), 4)
    vol_res = []
    for item in spec['items']:
        cim = Image.open(item['cleanPath']).convert('RGB')
        sat = color_sat(cim)
        # Kendi komşuluk PDF penceresindeki en iyi eşleşme
        win_scores = [(pair_score(cim, get_scan(p)), p) for p in item['windowPdfs']]
        win_scores.sort(reverse=True)
        win_best_corr, win_best_pdf = win_scores[0] if win_scores else (0.0, None)

        # Tüm gövde illüstrasyon PDF sayfaları arasındaki en iyi eşleşme
        global_scores = [(pair_score(cim, get_scan(p)), p) for p in all_art_pdfs]
        global_scores.sort(reverse=True)
        glob_best_corr, glob_best_pdf = global_scores[0]

        vol_res.append({
            'page': item['page'],
            'sat': round(sat, 2),
            'winBestPdf': win_best_pdf,
            'winBestCorr': round(win_best_corr, 4),
            'globBestPdf': glob_best_pdf,
            'globBestCorr': round(glob_best_corr, 4),
        })
    out[vol] = {'coverCorr': cover_corr, 'items': vol_res}

print(json.dumps(out))
`;

  const SCAN_BACKED_VOLS = ['5', '6', '7', '8', '9', '10', '11'];
  const payload = {};
  for (const vol of SCAN_BACKED_VOLS) {
    const cfg = VOLUMES[vol];
    const src = JSON.parse(fs.readFileSync(cfg.sourceFile, 'utf8'));
    const tr = JSON.parse(fs.readFileSync(cfg.finalFile, 'utf8'));
    const chMeta = JSON.parse(fs.readFileSync(cfg.titlesFile, 'utf8'));
    const scanMapObj = JSON.parse(fs.readFileSync(path.join(ROOT, cfg.dataDir, 'scan_map.json'), 'utf8'));
    const scanMap = scanMapObj.map;
    const scanCount = scanMapObj.count;

    assert.strictEqual(scanMap.length, src.length, `Vol ${vol} scan_map length must match source.json length`);

    const book = buildBook({
      dataDir: cfg.dataDir,
      imgPrefix: cfg.imgPrefix,
      volume: cfg.label,
      titlesFile: cfg.titlesFile,
    });

    const firstStoryCh = chMeta.chapters.find((c) => c.label !== 'İllüstrasyonlar');
    const firstBodyPage = firstStoryCh.startPage;

    const volDir = path.join(ROOT, cfg.imgDir);
    const scanDir = path.join(volDir, 'scan');
    const diskWebps = fs
      .readdirSync(volDir)
      .filter((f) => f.endsWith('.webp'))
      .map((f) => Number(f.split('.')[0]))
      .sort((a, b) => a - b);

    // Ön İllüstrasyonlar ve gövde sahne illüstrasyonu alt sınırları (tüm taranmış ciltlerde 5..11)
    const frontWebps = diskWebps.filter((p) => p < firstBodyPage);
    const expectedFrontMin = MIN_VOLUME_FRONT_ILLUSTRATIONS[vol] || 6;
    const expectedBodyCount = MIN_VOLUME_BODY_ILLUSTRATIONS[vol] || 11;
    assert.ok(
      frontWebps.length >= expectedFrontMin,
      `Vol ${vol} must have >= ${expectedFrontMin} front illustrations in İllüstrasyonlar (got ${frontWebps.length})`
    );

    const bodyWebps = diskWebps.filter((p) => p >= firstBodyPage);
    assert.strictEqual(
      bodyWebps.length,
      expectedBodyCount,
      `Vol ${vol} must have all ${expectedBodyCount} body scene illustrations aligned (got ${bodyWebps.length})`
    );

    // Boş ayırıcı sayfalarda (diskte .webp olmayan boş metin yuvalarında) kırık görsel yolu olmamalı
    for (const pg of book.pages) {
      if (pg.n >= firstBodyPage && pg.tr.length === 0 && !bodyWebps.includes(pg.n)) {
        assert.strictEqual(pg.art, false, `Vol ${vol} separator p.${pg.n} must have art=false`);
        assert.strictEqual(pg.img, null, `Vol ${vol} separator p.${pg.n} must have img=null`);
      }
    }

    // Statik v<vol>.json varsa onda da boş ayırıcıların img=null olduğu doğrulanmalı
    const staticBookPath = path.join(ROOT, 'public', 'books', `v${vol}.json`);
    if (fs.existsSync(staticBookPath)) {
      const staticBook = JSON.parse(fs.readFileSync(staticBookPath, 'utf8'));
      for (const pg of staticBook.pages) {
        if (pg.n >= firstBodyPage && pg.tr.length === 0 && !bodyWebps.includes(pg.n)) {
          assert.strictEqual(pg.img, null, `Static v${vol}.json separator p.${pg.n} must keep img=null`);
        }
      }
    }

    const items = [];
    const allArtPdfs = new Set();

    for (const pno of bodyWebps) {
      const idx = pno - 1;
      assert.strictEqual(src[idx].text.trim(), '', `Vol ${vol} body art p.${pno} must sit on an empty source.json slot`);
      assert.strictEqual((tr[String(pno)] || []).length, 0, `Vol ${vol} body art p.${pno} must have 0 TR paragraphs`);

      // Komşu metin sayfalarının PDF aralığını [loPdf, hiPdf] bul
      let loPdf = 1;
      for (let j = idx - 1; j >= firstBodyPage - 1; j--) {
        if (src[j].text.trim().length > 0) {
          loPdf = scanMap[j];
          break;
        }
      }
      let hiPdf = scanCount;
      for (let j = idx + 1; j < src.length; j++) {
        if (src[j].text.trim().length > 0) {
          hiPdf = scanMap[j];
          break;
        }
      }

      const winLo = Math.max(1, Math.min(loPdf, scanMap[idx]));
      const winHi = Math.min(scanCount, Math.max(hiPdf, scanMap[idx]));
      const windowPdfs = [];
      for (let s = winLo; s <= winHi; s++) {
        if (fs.existsSync(path.join(scanDir, `${String(s).padStart(3, '0')}.webp`))) {
          windowPdfs.push(s);
        }
      }

      allArtPdfs.add(scanMap[idx]);
      items.push({
        page: pno,
        cleanPath: path.join(volDir, `${String(pno).padStart(3, '0')}.webp`),
        mappedPdf: scanMap[idx],
        windowPdfs,
      });
    }

    payload[vol] = {
      scanDir,
      coverPath: path.join(volDir, '001.webp'),
      allArtPdfs: [...allArtPdfs].sort((a, b) => a - b),
      items,
    };
  }

  let pyRaw;
  try {
    pyRaw = execFileSync('python3', ['-c', pyVerify, JSON.stringify(payload)], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (e) {
    const err = String((e && (e.stderr || e.message)) || '');
    if (/No module named 'PIL'|No module named 'Pillow'/.test(err)) {
      console.log('   ⚠ Pillow (PIL) yok — piksel korelasyon doğrulaması atlandı (npm i -g pillow değil, pip install Pillow gerekir)');
      return;
    }
    throw e;
  }
  const pyOut = JSON.parse(pyRaw);

  const BW_BODY_VOLS = new Set(['5', '6', '7', '8', '9']);
  for (const vol of SCAN_BACKED_VOLS) {
    assert.ok(
      pyOut[vol].coverCorr >= 0.80,
      `Vol ${vol} 001.webp cover must match its own scan/001.webp (got corr=${pyOut[vol].coverCorr} — wrong volume cover!)`
    );
    for (const r of pyOut[vol].items) {
      if (BW_BODY_VOLS.has(vol)) {
        assert.ok(
          r.sat < 4.0,
          `Vol ${vol} p.${r.page} has color saturation ${r.sat} >= 4.0 (leaked front color kuchie in story body!)`
        );
      }
      assert.ok(
        r.winBestCorr >= 0.92,
        `Vol ${vol} p.${r.page} failed neighborhood PDF scan match: best corr=${r.winBestCorr} (PDF s.${r.winBestPdf})`
      );
      assert.strictEqual(
        r.winBestPdf,
        r.globBestPdf,
        `Vol ${vol} p.${r.page} is in the wrong chapter/slot! Neighborhood best=PDF s.${r.winBestPdf} (${r.winBestCorr}), but matches PDF s.${r.globBestPdf} (${r.globBestCorr})`
      );
    }
  }

  console.log('   ✓ All 76 body illustrations + covers across Vols 5, 6, 7, 8, 9, 10, and 11 match their exact PDF scans (corr >= 0.92)');
}

async function testLlmLiteraryEditorAndExpandedQcScoring() {
  console.log('9. Testing bilingual LLM literary editing pass, Unicode boundaries, and expanded QC scoring...');

  // 1) Zero ASCII \b boundaries and zero EN_RESIDUE_MAP across post-processing and QC scripts
  for (const rel of [
    'scripts/translate_llm.js',
    'scripts/naturalize.js',
    'scripts/fix_style.js',
    'scripts/fix_c5_12_polish.js',
    'scripts/qc/quality.js',
  ]) {
    const srcCode = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!/\\b/.test(srcCode), `${rel} must not use ASCII \\b word boundaries next to Turkish text`);
    assert.ok(!/EN_RESIDUE_MAP/.test(srcCode), `${rel} must not contain blind EN_RESIDUE_MAP token swaps`);
  }

  // 2) Bilingual LLM editing prompt & invariants
  const glossary = { 'Student Council': 'Öğrenci Konseyi' };
  const editMsgs = buildLlmEditMessages(
    ['“Somehow, her voice sounded calm,” Masachika thought. {Miliy...}'],
    ['“Bir biçimde sesi sakin duruyordu,” diye düşündü Masachika. {Miliy…}'],
    { previous: ['Önceki Türkçe paragraf.'], next: ['Sonraki Türkçe paragraf.'] },
    glossary
  );
  assert.strictEqual(editMsgs.length, 2);
  assert.ok(editMsgs[0].content.includes(CHARACTER_VOICE_GUIDE.slice(0, 30)), 'System prompt must embed CHARACTER_VOICE_GUIDE');
  assert.ok(editMsgs[0].content.includes('Öğrenci Konseyi'), 'System prompt must include glossary entries');
  const parsedPayload = JSON.parse(editMsgs[1].content);
  assert.deepStrictEqual(parsedPayload.nearby_turkish_context.previous, ['Önceki Türkçe paragraf.']);
  assert.deepStrictEqual(parsedPayload.nearby_turkish_context.next, ['Sonraki Türkçe paragraf.']);
  assert.strictEqual(parsedPayload.paragraphs_to_edit[0].en.includes('{Miliy...}'), true);

  const editedOk = await editChunkViaLlm(
    ['“Somehow, her voice sounded calm.” {Miliy...}', '', '“Unclosed page-split quote'],
    [
      '“Bir biçimde sesi sakin duruyordu.” {Miliy…}',
      'ÇN: Rusçada “miliy”, tatlım anlamına gelir.',
      '“Sayfa bölünmesinden kalan tek tırnak bir biçimde',
    ],
    { previous: ['Önceki cümle.'], next: ['Sonraki cümle.'] },
    glossary,
    {
      preserveOddQuotesFlags: [false, false, true],
      llmClient: async (_msgs, len) => {
        assert.strictEqual(len, 3);
        return JSON.stringify([
          '"Nedense sesi gayet sakin geliyordu." {Miliy...} (TN: drop me)',
          'Yanlışlıkla bozulmuş dipnot',
          '“Sayfa bölünmesinden kalan tek tırnak nedense',
        ]);
      },
    }
  );
  assert.strictEqual(editedOk[0], '“Nedense sesi gayet sakin geliyordu.” {Miliy…}');
  assert.strictEqual(editedOk[1], 'ÇN: Rusçada “miliy”, tatlım anlamına gelir.', 'Standalone ÇN: footnote must be protected');
  assert.strictEqual((editedOk[2].match(/“/g) || []).length, 1);
  assert.strictEqual((editedOk[2].match(/”/g) || []).length, 0, 'preserveOddQuotesFlags must preserve page-split single quote');

  // Whisper drop safeguard: if LLM strips {…}, fall back to refined original
  const whisperFallback = await editChunkViaLlm(
    ['She whispered {Durak}.'],
    ['Alisa {Durak} diye fısıldadı.'],
    {},
    glossary,
    { llmClient: async () => ['Alisa aptal diye fısıldadı.'] }
  );
  assert.ok(whisperFallback[0].includes('{Durak}'), 'editChunkViaLlm must never lose {…} Russian whisper spans');

  // 3) Expanded calque family & scar scoring in scripts/qc/quality.js
  assert.ok(scoreQuality('0', 0, 'Masachika bir şekilde gülümsedi.').score >= 2, 'bir şekilde must be penalized');
  assert.ok(scoreQuality('0', 0, 'Masachika bir biçimde gülümsedi.').score >= 2, 'bir biçimde must be penalized equally');
  assert.ok(scoreQuality('0', 0, 'Alisa kararlı bir biçimde başını salladı.').score >= 3, '-lı bir biçimde must be penalized');
  assert.ok(scoreQuality('0', 0, 'Kazanma hakkında konuşmak istemiyordu.').score >= 3, '-ma/-me hakkında verbal calque must be penalized');
  assert.ok(scoreQuality('0', 0, 'İş oraya gelince kimse konuşmadı.').score >= 3, 'İş oraya gelince calque must be penalized');
  assert.ok(scoreQuality('0', 0, 'Yuki’nin sesi neşeli duruyordu.').score >= 3, 'Auditory duruyordu misuse must be penalized');
  assert.ok(scoreQuality('0', 0, 'Alisa biraz şaşırmış duruyordu.').score >= 2, 'Participial copula duruyordu must be penalized');
  assert.ok(scoreQuality('0', 0, 'Masachika bildiknden daha sessizdi ve bu bu o olan hataydı.').score >= 4, 'Rewrite scars must be heavily penalized');
  assert.ok(scoreQuality('0', 0, 'Nonoa nedense tuhaf neşeli bir ifadeye sahipti.').score >= 4, 'nedense tuhaf scar must be penalized');
  assert.ok(scoreQuality('0', 0, 'Masachika ironik bir cilveyle gülümsedi.').score >= 4, 'ironik bir cilveyle scar must be penalized');
  assert.ok(scoreQuality('0', 0, 'Alisa kendini tuhaf bir halde tuhaf hissetti.').score >= 4, 'tuhaf bir halde scar must be penalized');
  assert.ok(scoreQuality('0', 0, 'Çok hiç beklenmedik anda sahneye çıktı.').score >= 4, 'çok hiç / beklenmedik anda scars must be penalized');
  assert.ok(scoreQuality('0', 0, 'Maria hiç hiç istifini bozmadan gülümsedi.').score >= 4, 'hiç hiç scar must be penalized');
  assert.ok(scoreQuality('0', 0, 'Sayaka kısa ve kısaca yanıt verdi.').score >= 4, 'kısa ve kısaca scar must be penalized');
  assert.ok(scoreQuality('0', 0, 'Aoi özür dileyerek eğilerek eğildi.').score >= 4, 'eğilerek eğil- scar must be penalized');
  assert.ok(scoreQuality('0', 0, 'Teklifini şaka dolaylı yoldan reddetti.').score >= 4, 'şaka dolaylı yoldan scar must be penalized');
  assert.ok(scoreQuality('0', 0, 'Masachika’nın vücudunu kıvranmasına neden oldu.').score >= 4, 'vücudunu kıvranmasına scar must be penalized');
  assert.ok(scoreQuality('0', 0, 'Az öncekinden bambaşka bir yolla gülümsedi.').score >= 4, 'bambaşka bir yolla scar must be penalized');
  assert.ok(scoreQuality('0', 0, 'Yenilgiyi vakarla mi karşılayacaksın?').score >= 4, 'Back-vowel + mi mismatch must be penalized');
  assert.ok(scoreQuality('0', 0, 'Neredeyse kış olsa da mi?').score >= 4, 'da mi mismatch must be penalized');
  assert.ok(scoreQuality('0', 0, 'Eve erken geldi mı?').score >= 4, 'Front-vowel + mı mismatch must be penalized');

  // Legitimate Turkish constructions must NOT trigger false positives
  assert.strictEqual(scoreQuality('0', 0, 'Ayano kapının yanında sessizce ayakta duruyordu.').score, 0);
  assert.strictEqual(scoreQuality('0', 0, 'Masachika yeni anime hakkında heyecanla konuştu.').score, 0);
  assert.strictEqual(scoreQuality('0', 0, 'Alisa pencereden dışarı bakıp duruyordu.').score, 0);
  assert.strictEqual(scoreQuality('0', 0, 'Başka bir isteğin var mı, yoksa hemen gidelim mi?').score, 0);
  assert.strictEqual(scoreQuality('0', 0, 'SEN DE BAŞKA MI DÜŞÜNÜYORSUN?').score, 0);

  // 4) Graduated sentence length scoring (no 32-word cliff)
  assert.strictEqual(sentenceLengthPenalty(27), 0);
  assert.strictEqual(sentenceLengthPenalty(28), 1);
  assert.strictEqual(sentenceLengthPenalty(31), 1);
  assert.strictEqual(sentenceLengthPenalty(33), 1);
  assert.strictEqual(sentenceLengthPenalty(34), 2);
  assert.strictEqual(sentenceLengthPenalty(39), 2);
  assert.strictEqual(sentenceLengthPenalty(40), 3);

  // 5) Corpus-wide scar & calque acceptance criteria across all 11 volumes
  let birBicimdeCount = 0;
  let birSekildeCount = 0;
  const calqueSignMap = Object.fromEntries(require('../scripts/qc/quality').SIGNS.map(([n, r]) => [n, r]));
  for (const k of VOLUME_KEYS) {
    const book = JSON.parse(fs.readFileSync(VOLUMES[k].finalFile, 'utf8'));
    const qcEval = evaluateData(book);
    assert.ok(qcEval.avg <= 0.11, `Expected Vol ${k} QC avg <= 0.11, got ${qcEval.avg}`);
    for (const [pg, arr] of Object.entries(book)) {
      arr.forEach((p, idx) => {
        const loc = `C${k} ${pg}.${idx}`;
        assert.ok(!/(?<!\p{L})bildiknden(?!\p{L})/gui.test(p), `Zero bildiknden violated at ${loc}`);
        assert.ok(!/(?<!\p{L})bu\s+bu(?!\p{L})/gui.test(p), `Zero "bu bu" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})o\s+olan(?!\p{L})/gui.test(p), `Zero "o olan" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})o\s+olmadığı\p{L}*(?!\p{L})/gui.test(p), `Zero "o olmadığı" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})[iİ]ş\s+oraya\s+gelince(?!\p{L})/gui.test(p), `Zero "iş oraya gelince" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})[nN]edense\s+tuhaf(?!\p{L})/gu.test(p), `Zero "nedense tuhaf" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})[iİ]ronik\s+bir\s+cilveyle(?!\p{L})/gu.test(p), `Zero "ironik bir cilveyle" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})[tT]uhaf\s+bir\s+h[aâ]lde(?!\p{L})/gu.test(p), `Zero "tuhaf bir halde" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})(?:[hH]iç\s+)?(?:[bB]eklenmedik|[uU]mmadık)\s+anda(?!\p{L})/gu.test(p), `Zero "(hiç) beklenmedik/ummadık anda" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})(?:[çÇ]ok|[hH]iç|[tT]amamen)\s+hiç(?!\p{L})/gu.test(p), `Zero "çok/hiç/tamamen hiç" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})[vV]ücudunu\s+kıvranmasına(?!\p{L})/gu.test(p), `Zero "vücudunu kıvranmasına" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})[şŞ]aka\s+dolaylı\s+yoldan(?!\p{L})/gu.test(p), `Zero "şaka dolaylı yoldan" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})[eE]ğilerek\s+eğil\p{L}*(?!\p{L})/gu.test(p), `Zero "eğilerek eğil-" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})[kK]ısa\s+ve\s+kısaca(?!\p{L})/gu.test(p), `Zero "kısa ve kısaca" violated at ${loc}`);
        assert.ok(!/(?<!\p{L})(?:[oO]lmayan|[bB]ambaşka)\s+bir\s+yolla(?!\p{L})/gu.test(p), `Zero "olmayan/bambaşka bir yolla" violated at ${loc}`);
        assert.ok(
          !/(?<!\p{L})(?:\p{L}*[aıouAIOUâÂûÛ]\s+(?:mi|misin|misiniz|miyiz|miyim|miydi|Mİ|MİSİN|MİSİNİZ|MİYİZ|MİYİM|MİYDİ)|\p{L}*[eiöüEİÖÜîÎ]\s+(?:mı|mısın|mısınız|mıyız|mıyım|mıydı|MI|MISIN|MISINIZ|MIYIZ|MIYIM|MIYDI))(?!\p{L})/gu.test(p),
          `Zero vowel-harmony question clitic mismatch violated at ${loc}`
        );
        calqueSignMap['bozuk yeniden yazım izi'].lastIndex = 0;
        assert.ok(!calqueSignMap['bozuk yeniden yazım izi'].test(p), `Zero "bozuk yeniden yazım izi" violated at ${loc}`);
        calqueSignMap['kalıp: -ma/-me hakkında'].lastIndex = 0;
        assert.ok(!calqueSignMap['kalıp: -ma/-me hakkında'].test(p), `Zero "-ma/-me hakkında" violated at ${loc}`);
        birBicimdeCount += (p.match(/(?<!\p{L})bir\s+biçimde(?!\p{L})/gui) || []).length;
        birSekildeCount += (p.match(/(?<!\p{L})bir\s+şekilde(?!\p{L})/gui) || []).length;
      });
    }
  }
  assert.ok(birBicimdeCount < 50, `Expected corpus-wide "bir biçimde" < 50, got ${birBicimdeCount}`);
  assert.ok(birSekildeCount < 50, `Expected corpus-wide "bir şekilde" < 50, got ${birSekildeCount}`);
  console.log(`   ✓ Bilingual LLM editor, graduated QC rules, and corpus invariants verified (bir biçimde=${birBicimdeCount}, bir şekilde=${birSekildeCount})`);
}

async function testOcrWatermarkServerAndAlignmentBackfill() {
  console.log('10. Testing OCR garble/[n]: cleaning, >1,200-char credit filtering, server filtering, and paragraph backfill...');

  // 1) glucosetl95.cleanOcrText: [n]: footnotes, Tesseract garble, scene dividers, corruptions, and fan rant
  const ocrSample = [
    '“Right...2”',
    '“y”',
    '“19”',
    '“ero”',
    '“Look at those kittiesO!”',
    'wh ok',
    'HEMERE TIS SSSSSSSSSSS',
    '(2) 7\\ /= | <> += @^ _§ «»',
    '[1]: Japanese pun explanation that must be stripped before pagination.',
    'If you paid for this translation or clicked ad-link shorteners, do not reupload or resell.',
    'Masachika sighed quietly and closed the door.',
  ].join('\n\n');
  const ocrCleaned = cleanOcrText(ocrSample);
  assert.deepStrictEqual(ocrCleaned, [
    '“Right…?”',
    '“…!”',
    '“!?”',
    '“Eh?”',
    '“Look at those kitties!”',
    '⋆⋅☆⋅⋆',
    'Masachika sighed quietly and closed the door.',
  ]);

  // 2) fliphtml5.isCreditsOrTocPage: >1,200-char fan credit / anti-piracy / doxxing note
  const filler = 'Thank you for reading this fan translation release with commentary and notes. '.repeat(25); // > 1,900 chars
  const longFanCreditPage = `${filler}\nTLed and Edited by: NaCl\nJoin our fandom discord server! Please do not reupload, reprint or resell, and never use ad-link shorteners or doxxing.`;
  assert.ok(longFanCreditPage.length > 1800, 'Sample credit page must exceed legacy 1,200-char cap');
  assert.strictEqual(
    isCreditsOrTocPage(longFanCreditPage),
    true,
    'Fan-credit and anti-piracy pages > 1,200 chars must be detected and filtered'
  );

  // 3) server.js filtering on structured-chapter volumes
  const dirtyParas = [
    '“Günaydın, Masachika-kun.”',
    '[2]: OCR dipnot satırı',
    'Glucose Translations 112',
    '(3) 8\\ /= | <> += @^ garble',
    'ÇN: Meşru çevirmen notu korunmalıdır.',
  ];
  assert.deepStrictEqual(filterCleanParagraphs(dirtyParas), [
    '“Günaydın, Masachika-kun.”',
    'ÇN: Meşru çevirmen notu korunmalıdır.',
  ]);
  assert.strictEqual(
    isUsableSourcePage('TLed and Edited by: NaCl\nsolely non-profit', ['TLed and Edited by: NaCl'], false),
    false,
    'Watermark source page must be marked unusable in structured-chapter volumes'
  );

  // 4) Stretched slang normalization & paragraph alignment / backfill preservation
  assert.strictEqual(normalizeStretchedSlang('Amiriiiite, m’kayyy? Shadaaaap!'), 'Değil mi, tamam? Kes sesini!');
  const splitEllipsis = extractSourceParagraphs('She paused at the doorway.\n... Hmm? Was nobody inside?\n"Hello?"');
  assert.strictEqual(splitEllipsis.length, 3, 'Ellipsis-initial source paragraph must stay separate');
  assert.ok(splitEllipsis[1].startsWith('…') || splitEllipsis[1].startsWith('...'));

  const pageEn = [
    '"Good morning, Masachika-kun."',
    '... Huh? Why is she smiling like that?',
    '"Did something happen on the way to school?"',
    'When Maria tilted her head with astonishment, Masachika slapped his own forehead.',
  ].join('\n\n');
  const incompleteTr = [
    '“Günaydın, Masachika-kun.”',
    'Maria şaşkın bir ifadeyle başını yana eğdiğinde, Masachika elini.',
    'ÇN: Örnek dipnot satırı.',
  ];
  const diag = detectPageAlignmentIssues(pageEn, incompleteTr);
  assert.strictEqual(diag.hasQuoteDeficit, true, 'Must detect omitted dialogue quote');
  assert.strictEqual(diag.hasEllipsisDrop, true, 'Must detect omitted ellipsis paragraph');
  assert.strictEqual(diag.truncatedEnding, true, 'Must detect truncated page-ending paragraph');
  assert.strictEqual(diag.omitted.length, 2, 'Must isolate the exact 2 omitted middle paragraphs');

  const aligned = alignParagraphsOnPage(extractCleanSourceParagraphs(pageEn), incompleteTr.slice(0, 2));
  assert.strictEqual(aligned.omitted.length, 2, 'DP alignment must leave intact anchor paragraphs untouched');

  // 1:3 split and 3:1 merge DP alignment + neighbor context keys (prevEnParas/prevTrParas/nextEnParas/nextTrParas)
  const enOneToThree = [
    '“I mean, it sounded like Ayanono wanted Kuzecchi and you to get along, right, Yukki?” Nonoa nonchalantly explained. “So I went out of my way to make sure the two of you didn’t attend.”',
    '“Then what was with pulling the strings?” Yuki pressed.',
  ];
  const trOneToThree = [
    '“Yani, Ayanono, Kuzecchi ile senin iyi geçinmenizi istiyormuş gibi geldi, değil mi Yukki?”',
    'Nonoa kayıtsızca açıkladı.',
    '“Bu yüzden ikinizin de katılmamanızı özellikle sağladım.”',
    '“O halde ipleri elinde tutmak neydi?” diye bastırdı Yuki.',
  ];
  const aligned13 = alignParagraphsOnPage(enOneToThree, trOneToThree);
  assert.strictEqual(aligned13.omitted.length, 0, '1:3 split must not leave omitted EN paragraphs');
  assert.deepStrictEqual(aligned13.pairs[0].enIndices, [0], '1:3 split must map EN[0] to TR[0,1,2]');
  assert.deepStrictEqual(aligned13.pairs[0].trIndices, [0, 1, 2], '1:3 split must group all 3 split TR paragraphs');

  const enThreeToOne = [
    '“Wait a second!”',
    'Alisa narrowed her eyes.',
    '“What are you talking about?”',
    'Masachika sighed deeply.',
  ];
  const trThreeToOne = [
    '“Bir saniye bekle!” Alisa gözlerini kıstı. “Neden bahsediyorsun sen?”',
    'Masachika derin bir iç çekti.',
  ];
  const aligned31 = alignParagraphsOnPage(enThreeToOne, trThreeToOne);
  assert.strictEqual(aligned31.omitted.length, 0, '3:1 merge must not leave omitted EN paragraphs');
  assert.deepStrictEqual(aligned31.pairs[0].enIndices, [0, 1, 2], '3:1 merge must group all 3 EN paragraphs');
  assert.deepStrictEqual(aligned31.pairs[0].trIndices, [0], '3:1 merge must map EN[0,1,2] to TR[0]');

  const alignedNeighbor = alignParagraphsOnPage(
    ['continued from the previous page without pause.', '“Morning, Masachika-kun.”'],
    ['“Günaydın, Masachika-kun.”'],
    {
      prevEnParas: ['Alisa walked down the hallway and'],
      prevTrParas: ['Alisa koridorda duraksamadan yürümeye devam etti.'],
      nextEnParas: ['Masachika smiled back.'],
      nextTrParas: ['Masachika gülümseyerek karşılık verdi.'],
    }
  );
  assert.strictEqual(alignedNeighbor.coveredByPrev.length, 1, 'prevEnParas/prevTrParas neighbor keys must detect cross-page covered head');
  assert.strictEqual(alignedNeighbor.omitted.length, 0, 'Covered cross-page head must not be reported as omitted');

  // Verify backfillVolume --dry-run respects data/quality/ manual overrides and reports 0 remaining defects on repaired corpus
  const dryBackfillV9 = await backfillVolume('9', { dryRun: true });
  assert.strictEqual(dryBackfillV9.repairedPages.length, 0, 'Repaired Vol 9 must have 0 remaining backfill defects');

  // 5) Confirmed acceptance target pages across Volumes 4, 5, 8, 9, 9.5, and 10
  const v4Final = JSON.parse(fs.readFileSync(VOLUMES['4'].finalFile, 'utf8'));
  const v5Final = JSON.parse(fs.readFileSync(VOLUMES['5'].finalFile, 'utf8'));
  const v8Final = JSON.parse(fs.readFileSync(VOLUMES['8'].finalFile, 'utf8'));
  const v9Final = JSON.parse(fs.readFileSync(VOLUMES['9'].finalFile, 'utf8'));
  const v95Final = JSON.parse(fs.readFileSync(VOLUMES['9.5'].finalFile, 'utf8'));
  const v10Final = JSON.parse(fs.readFileSync(VOLUMES['10'].finalFile, 'utf8'));

  // Vol 9 p.240–242 complete ending & dialogue
  assert.ok(v9Final['240'].length >= 6 && !/o yüzden”$/.test(v9Final['240'].at(-1)), 'Vol 9 p.240 truncation must be repaired');
  assert.ok(v9Final['241'].length >= 5, 'Vol 9 p.241 omitted paragraphs must be restored');
  assert.ok(v9Final['242'].length >= 5, 'Vol 9 p.242 omitted paragraphs must be restored');

  // Vol 5 p.187–188 complete Turkish paragraphs
  assert.ok(v5Final['189'].length >= 10, 'Vol 5 p.189 omitted lines must be restored');
  assert.ok(v5Final['190'].length >= 10, 'Vol 5 p.190 omitted lines must be restored');

  // Vol 4 p.21, p.40, p.142–143 complete Turkish translations
  assert.ok(v4Final['40'].some((p) => p.includes('bahsetmedi ama?')), 'Vol 4 p.40 omitted closing dialogue must be restored');
  assert.ok(!/elini\.$/.test(v4Final['142'].at(-1)), 'Vol 4 p.142 truncated ending must be repaired');
  assert.ok(!/^Kendi alnına\./.test(v4Final['143'][0]), 'Vol 4 p.143 orphan fragment must be repaired');

  // Vol 8/9/10 leaked fan-credit pages emptied & Vol 9.5 OCR-cleaned pages present
  assert.deepStrictEqual(v8Final['6'] || [], [], 'Vol 8 leaked fan-credit page 6 must be empty');
  assert.deepStrictEqual(v9Final['7'] || [], [], 'Vol 9 leaked fan-credit page 7 must be empty');
  assert.deepStrictEqual(v10Final['6'] || [], [], 'Vol 10 leaked fan-credit page 6 must be empty');
  assert.deepStrictEqual(v10Final['7'] || [], [], 'Vol 10 leaked fan-credit page 7 must be empty');
  assert.deepStrictEqual(v10Final['255'] || [], [], 'Vol 10 leaked fan-translator afterword page 255 must be empty');
  assert.deepStrictEqual(v95Final['94'] || [], [], 'Vol 9.5 leaked fan-translator rant page 94 must be empty');
  assert.deepStrictEqual(v95Final['95'] || [], [], 'Vol 9.5 leaked fan-translator rant page 95 must be empty');
  for (const pg of ['13', '71', '87', '93', '111', '112', '119', '143', '151', '164']) {
    assert.ok(Array.isArray(v95Final[pg]) && v95Final[pg].length > 0, `Vol 9.5 p.${pg} must contain clean Turkish paragraphs`);
  }

  // 6) Balanced multiline/nested/cross-page translator notes, tightened garble filters, [n] brackets, kaomoji, and watermark safety
  const v4Book = buildBook(VOLUMES['4']);
  const v45Book = buildBook(VOLUMES['4.5']);
  const v5Book = buildBook(VOLUMES['5']);
  const v12Book = buildBook(VOLUMES['12']);
  const pageOf = (book, n) => book.pages.find((p) => p.n === n);

  // All 9 restored Vol 4 inline-note prose & Cyrillic lines (plus normalized punctuation spacing on p.137 & p.149)
  const expectedVol4Lines = [
    [78, 'Do you have the guts to do something to me?'],
    [110, 'anthropophobia."'],
    [125, '"While on the other hand ... bakki-mekki-bokkii*."'],
    [137, 'water fight that stopped being turn-based. The'],
    [142, '"Ah, but if I do that and become like a seal, I might be saved?"'],
    [149, '"Ааа! Помогии! Она меня ужалила!"'],
    [149, "Not by Maria's motherly aura... but the sea, of course."],
    [198, 'his forehead.'],
    [202, 'just said was a direct denial of the look of love that Maria had shown him.'],
  ];
  for (const [pg, expectedLine] of expectedVol4Lines) {
    const enLines = pageOf(v4Book, pg).en;
    assert.ok(
      enLines.includes(expectedLine),
      `Vol 4 p.${pg} must restore clean prose/Cyrillic line: ${JSON.stringify(expectedLine)} (got: ${JSON.stringify(enLines)})`
    );
  }
  assert.ok(
    !pageOf(v4Book, 132).en.some((l) => l.includes('like that)')),
    'Vol 4 p.131-132 cross-page (TN:) tail must be stripped cleanly'
  );
  assert.ok(
    pageOf(v4Book, 132).en.some((l) => l.startsWith('Five people shouted happily.')),
    'Vol 4 p.132 prose immediately after cross-page (TN:) tail must survive'
  );

  // 0 (TN:) / (T/N:) / (TL Note:) leaks and 0 orphan note tails across all built volumes (and public/books/v*.json when present)
  const knownOrphanSubstrings = [
    'into such a prestigious surrounding)',
    'parents without the “O” part)',
    'English which can directly convey that slang)',
    'a comedy skit or some shit. I tried TLing it as best as I could)',
    'referring to oneself)',
    'predicting what’s she’s thinking)',
    'overwrite the hickey on this neck with her own)',
    'a sound effect or smth?)',
    'like that)',
    'and became a popular tourist hotspot)',
    'going to sting me!)',
    'random gibberish)',
    'as in what she was talking about, not that she loves him)',
    'usually isolates themselves, either voluntarily or involuntarily.)',
    'tradition is also seen in other Asian religions such as Buddhism.)',
    'kimono or yukata)',
    'melted and is leaking out of her nose)',
    'was purely based on a google search).)',
    'hierarchy of formal to informal)',
    'that of fire and wind.)',
    'hairstyle and ends every sentence with “desuwa”.)',
    'surface of the ground.)',
    'I guess you can understand it)',
    'partner in Yuri relationships)',
  ];
  for (const k of VOLUME_KEYS) {
    const built = buildBook(VOLUMES[k]);
    for (const pg of built.pages) {
      for (const ln of pg.en) {
        assert.ok(
          !/(?<!\p{L})(?:TN|T\/N|TL\s*Note)\s*:/iu.test(ln),
          `Vol ${k} p.${pg.n} leaked translator note marker: ${ln}`
        );
        for (const tail of knownOrphanSubstrings) {
          assert.ok(!ln.includes(tail), `Vol ${k} p.${pg.n} leaked orphan (TN:) tail "${tail}": ${ln}`);
        }
      }
    }
    const bundleBookFile = path.join(ROOT, 'public', 'books', `v${k}.json`);
    if (fs.existsSync(bundleBookFile)) {
      const bundled = JSON.parse(fs.readFileSync(bundleBookFile, 'utf8'));
      for (const pg of bundled.pages) {
        for (const ln of pg.en) {
          assert.ok(
            !/(?<!\p{L})(?:TN|T\/N|TL\s*Note)\s*:/iu.test(ln),
            `Bundled v${k}.json p.${pg.n} leaked translator note marker: ${ln}`
          );
          for (const tail of knownOrphanSubstrings) {
            assert.ok(!ln.includes(tail), `Bundled v${k}.json p.${pg.n} leaked orphan (TN:) tail "${tail}": ${ln}`);
          }
        }
      }
    }
  }

  // Unclosed (TN: cross-page safety: reset after 1 continuation page and at chapter headings
  const tnCarryState = { depth: 0, carryPages: 0 };
  assert.strictEqual(stripBalancedTranslatorNotes('Lead prose. (TN: unclosed note on page 1', tnCarryState, false), 'Lead prose. ');
  assert.strictEqual(tnCarryState.depth, 1);
  assert.strictEqual(stripBalancedTranslatorNotes('Continuation without closing paren on page 2', tnCarryState, false), '');
  assert.strictEqual(tnCarryState.depth, 0, 'Unclosed (TN: depth must reset after one continuation page');
  assert.strictEqual(
    stripBalancedTranslatorNotes('Page 3 prose survives intact.', tnCarryState, false),
    'Page 3 prose survives intact.'
  );

  const tnHeadingState = { depth: 0, carryPages: 0 };
  stripBalancedTranslatorNotes('(TN: unclosed note before chapter boundary', tnHeadingState, false);
  assert.strictEqual(tnHeadingState.depth, 1);
  assert.strictEqual(
    stripBalancedTranslatorNotes('Chapter 5: New Beginning\nOpening paragraph.', tnHeadingState, false),
    'Chapter 5: New Beginning\nOpening paragraph.',
    'Unclosed (TN: depth must reset at chapter headings'
  );

  // All 4 restored wrapped closing-parenthesis thoughts + Vol 4.5 p.69 wrapped "an"
  assert.ok(pageOf(v4Book, 183).en.includes('yosh, I can do it!)'), 'Vol 4 p.183 thought tail must survive');
  assert.ok(
    pageOf(v4Book, 262).en.includes('to be rejected ... No, it was a misunderstanding, though)'),
    'Vol 4 p.262 thought tail must survive'
  );
  assert.ok(pageOf(v45Book, 215).en.includes('of preparing it for me...)'), 'Vol 4.5 p.215 thought tail must survive');
  assert.ok(
    pageOf(v5Book, 115).en.includes('it, it’s probably 130,000 or so.)”'),
    'Vol 5 p.115 whispered thought tail must survive'
  );
  assert.ok(pageOf(v5Book, 97).en.includes('No, no, no, no... “Look at me” ?'), 'Vol 5 p.97 stammer must survive');
  assert.ok(
    pageOf(v5Book, 233).en.some((l) => l.includes('Which number is right in □?')),
    'Vol 5 p.233 number puzzle with □ symbol must survive'
  );
  assert.ok(pageOf(v45Book, 69).en.includes('an'), 'Vol 4.5 p.69 wrapped short word "an" must survive');
  assert.deepStrictEqual(filterCleanParagraphs(['an', 'of', 'as', 'Ve', 'uy']), ['an', 'of', 'as', 'Ve']);

  // Per-page [n]: matching, preserved [n] brackets, math, slashes, and balanced kaomoji
  assert.deepStrictEqual(
    filterCleanParagraphs([
      'Select option [1] or [2] to continue.',
      '1 + 1 = 2',
      '10 / 10',
      '(^_^)',
      'Wait for me! (>_<)',
      '¯\\_(ツ)_/¯',
    ]),
    ['Select option [1] or [2] to continue.', '1 + 1 = 2', '10 / 10', '(^_^)', 'Wait for me! (>_<)', '¯\\_(ツ)_/¯']
  );
  assert.deepStrictEqual(
    filterCleanParagraphs([
      '“Daily routine [1] and option [2].”',
      '[1]: Japanese pun explanation on the same page.',
    ]),
    ['“Daily routine and option [2].”'],
    'Only inline [n] markers with a matching [n]: definition on the same page should be stripped'
  );
  assert.strictEqual(isRuntimeOcrGarbleParagraph('I I : py I 1 I gies)'), true, 'Genuine multi-token OCR garble must still be rejected');
  assert.strictEqual(isRuntimeOcrGarbleParagraph('\\ (% J a I y )'), true, 'Symbol-heavy OCR garble must still be rejected');

  // Multi-signal / anchored watermarks & quoted dialogue protection
  const singleSignalStory = 'The student council bazaar is solely non-profit, Masachika explained calmly to the class.';
  assert.strictEqual(isWatermarkPage(singleSignalStory), false, 'Single unanchored phrase must not flag story page as watermark');
  assert.strictEqual(
    isUsableSourcePage(singleSignalStory, [singleSignalStory], false),
    true,
    'Story page with single unanchored phrase must remain usable'
  );

  const enDialogueRant = '“Stop with that victim mentality bullshit! Don’t emulate the attitude and personality of this chapter’s villain!”';
  const trDialogueRant = '“Böyle mağdur edebiyatı zırvası dinlemek istemiyorum, bölümün anlatıcısının tavrını ve kişiliğini taklit etme!” dedi Alya.';
  assert.strictEqual(isWatermarkPage(enDialogueRant), false, 'Quoted EN dialogue must not trigger page watermark wipe');
  assert.strictEqual(isWatermarkPage(trDialogueRant), false, 'Quoted TR dialogue must not trigger page watermark wipe');
  assert.deepStrictEqual(filterCleanParagraphs([enDialogueRant]), [enDialogueRant], 'Quoted EN dialogue must survive line filter');
  assert.deepStrictEqual(filterCleanParagraphs([trDialogueRant]), [trDialogueRant], 'Quoted TR dialogue must survive line filter');

  // Existing fan-credit filtering on Vol 4.5 p.7 & p.347, ÇN: footnotes, and Vol 12 pending flags remain intact
  assert.deepStrictEqual(pageOf(v45Book, 7).en, [], 'Vol 4.5 p.7 fan-credit page must remain filtered');
  assert.deepStrictEqual(pageOf(v45Book, 7).tr, [], 'Vol 4.5 p.7 fan-credit TR must remain filtered');
  assert.deepStrictEqual(pageOf(v45Book, 347).en, [], 'Vol 4.5 p.347 fan-translator note page must remain filtered');
  assert.deepStrictEqual(pageOf(v45Book, 347).tr, [], 'Vol 4.5 p.347 fan-translator note TR must remain filtered');
  assert.ok(
    v4Book.pages.some((p) => p.tr.some((line) => line.startsWith('ÇN:'))),
    'Standalone ÇN: footnotes must remain intact in buildBook output'
  );
  assert.ok(
    v12Book.pages.some((p) => p.pending === true && p.en.length === 0 && p.tr.length === 0),
    'Volume 12 pending flags and empty pending arrays must remain intact'
  );

  console.log('   ✓ OCR cleaning, balanced (TN:) scanner, garble/bracket/kaomoji rules, dialogue-safe watermarks, and target pages verified');
}

async function testStatefulSourceExtractionNeighborAlignmentAndQuotePreservation() {
  console.log('11. Testing stateful source extraction, neighbor cross-page alignment, single-quote preservation, and persistence sync...');

  // 1) Stateful extractSourceParagraphs: mixed \n\n + \n FlipHTML5 pages, glued dividers, and open (...)/“...”/{...} across wrapped ellipsis lines
  const mixedFlipPage = [
    'Masachika walked slowly down the corridor\nwhile checking his phone.',
    '',
    '“Wait a second...\n...Are you serious right now?”\n(That corner over there was where I always hid...\n...Oh, and that slide was the one we rode together...)\n{Hold on...\n...don’t look at me.}\n◇◇◇◇ “Hah...”\n⋆⋅☆⋅⋆\nHe slumped onto the wooden bench.',
  ].join('\n');
  const extracted = extractSourceParagraphs(mixedFlipPage);
  assert.deepStrictEqual(extracted, [
    'Masachika walked slowly down the corridor while checking his phone.',
    '“Wait a second... ...Are you serious right now?”',
    '(That corner over there was where I always hid... ...Oh, and that slide was the one we rode together...)',
    '{Hold on... ...don’t look at me.}',
    '◇◇◇◇',
    '“Hah...”',
    '⋆⋅☆⋅⋆',
    'He slumped onto the wooden bench.',
  ]);

  // Verify mixed \n\n + \n FlipHTML5 pages (e.g. C5:159, C7:8, C7:10) never collapse to 1 paragraph
  for (const [vk, pno] of [['5', 159], ['7', 8], ['7', 10]]) {
    const srcArr = JSON.parse(fs.readFileSync(VOLUMES[vk].sourceFile, 'utf8'));
    const rawPg = srcArr.find((x) => Number(x.page) === pno);
    const paras = extractCleanSourceParagraphs(rawPg.text);
    assert.ok(paras.length >= 4, `Expected C${vk}:${pno} mixed-newline page to yield >= 4 paragraphs, got ${paras.length}`);
  }

  // 2) Source watermark filtering (C4:3, C4.5:7, C4.5:347 -> 0 false missing paragraphs) & ending heuristics
  const v4Src = JSON.parse(fs.readFileSync(VOLUMES['4'].sourceFile, 'utf8'));
  const v45Src = JSON.parse(fs.readFileSync(VOLUMES['4.5'].sourceFile, 'utf8'));
  assert.deepStrictEqual(extractCleanSourceParagraphs(v4Src.find((x) => x.page === 3).text), [], 'C4:3 watermark must emit 0 paragraphs');
  assert.deepStrictEqual(extractCleanSourceParagraphs(v45Src.find((x) => x.page === 7).text), [], 'C4.5:7 credit page must emit 0 paragraphs');
  assert.deepStrictEqual(extractCleanSourceParagraphs(v45Src.find((x) => x.page === 347).text), [], 'C4.5:347 fan note must emit 0 paragraphs');

  assert.strictEqual(
    isTruncatedEndingParagraph('(Could she really have noticed it?)', '(Gerçekten fark etmiş olabilir mi?)'),
    false,
    'Closing parenthesis ) must be accepted as valid monologue terminal punctuation'
  );
  assert.strictEqual(
    isTruncatedEndingParagraph('He just wanted to rest, that was all.', 'Sadece biraz dinlenmek istiyordu, o kadar.'),
    false,
    'Intact ", o kadar." ending must not be misclassified as truncated'
  );

  // 3) Neighbor-aware cross-page alignment (ignoring trailing ÇN: notes on page - 1)
  const v4Final = JSON.parse(fs.readFileSync(VOLUMES['4'].finalFile, 'utf8'));
  const v45Final = JSON.parse(fs.readFileSync(VOLUMES['4.5'].finalFile, 'utf8'));
  const v11Final = JSON.parse(fs.readFileSync(VOLUMES['11'].finalFile, 'utf8'));

  const p26En = v4Src.find((x) => x.page === 26).text;
  const p27En = v4Src.find((x) => x.page === 27).text;
  assert.ok(v4Final['26'].at(-1).startsWith('ÇN:'), 'C4:26 ends with a standalone ÇN: note');
  const p27Issues = detectPageAlignmentIssues(p27En, v4Final['27'], {
    prevTrParas: v4Final['26'],
    prevEnRawText: p26En,
  });
  assert.strictEqual(
    p27Issues.omitted.some((o) => o.enIndex === 0),
    false,
    'Neighbor-aware alignment must skip C4:26 trailing ÇN: note and recognize C4:27[0] source fragment as covered by C4:26 story tail'
  );

  // Verify C4:273 balanced parentheses, C4:278 standalone ◇◇◇◇ divider, and C11:87 "Bir hayraaan~!" dialogue order
  assert.ok(
    v4Final['273'].some(
      (p) => p.includes('(Şu ilerideki köşe de saklambaç oynarken hep saklandığım yerdi…') && p.endsWith('kaydıraktı…)')
    ),
    'C4:273 inner monologue parentheses must be merged and balanced'
  );
  const idx278 = v4Final['278'].indexOf('◇◇◇◇');
  assert.ok(idx278 !== -1 && v4Final['278'][idx278 + 1] === '“Hah…”', 'C4:278 must separate ◇◇◇◇ and “Hah…”');
  assert.ok(!v11Final['87'].some((p) => p.includes('yelpazeee')), 'C11:87 mistranslated yelpazeee line must be removed');
  assert.deepStrictEqual(v11Final['87'].slice(-4), [
    '“Bir hayraaan~!”',
    '“Ne…?”',
    '“Eveeeet~! Özür dilerim! Dünkü öğrenci kurulunda çok havalıydın; aşırı duygulandım~!”',
    '“Te-teşekkür… ederim?”',
  ]);

  // 4) Context-aware single-quote preservation in merge.js
  assert.strictEqual(
    preservePairedSingleQuotes("“Hayır, ‘N’fu~‘yu bırakalım mı?”"),
    '“Hayır, ‘N’fu~’yu bırakalım mı?”'
  );
  assert.strictEqual(
    preservePairedSingleQuotes("“Uhhh, doğru… ‘Hadi Yuki-san'ı görelim. Pişmanlıklarına bir son ver’ gibi bir şey dedim.”"),
    '“Uhhh, doğru… ‘Hadi Yuki-san’ı görelim. Pişmanlıklarına bir son ver’ gibi bir şey dedim.”'
  );
  assert.strictEqual(
    preservePairedSingleQuotes('“Çünkü ayrılmadan önce Riho, ‘Ben bile…‘ dedi ve ‘özür dile~‘ diye ekledi.”'),
    '“Çünkü ayrılmadan önce Riho, ‘Ben bile…’ dedi ve ‘özür dile~’ diye ekledi.”'
  );
  assert.strictEqual(
    preservePairedSingleQuotes("'90'larda 'Sup, Masachika's ve ol' Elena-senpai'yi ‘Dahi’ Yusho-san'a sorduk."),
    '’90’larda ’Sup, Masachika’s ve ol’ Elena-senpai’yi ‘Dahi’ Yusho-san’a sorduk.'
  );

  // 5) Synchronized override & bilingual persistence + merge.js clean skip on Vols 5–12
  const mergeV5Out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'merge.js'), '--volume', '5'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.ok(mergeV5Out.includes('birleştirme adımı atlandı'), 'merge.js --volume 5 must exit cleanly when bilingual.json is absent');

  assert.ok(!fs.existsSync(path.join(ROOT, 'data', 'quality')), 'data/quality/ shadow override directory must remain retired');
  assert.ok(!fs.existsSync(path.join(ROOT, 'scripts', 'fix_quality.js')), 'scripts/fix_quality.js must remain retired');
  assert.ok(!fs.existsSync(path.join(ROOT, 'scripts', 'apply_tn_notes.js')), 'scripts/apply_tn_notes.js must remain retired');
  const notesCheckOut = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'insert_notes.js'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.ok(notesCheckOut.includes('eksiksiz'), 'scripts/insert_notes.js --check must confirm all ÇN footnotes are intact');

  const rawBi4 = fs.readFileSync(VOLUMES['4'].bilingualFile, 'utf8');
  const rawBi45 = fs.readFileSync(VOLUMES['4.5'].bilingualFile, 'utf8');
  assert.ok(!rawBi4.includes('\n'), 'data/bilingual.json must preserve single-line compact JSON formatting');
  assert.ok(!rawBi45.includes('\n'), 'data45/bilingual.json must preserve single-line compact JSON formatting');

  const bi4 = JSON.parse(rawBi4);
  const bi45 = JSON.parse(rawBi45);
  assert.strictEqual(Object.keys(bi4).length, Object.keys(v4Final).length, 'data/bilingual.json page count must match Vol 4');
  assert.strictEqual(Object.keys(bi45).length, Object.keys(v45Final).length, 'data45/bilingual.json page count must match Vol 4.5');
  assert.ok(!Object.prototype.hasOwnProperty.call(bi4, '3'), 'Deleted watermark page 3 must be absent from data/bilingual.json');
  assert.ok(!Object.prototype.hasOwnProperty.call(bi45, '7'), 'Deleted credit page 7 must be absent from data45/bilingual.json');
  assert.ok(!Object.prototype.hasOwnProperty.call(bi45, '347'), 'Deleted fan note page 347 must be absent from data45/bilingual.json');
  assert.deepStrictEqual(bi4['278'].map((x) => x.d), v4Final['278'], 'data/bilingual.json p.278 must match repaired paragraphs');
  assert.deepStrictEqual(bi45['107'].map((x) => x.d), v45Final['107'], 'data45/bilingual.json p.107 must match repaired paragraphs');

  let distinct4 = 0;
  for (const arr of Object.values(bi4)) for (const item of arr) if (item.g !== item.d) distinct4++;
  let distinct45 = 0;
  for (const arr of Object.values(bi45)) for (const item of arr) if (item.g !== item.d) distinct45++;
  assert.ok(distinct4 >= 2000, `Expected untouched Vol 4 pages to preserve >= 2000 distinct {g, d} pairs, got ${distinct4}`);
  assert.ok(distinct45 >= 2000, `Expected untouched Vol 4.5 pages to preserve >= 2000 distinct {g, d} pairs, got ${distinct45}`);

  // Unit test syncVolumePersistence compact formatting & omitted touchedPageKeys preservation
  const os = require('os');
  const tmpSyncDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-bi-sync-'));
  try {
    const tmpBiPath = path.join(tmpSyncDir, 'bilingual.json');
    const initialBi = {
      '1': [{ g: 'Google çevirisi 1', d: 'DeepL çevirisi 1' }],
      '2': [{ g: 'Google eski', d: 'DeepL eski' }],
      '3': [{ g: 'Silinecek', d: 'Silinecek' }],
    };
    fs.writeFileSync(tmpBiPath, JSON.stringify(initialBi));
    syncVolumePersistence(
      { key: '999', bilingualFile: tmpBiPath },
      {
        '1': ['Cilalanmış metin 1'],
        '2': ['Bölünmüş A', 'Bölünmüş B'],
        '4': ['Yeni sayfa'],
      }
    );
    const syncedRaw = fs.readFileSync(tmpBiPath, 'utf8');
    assert.ok(!syncedRaw.includes('\n'), 'syncVolumePersistence must preserve compact single-line bilingual formatting');
    const syncedObj = JSON.parse(syncedRaw);
    assert.deepStrictEqual(
      syncedObj['1'],
      [{ g: 'Google çevirisi 1', d: 'DeepL çevirisi 1' }],
      'Untouched page with matching paragraph count must keep distinct {g, d} when touchedPageKeys is omitted'
    );
    assert.deepStrictEqual(syncedObj['2'], [
      { g: 'Bölünmüş A', d: 'Bölünmüş A' },
      { g: 'Bölünmüş B', d: 'Bölünmüş B' },
    ]);
    assert.ok(!Object.prototype.hasOwnProperty.call(syncedObj, '3'), 'Removed page must be deleted from bilingual.json');
    assert.deepStrictEqual(syncedObj['4'], [{ g: 'Yeni sayfa', d: 'Yeni sayfa' }]);
  } finally {
    fs.rmSync(tmpSyncDir, { recursive: true, force: true });
  }

  // 6) Verify Vol 4 p.221[0], Vol 4.5 p.126[0], and all repaired boundary pages have zero false [0@0] omissions
  const p220En = v4Src.find((x) => x.page === 220).text;
  const p221En = v4Src.find((x) => x.page === 221).text;
  const p221Issues = detectPageAlignmentIssues(p221En, v4Final['221'], {
    prevTrParas: v4Final['220'],
    nextTrParas: v4Final['222'],
    prevEnRawText: p220En,
    nextEnRawText: v4Src.find((x) => x.page === 222).text,
  });
  assert.strictEqual(p221Issues.omitted.length, 0, 'Vol 4 p.221[0] shifted monologue boundary must not be flagged as omitted');

  const p125En = v45Src.find((x) => x.page === 125).text;
  const p126En = v45Src.find((x) => x.page === 126).text;
  const p126Issues = detectPageAlignmentIssues(p126En, v45Final['126'], {
    prevTrParas: v45Final['125'],
    nextTrParas: v45Final['127'],
    prevEnRawText: p125En,
    nextEnRawText: v45Src.find((x) => x.page === 127).text,
  });
  assert.strictEqual(p126Issues.omitted.length, 0, 'Vol 4.5 p.126[0] covered by p.125[-1] must not be flagged as omitted');

  const dryV4All = await backfillVolume('4', { dryRun: true, includeOverriddenDefects: true });
  const dryV45All = await backfillVolume('4.5', { dryRun: true, includeOverriddenDefects: true });
  assert.ok(!dryV4All.repairedPages.some((r) => r.page === 221), 'backfillVolume Vol 4 must not flag page 221');
  assert.ok(!dryV45All.repairedPages.some((r) => r.page === 126), 'backfillVolume Vol 4.5 must not flag page 126');

  for (const [vk, srcArr, finObj, rep] of [
    ['4', v4Src, v4Final, dryV4All],
    ['4.5', v45Src, v45Final, dryV45All],
  ]) {
    const byP = new Map(srcArr.map((s) => [String(s.page), s]));
    for (const item of rep.repairedPages) {
      const pk = String(item.page);
      const d = detectPageAlignmentIssues(byP.get(pk).text, finObj[pk], {
        prevTrParas: finObj[String(item.page - 1)] || [],
        nextTrParas: finObj[String(item.page + 1)] || [],
        prevEnRawText: (byP.get(String(item.page - 1)) && byP.get(String(item.page - 1)).text) || '',
        nextEnRawText: (byP.get(String(item.page + 1)) && byP.get(String(item.page + 1)).text) || '',
      });
      assert.strictEqual(
        d.omitted.some((o) => o.enIndex === 0 && o.insertAtTrIndex === 0),
        false,
        `Vol ${vk} p.${pk} must not produce false [0@0] boundary omission`
      );
    }
  }

  console.log('   ✓ Stateful source extraction, neighbor cross-page alignment, single-quote preservation, and persistence sync verified');
}

async function testCacheInvalidationMirrorsAndSiteDeduplication() {
  console.log('12. Testing bundle/SW cache invalidation, 24 Original mode mirrors, server mtime reload, and dist deduplication...');
  const vm = require('vm');
  const zlib = require('zlib');

  const bundleScript = path.join(ROOT, 'scripts', 'build_bundle.js');
  const siteScript = path.join(ROOT, 'scripts', 'build_site.js');
  const bundleOut = path.join(ROOT, 'public', 'bundle.js');
  const bundleArtOut = path.join(ROOT, 'public', 'bundle-art.js');
  const swOut = path.join(ROOT, 'public', 'sw.js');
  const booksDir = path.join(ROOT, 'public', 'books');
  const hadBooksDir = fs.existsSync(booksDir);
  const trackedSnapshots = [bundleOut, bundleArtOut, swOut].map((fp) => ({
    fp,
    bytes: fs.readFileSync(fp),
    stat: fs.statSync(fp),
  }));
  const sourcesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'sources.json'), 'utf8'));

  const readBundleHash = () => {
    const raw = fs.readFileSync(bundleOut, 'utf8');
    const m = raw.match(/window\.ALYA_BUNDLE_VERSION="([0-9a-f]{12})";/);
    assert.ok(m, 'public/bundle.js must define 12-hex window.ALYA_BUNDLE_VERSION');
    return m[1];
  };
  const readSwVersion = () => {
    const raw = fs.readFileSync(swOut, 'utf8');
    const m = raw.match(/^const VERSION = '([^']+)';/m);
    assert.ok(m, 'public/sw.js must define VERSION constant');
    return m[1];
  };

  try {
  // Ensure baseline bundle and SW stamp are up to date
  execFileSync(process.execPath, [bundleScript], { cwd: ROOT, encoding: 'utf8' });
  const baseHash = readBundleHash();
  assert.strictEqual(readSwVersion(), `alya-${baseHash}`, 'public/sw.js VERSION must match ALYA_BUNDLE_VERSION');

  // 1) Verify all 11 public/books/v<vol>.json chunks preserve all 24 Original mode mirrors
  let totalMirrors = 0;
  for (const k of VOLUME_KEYS) {
    const expectedSources = sourcesJson[k] || [];
    const vBookPath = path.join(ROOT, 'public', 'books', `v${k}.json`);
    assert.ok(fs.existsSync(vBookPath), `Missing public/books/v${k}.json`);
    assert.ok(!fs.existsSync(path.join(ROOT, 'public', 'books', `${k}.json`)), `Unexpected unprefixed public/books/${k}.json`);
    const vBook = JSON.parse(fs.readFileSync(vBookPath, 'utf8'));
    assert.deepStrictEqual(vBook.sources, expectedSources, `public/books/v${k}.json must preserve sources from data/sources.json`);
    totalMirrors += vBook.sources.length;
  }
  assert.strictEqual(totalMirrors, 24, `Expected all 24 Original mode mirrors across 11 volumes, got ${totalMirrors}`);

  // 2) Verify paragraph edits invalidate ALYA_BUNDLE_VERSION, stamp public/sw.js, and trigger server getBook() reload
  const v5FinalPath = VOLUMES['5'].finalFile;
  const origV5Raw = fs.readFileSync(v5FinalPath, 'utf8');
  const origV5Stat = fs.statSync(v5FinalPath);
  const initialEntry = getBook('5');
  assert.strictEqual(getBook('5'), initialEntry, 'getBook() must memoize volume when file timestamps are unchanged');
  assert.ok(typeof initialEntry.mtimeMs === 'number' && initialEntry.mtimeMs > 0, 'BOOKS entry must record latest mtimeMs');

  const marker = ' [Önbellek doğrulama testi]';
  try {
    const editedV5 = JSON.parse(origV5Raw);
    editedV5['16'][0] = editedV5['16'][0] + marker;
    fs.writeFileSync(v5FinalPath, JSON.stringify(editedV5, null, 2) + '\n');
    const bumpedMtime = new Date(Math.max(Date.now() + 2000, initialEntry.mtimeMs + 2000));
    fs.utimesSync(v5FinalPath, origV5Stat.atime, bumpedMtime);

    const reloadedEntry = getBook('5');
    assert.notStrictEqual(reloadedEntry, initialEntry, 'getBook() must rebuild packBook when volume file timestamp changes');
    assert.ok(reloadedEntry.mtimeMs > initialEntry.mtimeMs, 'Rebuilt BOOKS entry must advance mtimeMs');
    const p16Tr = reloadedEntry.book.pages.find((p) => p.n === 16).tr;
    assert.ok(p16Tr[0].endsWith(marker), 'getBook().book must reflect edited paragraph');
    assert.ok(reloadedEntry.json.toString('utf8').includes(marker), 'getBook().json buffer must reflect edited paragraph');
    assert.ok(zlib.gunzipSync(reloadedEntry.gzip).toString('utf8').includes(marker), 'getBook().gzip buffer must reflect edited paragraph');

    execFileSync(process.execPath, [bundleScript], { cwd: ROOT, encoding: 'utf8' });
    const editedHash = readBundleHash();
    assert.notStrictEqual(editedHash, baseHash, 'Paragraph edit must change ALYA_BUNDLE_VERSION');
    assert.strictEqual(readSwVersion(), `alya-${editedHash}`, 'Paragraph edit must update public/sw.js VERSION');
  } finally {
    fs.writeFileSync(v5FinalPath, origV5Raw);
    fs.utimesSync(v5FinalPath, origV5Stat.atime, origV5Stat.mtime);
    execFileSync(process.execPath, [bundleScript], { cwd: ROOT, encoding: 'utf8' });
  }

  assert.strictEqual(readBundleHash(), baseHash, 'Restoring paragraphs_final.json must restore baseline ALYA_BUNDLE_VERSION');
  assert.strictEqual(readSwVersion(), `alya-${baseHash}`, 'Restoring paragraphs_final.json must restore baseline public/sw.js VERSION');
  const restoredEntry = getBook('5');
  assert.ok(
    !restoredEntry.book.pages.find((p) => p.n === 16).tr[0].includes(marker),
    'getBook() must reload restored paragraphs_final.json when timestamp returns to original'
  );

  // 3) Verify Service Worker fetch strategy (network-first manifests/API, offline fallback, navigation-only index.html, cache eviction)
  const listeners = {};
  const cacheBuckets = new Map([
    ['alya-v27', new Map()],
    [
      `alya-${baseHash}`,
      new Map([
        ['https://example.test/bundle.js', { ok: true, status: 200, body: 'stale-bundle', clone() { return { ...this }; } }],
        ['https://example.test/books/v5.json?v=' + baseHash, { ok: true, status: 200, body: '{"vol":"5"}', clone() { return { ...this }; } }],
        ['https://example.test/index.html', { ok: true, status: 200, body: '<!DOCTYPE html>', clone() { return { ...this }; } }],
      ]),
    ],
  ]);
  let networkOnline = true;
  const mockCaches = {
    async open(name) {
      if (!cacheBuckets.has(name)) cacheBuckets.set(name, new Map());
      const bucket = cacheBuckets.get(name);
      return {
        async addAll() {},
        async put(req, res) {
          bucket.set(typeof req === 'string' ? req : req.url, res);
        },
      };
    },
    async keys() {
      return [...cacheBuckets.keys()];
    },
    async delete(name) {
      return cacheBuckets.delete(name);
    },
    async match(req) {
      const rawUrl = typeof req === 'string' ? new URL(req, 'https://example.test/').href : req.url;
      for (const bucket of cacheBuckets.values()) {
        if (bucket.has(rawUrl)) return bucket.get(rawUrl);
      }
      return undefined;
    },
  };
  const swContext = {
    URL,
    Response: {
      error() {
        return { ok: false, status: 0, type: 'error' };
      },
    },
    caches: mockCaches,
    fetch: async (req) => {
      if (!networkOnline) throw new Error('offline');
      return {
        ok: true,
        status: 200,
        body: 'fresh:' + req.url,
        clone() {
          return { ...this };
        },
      };
    },
    self: {
      location: { origin: 'https://example.test' },
      skipWaiting: () => Promise.resolve(),
      clients: { claim: () => Promise.resolve() },
      addEventListener(type, fn) {
        listeners[type] = fn;
      },
    },
  };
  vm.runInNewContext(fs.readFileSync(swOut, 'utf8'), swContext);

  const dispatchSwFetch = async (urlPath, mode = 'cors') => {
    let settled;
    listeners.fetch({
      request: { method: 'GET', url: 'https://example.test' + urlPath, mode },
      respondWith(p) {
        settled = p;
      },
    });
    return settled;
  };

  return await (async () => {
    let activateDone;
    listeners.activate({
      waitUntil(p) {
        activateDone = p;
      },
    });
    await activateDone;
    assert.ok(!cacheBuckets.has('alya-v27'), 'SW activate must delete outdated alya-v27 cache');
    assert.ok(cacheBuckets.has(`alya-${baseHash}`), 'SW activate must retain active version cache');

    // Online: /bundle.js, /bundle-art.js, and /api/book fetch fresh network responses first
    const onlineBundle = await dispatchSwFetch('/bundle.js', 'no-cors');
    assert.strictEqual(onlineBundle.body, 'fresh:https://example.test/bundle.js', 'Online /bundle.js must be network-first');
    const onlineArtBundle = await dispatchSwFetch('/bundle-art.js', 'no-cors');
    assert.strictEqual(onlineArtBundle.body, 'fresh:https://example.test/bundle-art.js', 'Online /bundle-art.js must be network-first');
    const onlineApiBook = await dispatchSwFetch('/api/book?v=5', 'cors');
    assert.strictEqual(onlineApiBook.body, 'fresh:https://example.test/api/book?v=5', 'Online /api/book must be network-first');
    const onlineArtPack = await dispatchSwFetch('/books/art-4.json?v=' + baseHash, 'cors');
    assert.strictEqual(
      onlineArtPack.body,
      'fresh:https://example.test/books/art-4.json?v=' + baseHash,
      'Online /books/art-4.json must fetch and populate cacheFirst'
    );

    // Offline: cached /bundle.js, /books/v5.json, and /books/art-4.json succeed; navigation falls back to index.html; uncached API/art errors cleanly
    networkOnline = false;
    const offlineBundle = await dispatchSwFetch('/bundle.js', 'no-cors');
    assert.strictEqual(offlineBundle.body, 'fresh:https://example.test/bundle.js', 'Offline /bundle.js must serve cached manifest');
    const offlineBook = await dispatchSwFetch('/books/v5.json?v=' + baseHash, 'cors');
    assert.strictEqual(offlineBook.body, '{"vol":"5"}', 'Offline /books/v5.json must serve cached book chunk');
    const offlineArtPack = await dispatchSwFetch('/books/art-4.json?v=' + baseHash, 'cors');
    assert.strictEqual(
      offlineArtPack.body,
      'fresh:https://example.test/books/art-4.json?v=' + baseHash,
      'Offline /books/art-4.json must serve cached art pack'
    );
    const offlineUncachedArt = await dispatchSwFetch('/books/art-4.5.json?v=' + baseHash, 'cors');
    assert.strictEqual(offlineUncachedArt.ok, false, 'Offline uncached art pack must return Response.error(), never undefined');
    assert.strictEqual(offlineUncachedArt.type, 'error');
    const offlineNav = await dispatchSwFetch('/?vol=6&page=12', 'navigate');
    assert.strictEqual(offlineNav.body, '<!DOCTYPE html>', 'Offline navigation request must fall back to ./index.html');
    const offlineUncachedApi = await dispatchSwFetch('/api/book?v=99', 'cors');
    assert.strictEqual(offlineUncachedApi.ok, false, 'Offline uncached non-navigation request must not return ./index.html');
    assert.strictEqual(offlineUncachedApi.type, 'error');

    // 4) Verify scripts/build_site.js deduplicates dist/books/ and preserves all 24 mirrors
    const distDir = path.join(ROOT, 'dist');
    try {
      execFileSync(process.execPath, [siteScript], { cwd: ROOT, encoding: 'utf8' });
      let distMirrors = 0;
      for (const k of VOLUME_KEYS) {
        const distPrefixed = path.join(distDir, 'books', `v${k}.json`);
        const distUnprefixed = path.join(distDir, 'books', `${k}.json`);
        assert.ok(fs.existsSync(distPrefixed), `dist/books/v${k}.json must exist`);
        assert.ok(!fs.existsSync(distUnprefixed), `Duplicate dist/books/${k}.json must not be emitted`);
        const distBook = JSON.parse(fs.readFileSync(distPrefixed, 'utf8'));
        assert.deepStrictEqual(distBook.sources, sourcesJson[k], `dist/books/v${k}.json must preserve sources`);
        distMirrors += distBook.sources.length;
      }
      assert.strictEqual(distMirrors, 24, 'dist/books/v*.json must preserve all 24 mirrors');
    } finally {
      fs.rmSync(distDir, { recursive: true, force: true });
    }

    console.log('   ✓ Bundle/SW cache invalidation, 24 Original mode mirrors, server mtime reload, and dist deduplication verified');
  })();
  } finally {
    if (!hadBooksDir) {
      fs.rmSync(booksDir, { recursive: true, force: true });
    }
    for (const snap of trackedSnapshots) {
      fs.writeFileSync(snap.fp, snap.bytes);
      try {
        fs.utimesSync(snap.fp, snap.stat.atime, snap.stat.mtime);
      } catch {}
    }
  }
}

async function testShallowCloneIllustrationsServerFallbackAndBuildGate() {
  console.log('13. Testing shallow-clone (depth=1) illustration recovery, server seed endpoints, and build_site/QC negative gates...');
  const http = require('http');
  const os = require('os');
  const { spawnSync } = require('child_process');

  // 1) Live server.js fallback endpoints when public/books/ does NOT exist on disk
  const booksDir = path.join(ROOT, 'public', 'books');
  const stashedBooksDir = fs.existsSync(booksDir)
    ? path.join(os.tmpdir(), `alya-books-stash-${process.pid}-${Date.now()}`)
    : null;
  if (stashedBooksDir) {
    fs.renameSync(booksDir, stashedBooksDir);
  }

  try {
    await new Promise((resolve, reject) => {
      appServer.listen(0, '127.0.0.1', async () => {
        try {
          const port = appServer.address().port;
          const fetchRaw = (urlPath) =>
            new Promise((res, rej) => {
              http
                .get({ host: '127.0.0.1', port, path: urlPath, headers: { 'Accept-Encoding': 'identity' } }, (resp) => {
                  const chunks = [];
                  resp.on('data', (c) => chunks.push(c));
                  resp.on('end', () => res({ status: resp.statusCode, headers: resp.headers, body: Buffer.concat(chunks) }));
                })
                .on('error', rej);
            });

          const art4Res = await fetchRaw('/books/art-4.json');
          assert.strictEqual(art4Res.status, 200, 'GET /books/art-4.json must succeed via seed fallback');
          const art4Json = JSON.parse(art4Res.body.toString('utf8'));
          assert.strictEqual(Object.keys(art4Json).length, 16, 'GET /books/art-4.json must return all 16 Vol 4 illustrations');

          const art45Res = await fetchRaw('/books/art-4.5.json');
          assert.strictEqual(art45Res.status, 200, 'GET /books/art-4.5.json must succeed via seed fallback');
          const art45Json = JSON.parse(art45Res.body.toString('utf8'));
          assert.strictEqual(Object.keys(art45Json).length, 15, 'GET /books/art-4.5.json must return all 15 Vol 4.5 illustrations');

          const webp4Res = await fetchRaw('/pages/004.webp');
          assert.strictEqual(webp4Res.status, 200, 'GET /pages/004.webp must decode WebP from seed');
          assert.ok(isValidWebpBuffer(webp4Res.body), 'GET /pages/004.webp must return valid RIFF/WEBP bytes');

          const webp45Res = await fetchRaw('/pages45/004.webp');
          assert.strictEqual(webp45Res.status, 200, 'GET /pages45/004.webp must decode WebP from seed');
          assert.ok(isValidWebpBuffer(webp45Res.body), 'GET /pages45/004.webp must return valid RIFF/WEBP bytes');

          const missingWebpRes = await fetchRaw('/pages/012.webp');
          assert.strictEqual(missingWebpRes.status, 404, 'Non-art page /pages/012.webp must return 404');

          const api4Res = await fetchRaw('/api/book?v=4');
          assert.strictEqual(api4Res.status, 200);
          const api4Book = JSON.parse(api4Res.body.toString('utf8'));
          assert.strictEqual(api4Book.pages.filter((p) => p.art).length, 16, '/api/book?v=4 must expose 16 art pages');

          const api45Res = await fetchRaw('/api/book?v=4.5');
          assert.strictEqual(api45Res.status, 200);
          const api45Book = JSON.parse(api45Res.body.toString('utf8'));
          assert.strictEqual(
            api45Book.pages.filter((p) => p.art).length,
            12,
            '/api/book?v=4.5 must expose 12 genuine illustrations (excluding text-only scans 083, 155, 298)'
          );
          assert.strictEqual(
            api45Book.pages.filter((p) => p.hasImg).length,
            15,
            '/api/book?v=4.5 must preserve all 15 page scans for Orijinal mode'
          );
          for (const scanOnlyPg of [83, 155, 298]) {
            const pgItem = api45Book.pages.find((p) => p.n === scanOnlyPg);
            assert.strictEqual(pgItem.art, false, `Vol 4.5 p.${scanOnlyPg} text scan must have art=false in Çeviri mode`);
            assert.strictEqual(pgItem.hasImg, true, `Vol 4.5 p.${scanOnlyPg} text scan must keep hasImg=true in Orijinal mode`);
          }

          resolve();
        } catch (err) {
          reject(err);
        } finally {
          appServer.close();
        }
      });
    });
  } finally {
    if (stashedBooksDir && fs.existsSync(stashedBooksDir)) {
      fs.renameSync(stashedBooksDir, booksDir);
    }
  }

  // 2) Negative QC gate tests (missing seed / missing WebP directory)
  const missingSeedRes = validateVolumeIllustrations('4', { seedPath: path.join(ROOT, 'scripts', 'lib', 'nonexistent_seed.json.gz') });
  assert.strictEqual(missingSeedRes.ok, false, 'validateVolumeIllustrations must fail when art_seed_v4_45.json.gz is missing');
  const missingPubRes = validateVolumeIllustrations('5', { pubDir: path.join(os.tmpdir(), 'alya-empty-pub-' + process.pid) });
  assert.strictEqual(missingPubRes.ok, false, 'validateVolumeIllustrations must fail when public/pages5/*.webp files are missing');

  // 3) True shallow git clone (depth=1, matching GitHub Actions actions/checkout@v4) + negative build_site gate
  const tmpShallowParent = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-shallow-ci-'));
  const shallowRepo = path.join(tmpShallowParent, 'repo');
  try {
    execFileSync('git', ['clone', '--depth=1', `file://${ROOT}`, shallowRepo], { stdio: 'pipe' });
    // Overlay working-tree code & assets into the depth=1 clone so uncommitted changes are tested under depth=1 git history
    for (const rel of [
      'server.js',
      'data/sources.json',
      'scripts/tn_notes.json',
      'scripts/align_illustrations.js',
      'scripts/build_bundle.js',
      'scripts/build_site.js',
      'scripts/lib/art_seed.js',
      'scripts/qc/cli.js',
      'public/index.html',
      'public/app.js',
      'public/sw.js',
    ]) {
      const dst = path.join(shallowRepo, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), dst);
    }
    for (const k of VOLUME_KEYS) {
      const cfg = VOLUMES[k];
      fs.cpSync(path.join(ROOT, cfg.dataDir), path.join(shallowRepo, cfg.dataDir), { recursive: true });
      const srcImgDir = path.join(ROOT, cfg.imgDir);
      if (fs.existsSync(srcImgDir) && k !== '4' && k !== '4.5') {
        const dstImgDir = path.join(shallowRepo, cfg.imgDir);
        for (const f of fs.readdirSync(dstImgDir)) {
          if (f.endsWith('.webp')) fs.unlinkSync(path.join(dstImgDir, f));
        }
        for (const f of fs.readdirSync(srcImgDir)) {
          if (f.endsWith('.webp')) fs.copyFileSync(path.join(srcImgDir, f), path.join(dstImgDir, f));
        }
      }
    }

    const commitCount = execFileSync('git', ['rev-list', '--count', 'HEAD'], {
      cwd: shallowRepo,
      encoding: 'utf8',
    }).trim();
    assert.strictEqual(commitCount, '1', 'Shallow clone must have exactly 1 commit in git history');

    const siteOut = execFileSync(process.execPath, [path.join(shallowRepo, 'scripts', 'build_site.js')], {
      cwd: shallowRepo,
      encoding: 'utf8',
    });
    assert.ok(siteOut.includes('illüstrasyon (gömülü Cilt 4/4.5): 31 görsel'), 'Shallow build must embed all 31 Vol 4/4.5 illustrations');

    const distDir = path.join(shallowRepo, 'dist');
    const distHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    assert.ok(distHtml.includes('<script src="bundle-art.js"></script>'), 'dist/index.html must load bundle-art.js');

    const distArtBundle = fs.readFileSync(path.join(distDir, 'bundle-art.js'), 'utf8');
    assert.ok(
      distArtBundle.includes('window.ALYA_ART_INDEX={"4":16,"4.5":15};'),
      `dist/bundle-art.js must record {"4":16,"4.5":15}, got: ${distArtBundle.trim()}`
    );

    const distArt4 = JSON.parse(fs.readFileSync(path.join(distDir, 'books', 'art-4.json'), 'utf8'));
    const distArt45 = JSON.parse(fs.readFileSync(path.join(distDir, 'books', 'art-4.5.json'), 'utf8'));
    assert.strictEqual(Object.keys(distArt4).length, 16, 'dist/books/art-4.json must contain 16 illustrations');
    assert.strictEqual(Object.keys(distArt45).length, 15, 'dist/books/art-4.5.json must contain 15 illustrations');

    // Every Vol 4 & 4.5 illustration must also exist as a decoded .webp file in dist/pages*/ for direct URL access
    for (const pad of Object.keys(distArt4)) {
      const fp = path.join(distDir, 'pages', `${pad}.webp`);
      assert.ok(fs.existsSync(fp) && isValidWebpBuffer(fs.readFileSync(fp)), `dist/pages/${pad}.webp must be a valid WebP`);
    }
    for (const pad of Object.keys(distArt45)) {
      const fp = path.join(distDir, 'pages45', `${pad}.webp`);
      assert.ok(fs.existsSync(fp) && isValidWebpBuffer(fs.readFileSync(fp)), `dist/pages45/${pad}.webp must be a valid WebP`);
    }

    // All 11 static v*.json books must have relative p.img and p.scan paths (subpath-safe for /alya-reader/) and zero missing files
    for (const k of VOLUME_KEYS) {
      const vBook = JSON.parse(fs.readFileSync(path.join(distDir, 'books', `v${k}.json`), 'utf8'));
      const artPages = vBook.pages.filter((p) => p.art);
      assert.ok(artPages.length >= (MIN_VOLUME_ILLUSTRATIONS[k] || 12), `dist v${k}.json missing art pages`);
      for (const p of vBook.pages) {
        if (p.img) {
          assert.ok(!p.img.startsWith('/'), `dist v${k}.json p.${p.n} img must be relative for GitHub Pages subpath: ${p.img}`);
          assert.ok(fs.existsSync(path.join(distDir, p.img)), `dist v${k}.json p.${p.n} img missing in dist: ${p.img}`);
        }
        if (p.scan) {
          assert.ok(!p.scan.startsWith('/'), `dist v${k}.json p.${p.n} scan must be relative for GitHub Pages subpath: ${p.scan}`);
          assert.ok(fs.existsSync(path.join(distDir, p.scan)), `dist v${k}.json p.${p.n} scan missing in dist: ${p.scan}`);
        }
      }
    }

    // Negative gate: deleting public/books/art-4.json must cause build_site.js --skip-bundle to fail with exit code 1
    fs.unlinkSync(path.join(shallowRepo, 'public', 'books', 'art-4.json'));
    const brokenBuild = spawnSync(process.execPath, [path.join(shallowRepo, 'scripts', 'build_site.js'), '--skip-bundle'], {
      cwd: shallowRepo,
      encoding: 'utf8',
    });
    assert.strictEqual(brokenBuild.status, 1, 'build_site.js must fail with exit code 1 when Vol 4 art pack is missing');
    assert.ok(
      (brokenBuild.stderr || '').includes('art-4.json'),
      `build_site.js stderr must identify missing art-4.json, got: ${brokenBuild.stderr}`
    );
  } finally {
    fs.rmSync(tmpShallowParent, { recursive: true, force: true });
  }

  console.log('   ✓ Shallow-clone (depth=1) illustration recovery, server seed endpoints, relative scan URLs, and negative build/QC gates verified');
}

async function testCorpusRepairsPipelineHardeningAndCalibratedFidelityGates() {
  console.log('14. Testing multi-sentence batching, empty-slot retry/errors, unison quotes, {…} whisper guards, and fidelity gates...');

  const { spawnSync } = require('child_process');
  const {
    googleBatchTranslate,
    resolveEmptyTranslationSlots,
  } = require('../scripts/translate_llm');
  const { balanceCurlyQuotes, polish } = require('../scripts/merge');
  const { splitParagraph } = require('../scripts/fix_para_split');
  const { fixParagraph } = require('../scripts/fix_style');
  const { naturalize, notes } = require('../scripts/naturalize');
  const { isNoise } = require('../scripts/fix_delim_junk');
  const { cleanLines, hasTurkishNumberMatch, scorePage } = require('../scripts/qc/fidelity');

  // 1) googleBatchTranslate must join all translated sentence segments instead of keeping only d[0]
  const origFetch = global.fetch;
  try {
    global.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => [
        ['(Anlıyorum, bize seslenmek istedin.)', 'Masachika onun niyetini okuyup hafifçe gülümsedi.'],
        [['İlk cümle çevirisi.', 'First sentence.'], ['İkinci cümle çevirisi.', 'Second sentence.']],
        ['Tek cümle çevirisi.', 'en'],
      ],
    });
    const batchOut = await googleBatchTranslate(['Para 1', 'Para 2', 'Para 3'], 'en', 'tr');
    assert.strictEqual(
      batchOut[0],
      '(Anlıyorum, bize seslenmek istedin.) Masachika onun niyetini okuyup hafifçe gülümsedi.',
      'googleBatchTranslate must join multi-sentence string segment arrays'
    );
    assert.strictEqual(
      batchOut[1],
      'İlk cümle çevirisi. İkinci cümle çevirisi.',
      'googleBatchTranslate must join nested [translated, source] segment tuples'
    );
    assert.strictEqual(
      batchOut[2],
      'Tek cümle çevirisi.',
      'googleBatchTranslate must not append language code in [translated, lang] pairs'
    );
  } finally {
    global.fetch = origFetch;
  }

  // 2) resolveEmptyTranslationSlots must retry empty slots once and throw explicit Error if still empty (no silent .filter(Boolean))
  let retryCallCount = 0;
  const recovered = await resolveEmptyTranslationSlots(
    '42',
    ['İlk paragraf.', '   ', 'Üçüncü paragraf.'],
    ['First paragraph.', 'Second paragraph.', 'Third paragraph.'],
    async (retrySources, emptyIdx) => {
      retryCallCount++;
      assert.deepStrictEqual(retrySources, ['Second paragraph.']);
      assert.deepStrictEqual(emptyIdx, [1]);
      return ['Kurtarılan ikinci paragraf.'];
    }
  );
  assert.strictEqual(retryCallCount, 1, 'Empty slot must trigger retry function exactly once');
  assert.deepStrictEqual(recovered, ['İlk paragraf.', 'Kurtarılan ikinci paragraf.', 'Üçüncü paragraf.']);

  await assert.rejects(
    async () =>
      resolveEmptyTranslationSlots(
        '76',
        ['İlk paragraf.', ''],
        ['First paragraph.', '{Pervert.}'],
        async () => ['   ']
      ),
    /Boş çeviri yuvası tespit edildi \(sayfa 76, paragraf indeksleri: 1\)/,
    'Unresolved empty translation slot must throw an explicit error instead of silently dropping the paragraph'
  );

  // 3) balanceCurlyQuotes must collapse unison quote runs before pairing and survive fix_para_split + fix_style
  const unisonSamples = [
    [
      '““Şimdi hiç sırası değil!”” diye çıkıştı Masachika ve Hikaru, sesleri kusursuz bir uyumla üst üste binerek.',
      '“Şimdi hiç sırası değil!” diye çıkıştı Masachika ve Hikaru, sesleri kusursuz bir uyumla üst üste binerek.',
    ],
    [
      '“““Bir itiraf mı!?””” Üç ağabeyin sesleri kusursuz bir uyum içinde üst üste bindi.',
      '“Bir itiraf mı!?” Üç ağabeyin sesleri kusursuz bir uyum içinde üst üste bindi.',
    ],
    [
      '”“…O kedi gerçekten çok yetenekli!””',
      '“…O kedi gerçekten çok yetenekli!”',
    ],
    [
      '" " " " " Deniz göründü!" " " " " "',
      '“Deniz göründü!”',
    ],
    [
      '““?””',
      '“?”',
    ],
  ];
  for (const [rawUnison, expectedBalanced] of unisonSamples) {
    const balanced = balanceCurlyQuotes(rawUnison);
    assert.strictEqual(balanced, expectedBalanced, `Unison quote collapse failed for: ${rawUnison}`);
    const afterSplitAndStyle = splitParagraph(polish(rawUnison)).map((p) => fixParagraph(p)).filter(Boolean);
    for (const seg of afterSplitAndStyle) {
      assert.ok(!/“”/.test(seg), `Empty quote pair leaked after split/style: ${seg}`);
      assert.ok(!/^“diye\s/iu.test(seg), `Narration wrapped in quotes after split/style: ${seg}`);
    }
  }
  // Distinct two-turn dialogue on one line must stay two separate quoted spans
  assert.strictEqual(
    balanceCurlyQuotes('"Merhaba." "Selam."'),
    '“Merhaba.” “Selam.”',
    'Adjacent distinct dialogues separated by space must remain separate quotes'
  );

  // 4) {...} Russian whisper preservation in naturalize/notes and fix_delim_junk.isNoise
  assert.strictEqual(
    notes('{Sapık.} (TN: Rusça sapık demek)'),
    '{Sapık.}',
    'notes() must preserve standalone {…} whisper while stripping (TN: …)'
  );
  assert.strictEqual(
    naturalize('Alisa kulağına fısıldadı: {Seni seviyorum.} TN: Rusça seni seviyorum'),
    'Alisa kulağına fısıldadı: {Seni seviyorum.}',
    'naturalize() must preserve {…} whisper alongside unparenthesized TN: tail'
  );
  assert.strictEqual(isNoise('{Sapık.}'), false, 'isNoise must never classify short {…} whisper as noise');
  assert.strictEqual(
    isNoise('{A b c d e f g h i j}'),
    false,
    'isNoise must never delete {…} whisper even when composed of short tokens'
  );

  // 5) Calibrated fidelity.js: short <4-word dialogue/whispers kept, spelled-out Turkish numbers matched, agglutinative ratios clean
  assert.ok(cleanLines('“Huh?”\n{Pervert.}\n“!”').includes('{Pervert.}'), 'cleanLines must retain <4-word whispers and dialogue');
  assert.strictEqual(hasTurkishNumberMatch('Ölçüm seksen sekiz!', '88'), true);
  assert.strictEqual(hasTurkishNumberMatch('Yarım saatten fazla sürdü ve yirmi kişi sığardı.', '30'), true);
  assert.strictEqual(hasTurkishNumberMatch('Yarım saatten fazla sürdü ve yirmi kişi sığardı.', '20'), true);
  assert.strictEqual(hasTurkishNumberMatch('Saatin 16.30’u geçtiğini fark etti.', '4'), true);
  const emptyScored = scorePage('Masachika looked out the window of the student council room in silence.', '');
  assert.strictEqual(emptyScored.ratio, 0, 'Empty translation must have ratio === 0');
  assert.strictEqual(emptyScored.score, 0, 'Empty translation must score 0');

  // 6) test/fidelity.test.js must exit with status 1 on simulated empty pages (ratio===0), omitted dialogues, and missing {...} whispers
  for (const mode of ['empty', 'omitted_dialogue', 'missing_whisper']) {
    const proc = spawnSync(process.execPath, [path.join(ROOT, 'test', 'fidelity.test.js')], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, FIDELITY_SIMULATE: mode },
    });
    assert.strictEqual(
      proc.status,
      1,
      `test/fidelity.test.js must fail with exit code 1 for FIDELITY_SIMULATE=${mode}, got status=${proc.status}`
    );
  }

  // 7) Repaired corpus invariants (Russian whispers, handfix sync, unison quotes, multi-sentence tails)
  const handfix = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'handfix_delim.json'), 'utf8'));
  const d8 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data8', 'paragraphs_final.json'), 'utf8'));
  const d95 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data95', 'paragraphs_final.json'), 'utf8'));
  const d45 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data45', 'paragraphs_final.json'), 'utf8'));
  const d10 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data10', 'paragraphs_final.json'), 'utf8'));
  const d6 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data6', 'paragraphs_final.json'), 'utf8'));

  assert.strictEqual(d8['212'][2], '{Senin sayende, Alya.}');
  assert.strictEqual(handfix.data8['212.2'], '{Senin sayende, Alya.}', 'handfix_delim.json must match data8 p.212 whisper');
  assert.strictEqual(d8['102'][9], '{Seni seviyorum.}', 'Vol 8 p.102 Russian whisper must be braced');
  assert.ok(d95['76'].includes('{Sapık.}'), 'Vol 9.5 p.76 climax Russian whisper {Sapık.} must be present');
  assert.ok(d45['279'][7].includes('{onlara dokunabilirsin}'), 'Vol 4.5 p.279 Russian whisper must use {…} braces');
  assert.strictEqual(d10['128'][7], '“Şimdi hiç sırası değil!”');
  assert.ok(!d10['128'][8].startsWith('“'), 'Vol 10 p.128 narration must not be wrapped in quotes');
  assert.ok(!d10['148'][1].startsWith('“') && !d10['148'][7].startsWith('“'), 'Vol 10 p.148 unison narrations must not be wrapped in quotes');
  assert.ok(d6['102'][15].includes('Masachika onun niyetini doğru okuyup hafifçe gülümsedi.'), 'Vol 6 p.102 second sentence must be restored');
  assert.ok(d6['104'][6].includes('Takeshi’ye seslendi.'), 'Vol 6 p.104 third sentence must be restored');

  console.log('   ✓ Multi-sentence batching, empty-slot retry/errors, unison quotes, {…} whispers, and exit-code-1 fidelity gates verified');
}

function testLigatureRepairsFlipCleanAndPromptSemanticRules() {
  console.log('15. Testing fixLigatures edge cases, selectVolumes read-only skip, cleanFlipPageText, and semantic LLM prompt rules...');
  const { fixLigatures, selectVolumes, normalise } = require('../scripts/fix_en_ocr');
  const { cleanFlipPageText } = require('../scripts/ingest/adapters/fliphtml5');

  // 1) Dropped-f and split-stem ligature repairs
  assert.strictEqual(fixLigatures('“Take of .”'), '“Take off.”');
  assert.strictEqual(fixLigatures('But she said “take of ,” so maybe…'), 'But she said “take off,” so maybe…');
  assert.strictEqual(fixLigatures('one character of , but…'), 'one character off, but…');
  assert.strictEqual(fixLigatures('having your headbands taken or falling of the horse!'), 'having your headbands taken or falling off the horse!');
  assert.strictEqual(fixLigatures('Both fell of !'), 'Both fell off!');
  assert.strictEqual(fixLigatures('will their training pay of ?'), 'will their training pay off?');
  assert.strictEqual(fixLigatures('Is this how it feels to slack of …?'), 'Is this how it feels to slack off…?');
  assert.strictEqual(fixLigatures('Get of him! You’re way too close!'), 'Get off him! You’re way too close!');
  assert.strictEqual(fixLigatures('got of my ass'), 'got off my ass');
  assert.strictEqual(fixLigatures('putting of my confession'), 'putting off my confession');
  assert.strictEqual(fixLigatures('letting her of with any random guy'), 'letting her off with any random guy');
  assert.strictEqual(fixLigatures('they run of screaming~'), 'they run off screaming~');
  assert.strictEqual(fixLigatures('“*Snif *”'), '“*Sniff*”');
  assert.strictEqual(fixLigatures('“Saa-kun… *snif *, after all…”'), '“Saa-kun… *sniff*, after all…”');
  assert.strictEqual(fixLigatures('“Guh… kuu… snif .”'), '“Guh… kuu… sniff.”');
  assert.strictEqual(fixLigatures('“Huf , huf …”'), '“Huff, huff…”');
  assert.strictEqual(fixLigatures('“Pf t!?”'), '“Pfft!?”');
  assert.strictEqual(fixLigatures('Sexy, pf t Mask.'), 'Sexy, pfft Mask.');
  assert.strictEqual(fixLigatures('No need for the ‘sama’ stuf .”'), 'No need for the ‘sama’ stuff.”');
  assert.strictEqual(fixLigatures('That stuf .'), 'That stuff.');
  assert.strictEqual(fixLigatures('Oh, I mean, no of ense, but—'), 'Oh, I mean, no offense, but—');
  assert.strictEqual(fixLigatures('as a student council of icer, won’t it?'), 'as a student council officer, won’t it?');

  // 2) Strict exclusions: three-dot ellipses ("of ..."), valid single-f words, noun "shake of her head", and "kind of ended"
  assert.strictEqual(fixLigatures('something she would be made fun of ... (Wait!)'), 'something she would be made fun of ... (Wait!)');
  assert.strictEqual(
    fixLigatures('A brief sigh of relief, if only on behalf of the chief proof and belief.'),
    'A brief sigh of relief, if only on behalf of the chief proof and belief.'
  );
  assert.strictEqual(fixLigatures('I kind of ended up telling her.'), 'I kind of ended up telling her.');
  assert.strictEqual(fixLigatures('two of ’em'), 'two of ’em');
  assert.strictEqual(fixLigatures('giving a small shake of her head.'), 'giving a small shake of her head.');
  assert.strictEqual(normalise('“...How much for this one?”'), null, 'Leading three-dot ellipsis before capital letter must remain unchanged');

  // 3) selectVolumes skips read-only Volumes 4 and 4.5 by default
  const defaultVols = selectVolumes([]);
  assert.ok(!defaultVols.includes('4') && !defaultVols.includes('4.5'), 'selectVolumes([]) must skip read-only 4 and 4.5');
  assert.ok(defaultVols.includes('7') && defaultVols.includes('10'), 'selectVolumes([]) must include editable volumes 7..10');
  assert.deepStrictEqual(selectVolumes(['--vol', '4,4.5']), ['4', '4.5'], 'Explicit --vol must still be honored');

  // 4) cleanFlipPageText automatically repairs broken ligatures during FlipHTML5 ingestion
  const rawFlip =
    'Page 164\n' +
    'Masachika stared across the student council room in disbelief as Alisa crossed her arms and turned away from the desk without saying another word to anyone in the room.\n' +
    '“Take of .”[1]\n' +
    '“*Snif *” Huf , Pf t!? That stuf , dif erent of icer.\n' +
    '[1] TL footnote\n' +
    'Glucose Translations 164';
  assert.strictEqual(
    cleanFlipPageText(rawFlip),
    'Masachika stared across the student council room in disbelief as Alisa crossed her arms and turned away from the desk without saying another word to anyone in the room.\n' +
      '“Take off.”\n' +
      '“*Sniff*” Huff, Pfft!? That stuff, different officer.'
  );

  // 5) Updated LLM translation and bilingual editing prompt instructions
  const transMsgs = buildLlmMessages(['“Like hell it is!”']);
  const editMsgs = buildLlmEditMessages(['“Like hell it is!”'], ['“Cehennem gibi!”']);
  for (const sys of [transMsgs[0].content, editMsgs[0].content]) {
    assert.ok(sys.includes('Like hell') && sys.includes('No way in hell') && sys.includes('my ass') && sys.includes('As if.'), 'Prompt must cover colloquial denials');
    assert.ok(sys.includes('quote unquote') && sys.includes('sözüm ona'), 'Prompt must cover quote unquote qualifiers');
    assert.ok(/barely/i.test(sys) && /much less/i.test(sys), 'Prompt must cover barely...when and much less clauses');
    assert.ok(sys.includes('pro-drop') && sys.includes('-an/-en') && sys.includes('kendi'), 'Prompt must cover pro-drop, -an/-en participles, and kendi reflexives');
  }

  console.log('   ✓ Ligature repair rules, exclusions, FlipHTML5 ingest cleanup, and LLM semantic prompts verified');
}

async function testChapterScopedContextCacheV4AndArgoPromptRules() {
  console.log('16. Testing chapter-scoped rolling context, v4 engine/prompt/glossary cache keys, geez orthography, and expanded polish selection...');
  const os = require('os');
  const {
    normalizeStretchedSlang,
    refineLiteraryTurkish,
    resolveTranslationEngineDescriptor,
    computeChunkCacheKey,
    shouldPolishParagraph,
    partitionEntriesByChapter,
    translateChunk,
    polishExistingVolume,
    translateVolume,
  } = require('../scripts/translate_llm');

  // 1) Stretched geez/jeez/sheesh never emit Tanrım or Allah
  for (const sample of ['“Geeez, hurry up!”', '“Jeeezz, really?”', '“Sheeesh, calm down.”']) {
    const norm = normalizeStretchedSlang(sample);
    const refined = refineLiteraryTurkish(sample);
    assert.ok(!/tanr|allah/iu.test(norm), `normalizeStretchedSlang must not inject Tanrım/Allah for ${sample}: got ${norm}`);
    assert.ok(!/tanr|allah/iu.test(refined), `refineLiteraryTurkish must not inject Tanrım/Allah for ${sample}: got ${refined}`);
    assert.ok(/off/iu.test(norm), `Expected stretched interjection to normalize to off/Off: got ${norm}`);
  }

  // 2) Prompts enforce zero-Allah ban, source-backed Oh my / Tanrım rule, contextual geez, brat/punk sharpness, and anime loanwords
  const tMsgs = buildLlmMessages(['“Geez, Oh my!”']);
  const eMsgs = buildLlmEditMessages(['“Geez, Oh my!”'], ['“Tanrım, Aman Tanrım!”']);
  for (const sys of [tMsgs[0].content, eMsgs[0].content]) {
    assert.ok(/Allah/.test(sys) && /ASLA/.test(sys), 'Prompt must forbid Allah expressions');
    assert.ok(/oh my/i.test(sys) && sys.includes('Tanrım'), 'Prompt must preserve source-backed Oh my -> Tanrım/Aman Tanrım');
    assert.ok(/geez/i.test(sys) && /aman/.test(sys) && /of/.test(sys), 'Prompt must map geez contextually to aman/ay/of/off');
    assert.ok(sys.includes('velet') && sys.includes('serseri'), 'Prompt must forbid softening brat/punk into velet/serseri');
    for (const loanword of ['Dere', 'Tsundere', 'Otaku', 'Senpai', 'Sensei', 'Yuri', 'Onii-chan', 'Slit-Paisen', 'Animate']) {
      assert.ok(sys.includes(loanword), `Prompt must list anime loanword ${loanword}`);
    }
  }

  // 3) Cache v4 keys vary across engines, models, draftFirst, llmEdit, prompt digest, and glossary
  const { loadGlossary } = require('../scripts/merge');
  const rawGlossary = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'glossary.json'), 'utf8'));
  assert.ok(rawGlossary._disambiguation && typeof rawGlossary._disambiguation === 'object', 'data/glossary.json must define _disambiguation');
  const loadedGlossary = loadGlossary();
  assert.strictEqual(loadedGlossary._disambiguation, undefined, 'loadGlossary must strip _disambiguation so blind regex never touches craft/temporal words');
  assert.strictEqual(
    refineLiteraryTurkish('Eski başkan işinin ustasıydı ve lisenin ilk yılında katıldı.'),
    'Eski başkan işinin ustasıydı ve lisenin ilk yılında katıldı.',
    'refineLiteraryTurkish must never run blind replacement on valid craft/temporal words'
  );
  for (const sys of [tMsgs[0].content, eMsgs[0].content]) {
    assert.ok(sys.includes('metres') && sys.includes('hanımı'), 'Prompt must inject mistress disambiguation rule');
    assert.ok(sys.includes('efendisi') && sys.includes('Efendim'), 'Prompt must inject master disambiguation rule');
    assert.ok(sys.includes('birinci/ikinci/üçüncü sınıf') && sys.includes('Naotaka Dayı'), 'Prompt must inject school grade and kinship disambiguation rules');
    assert.ok(sys.includes('yenge') && sys.includes('görümce'), 'Prompt must inject sister-in-law disambiguation rule');
    assert.ok(sys.includes('sempatik') && sys.includes('düz bir yüzle'), 'Prompt must inject false-friend and straight-face rules');
    assert.ok(sys.includes('kötüyüm') && sys.includes('alkollü yemek'), 'Prompt must inject my-bad and intoxicated-dishes rules');
    assert.ok(sys.includes('odadaki fil') && sys.includes('üniversite'), 'Prompt must inject elephant-in-room and college rules');
    assert.ok(sys.includes('başını iki yana salladı') && sys.includes('kollarını kavuşturmak'), 'Prompt must inject gesture polarity head-shake and crossed-arms rules');
    assert.ok(sys.includes('emzirmek') && sys.includes('utanç verici geçmiş'), 'Prompt must inject nursing and black-history disambiguation rules');
    assert.ok(sys.includes('yardım edilemez') && sys.includes('Nee'), 'Prompt must inject cant-be-helped and Nee vocative disambiguation rules');
    assert.ok(sys.includes('buruk gülümseme') && sys.includes('gözleri fal taşı gibi açıldı'), 'Prompt must inject wry-smile and eyes-widened disambiguation rules');
    assert.ok(sys.includes('topuklarının üzerinde döndü') && sys.includes('sınıf başkanı'), 'Prompt must inject turn-on-heel and class-chair disambiguation rules');
    assert.ok(sys.includes('dağınık uyku saçı') && sys.includes('farkında olmadan'), 'Prompt must inject bed-hair and without-realizing disambiguation rules');
  }
  assert.ok(rawGlossary._disambiguation.gesture_polarity && Object.keys(rawGlossary._disambiguation.gesture_polarity).length >= 2, 'data/glossary.json must define _disambiguation.gesture_polarity');
  assert.ok(rawGlossary._disambiguation.false_friends && Object.keys(rawGlossary._disambiguation.false_friends).length >= 8, 'data/glossary.json must define _disambiguation.false_friends with nursing and Nee');
  assert.ok(rawGlossary._disambiguation.idiom_calques && Object.keys(rawGlossary._disambiguation.idiom_calques).length >= 11, 'data/glossary.json must define _disambiguation.idiom_calques with black history and cant-be-helped');

  const baseTexts = ['“Oh my, what a day.”'];
  const gA = { 'Student Council': 'Öğrenci Konseyi' };
  const gB = { 'Student Council': 'Öğrenci Kurulu' };
  const gDisambigChanged = {
    'Student Council': 'Öğrenci Konseyi',
    _disambiguation: { household_roles: { mistress: 'custom-test-rule-v2' } },
  };
  const gFalseFriendsChanged = {
    'Student Council': 'Öğrenci Konseyi',
    _disambiguation: { false_friends: { sympathetic: 'custom-false-friend-v2' } },
  };
  const kGoogle = computeChunkCacheKey(baseTexts, gA, { provider: 'google' });
  const kDeepl = computeChunkCacheKey(baseTexts, gA, { draftFirst: true, deeplKey: 'fake-deepl-key' });
  const kOpenai = computeChunkCacheKey(baseTexts, gA, { provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o-mini' });
  const kOpenai4o = computeChunkCacheKey(baseTexts, gA, { provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o' });
  const kGemini = computeChunkCacheKey(baseTexts, gA, { provider: 'gemini', apiKey: 'gem-test' });
  const kAnthropic = computeChunkCacheKey(baseTexts, gA, { provider: 'anthropic', apiKey: 'ant-test' });
  const kDraftEdit = computeChunkCacheKey(baseTexts, gA, { draftFirst: true, deeplKey: 'fake-deepl-key', llmEdit: true, provider: 'openai', apiKey: 'sk-test' });
  const kGlossaryChanged = computeChunkCacheKey(baseTexts, gB, { provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o-mini' });
  const kDisambigChanged = computeChunkCacheKey(baseTexts, gDisambigChanged, { provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o-mini' });
  const kFalseFriendsChanged = computeChunkCacheKey(baseTexts, gFalseFriendsChanged, { provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o-mini' });
  const kPromptChanged = computeChunkCacheKey(baseTexts, gA, { provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o-mini', promptSalt: 'v2-prompt' });

  const uniqueKeys = new Set([
    kGoogle,
    kDeepl,
    kOpenai,
    kOpenai4o,
    kGemini,
    kAnthropic,
    kDraftEdit,
    kGlossaryChanged,
    kDisambigChanged,
    kFalseFriendsChanged,
    kPromptChanged,
  ]);
  assert.strictEqual(uniqueKeys.size, 11, 'computeChunkCacheKey v4 must produce distinct SHA-256 keys across engines, models, llmEdit, glossary, _disambiguation, false_friends, and prompt changes');

  // 3b) shouldPolishParagraph selects 100% of role, grade, kinship, false-friend, and idiom-calque defects during --polish-only runs while skipping valid exclusions
  const polishTargets = [
    ['That day, Ayano gained a secret she could never share with her mistress.', 'O gün Ayano, metresiyle asla paylaşamayacağı bir sırrı elde etti.'],
    ['“Yes, master, please write your name here.”', '“Evet usta, lütfen isminizi buraya yazınız.”'],
    ['“Well, I guess that’s typical for seniors.”', '“Eh, sanırım bu yaşlılar için tipik bir durum.”'],
    ['“That leaves us four third-years…”', '“Bu bize dört üçüncü yıl bırakıyor…”'],
    ['Masachika greeted his upperclassman politely.', 'Masachika alt sınıf öğrencisini kibarca selamladı.'],
    ['“Uncle… Naotaka?”', '“Amca… Naotaka?”'],
    ['“I see, my bad.”', '“Anlıyorum, kötüyüm.”'],
    ['Masachika asked back with a straight face.', 'Masachika düz bir yüzle sordu.'],
    ['Casting a sympathetic glance at Elena.', 'Elena’ya sempatik bir bakış attı.'],
    ['A shadowy figure observed them.', 'Gölgeli bir figür onları izledi.'],
    ['I didn’t see any burnt, intoxicated dishes.', 'Yanmış ya da sarhoş gibi görünen yemeklere rastlamadım.'],
    ['“Takeshi, read the room.”', '“Takeshi, odayı oku.”'],
    ['Masachika gave a wry smile.', 'Masachika alaycı bir gülümsemeyle baktı.'],
    ['Alisa widened her eyes in surprise.', 'Alisa şaşkınlıkla gözlerini genişletti.'],
    ['He turned on his heel and walked away.', 'Topuklarının üzerinde döndü ve uzaklaştı.'],
    ['“Quite right, the class chair has a different look!”', '“Çok doğru, sınıf sandalyesinin farklı bir görünümü var!”'],
    ['He frequently has bed hair.', 'Sık sık yatakta kılları var.'],
    ['Without realizing it, he cried out.', 'İstem dışı bir çığlık attı.'],
  ];
  for (const [enSample, trSample] of polishTargets) {
    assert.strictEqual(
      shouldPolishParagraph(enSample, trSample, { score: 0 }),
      true,
      `shouldPolishParagraph must select bilingual calque for polish-only: ${trSample}`
    );
  }
  assert.strictEqual(
    shouldPolishParagraph(
      'The former student council president was a master of his craft.',
      'Eski öğrenci konseyi başkanı işinin ustasıydı.',
      { score: 0 }
    ),
    false,
    'shouldPolishParagraph must not select valid craft exclusion'
  );
  assert.strictEqual(
    shouldPolishParagraph(
      'My parents were perfect leading figures of the Suou family.',
      'Annem ve babam Suou ailesinin mükemmel lider figürleriydi.',
      { score: 0 }
    ),
    false,
    'shouldPolishParagraph must not select valid leading figure loanword'
  );
  assert.strictEqual(
    shouldPolishParagraph(
      'The day after the “Maria intoxication incident,” everyone gathered.',
      '“Maria sarhoşluğu olayının” ertesi günü herkes toplandı.',
      { score: 0 }
    ),
    false,
    'shouldPolishParagraph must not select real alcohol intoxication'
  );
  assert.strictEqual(resolveTranslationEngineDescriptor({ provider: 'google' }).provider, 'google');
  assert.strictEqual(resolveTranslationEngineDescriptor({ provider: 'google' }).model, 'gtx');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-ctx-v4-'));
  try {
    let callCounter = 0;
    const mockOptsA = {
      cacheDir: path.join(tmpDir, 'cache'),
      llmClient: async () => {
        callCounter++;
        return JSON.stringify([`Çeviri-${callCounter}`]);
      },
    };
    const r1 = await translateChunk(['Hello there.'], [], gA, 'test_v4', mockOptsA);
    const r1Cached = await translateChunk(['Hello there.'], [], gA, 'test_v4', mockOptsA);
    assert.strictEqual(r1[0], 'Çeviri-1');
    assert.strictEqual(r1Cached[0], 'Çeviri-1', 'Identical v4 key must hit cache');
    assert.strictEqual(callCounter, 1);

    const r2Glossary = await translateChunk(['Hello there.'], [], gB, 'test_v4', mockOptsA);
    assert.strictEqual(r2Glossary[0], 'Çeviri-2', 'Glossary change must invalidate v4 cache');
    assert.strictEqual(callCounter, 2);

    // 4) Multi-worker chapter-scoped rolling context in translateVolume (concurrency: 4)
    const srcPages = [
      { page: 1, text: 'First paragraph of chapter one.' },
      { page: 2, text: 'Second paragraph of chapter one.' },
      { page: 3, text: 'First paragraph of chapter two.' },
      { page: 4, text: 'Second paragraph of chapter two.' },
      { page: 5, text: 'First paragraph of chapter three.' },
      { page: 6, text: 'Second paragraph of chapter three.' },
    ];
    const titlesData = {
      chapters: [
        { startPage: 1, title: 'Bölüm 1 — Birinci Bölüm' },
        { startPage: 3, title: 'Bölüm 2 — İkinci Bölüm' },
        { startPage: 5, title: 'Bölüm 3 — Üçüncü Bölüm' },
      ],
    };
    const synSourceFile = path.join(tmpDir, 'source.json');
    const synTitlesFile = path.join(tmpDir, 'chapters.json');
    const synFinalFile = path.join(tmpDir, 'paragraphs_final.json');
    fs.writeFileSync(synSourceFile, JSON.stringify(srcPages, null, 2));
    fs.writeFileSync(synTitlesFile, JSON.stringify(titlesData, null, 2));

    const synVolCfg = {
      key: '99',
      slug: '99_test',
      dataDir: tmpDir,
      sourceFile: synSourceFile,
      titlesFile: synTitlesFile,
      finalFile: synFinalFile,
      finalRel: 'tmp/paragraphs_final.json',
      bilingualFile: null,
    };

    const partitions = partitionEntriesByChapter(
      synVolCfg,
      srcPages.map((p) => ({ pageKey: String(p.page), paraIdx: 0, text: p.text })),
      srcPages,
      1
    );
    assert.strictEqual(partitions.length, 3, 'Must partition synthetic volume into 3 chapter buckets');
    assert.deepStrictEqual(
      partitions.map((b) => b.chunks.flat().map((e) => Number(e.pageKey))),
      [[1, 2], [3, 4], [5, 6]],
      'Chapter buckets must follow exact chapter start pages [1,2], [3,4], [5,6]'
    );

    const recordedContexts = new Map();
    await translateVolume(synVolCfg, {
      concurrency: 4,
      chunkSize: 1,
      cacheDir: path.join(tmpDir, 'vol_cache'),
      llmClient: async (messages, expectedLen) => {
        const userPayload = JSON.parse(messages[1].content);
        if (Array.isArray(userPayload.paragraphs_to_edit)) {
          return JSON.stringify(userPayload.paragraphs_to_edit.map((x) => x.draft_tr));
        }
        const paras = userPayload.english_paragraphs || [];
        const prevCtx = userPayload.previous_turkish_context || [];
        // Stagger chapter 1 slower than chapters 2 and 3 to prove parallel workers never cross-pollinate
        const delayMs = paras.some((t) => /chapter one/i.test(t)) ? 35 : 5;
        await new Promise((r) => setTimeout(r, delayMs));
        for (const pText of paras) {
          if (/paragraph of chapter/i.test(pText)) {
            recordedContexts.set(pText, prevCtx);
          }
        }
        return JSON.stringify(Array.from({ length: expectedLen }, (_, idx) => `TR[${paras[idx]}]`));
      },
    });

    const ch1FirstCtx = recordedContexts.get('First paragraph of chapter one.');
    const ch1SecondCtx = recordedContexts.get('Second paragraph of chapter one.');
    const ch2FirstCtx = recordedContexts.get('First paragraph of chapter two.');
    const ch2SecondCtx = recordedContexts.get('Second paragraph of chapter two.');
    const ch3FirstCtx = recordedContexts.get('First paragraph of chapter three.');
    const ch3SecondCtx = recordedContexts.get('Second paragraph of chapter three.');
    assert.deepStrictEqual(ch1FirstCtx, [], 'Chapter 1 start must begin with empty rollingContext []');
    assert.deepStrictEqual(ch2FirstCtx, [], 'Chapter 2 start must reset rollingContext to []');
    assert.deepStrictEqual(ch3FirstCtx, [], 'Chapter 3 start must reset rollingContext to []');
    assert.ok(
      ch1SecondCtx.some((c) => c.includes('First paragraph of chapter one.')),
      `Chapter 1 second page must deterministically inherit Chapter 1 first page context: got ${JSON.stringify(ch1SecondCtx)}`
    );
    assert.ok(
      ch2FirstCtx.every((c) => !/chapter one|chapter three/i.test(c)),
      `Chapter 2 must reset rollingContext and never bleed Chapter 1/3: got ${JSON.stringify(ch2FirstCtx)}`
    );
    assert.ok(
      ch2SecondCtx.some((c) => c.includes('First paragraph of chapter two.')),
      `Chapter 2 second page must deterministically inherit Chapter 2 first page context: got ${JSON.stringify(ch2SecondCtx)}`
    );
    assert.ok(
      ch3FirstCtx.every((c) => !/chapter one|chapter two/i.test(c)),
      `Chapter 3 must reset rollingContext and never bleed Chapter 1/2: got ${JSON.stringify(ch3FirstCtx)}`
    );
    assert.ok(
      ch3SecondCtx.some((c) => c.includes('First paragraph of chapter three.')),
      `Chapter 3 second page must deterministically inherit Chapter 3 first page context: got ${JSON.stringify(ch3SecondCtx)}`
    );

    // 5) shouldPolishParagraph & polishExistingVolume target score=0 argo/Allah/Tanrım/meaning/slang paragraphs
    assert.strictEqual(shouldPolishParagraph('“Gosh, hurry!”', '“Hay Allah, acele et!”', { score: 0 }), true);
    assert.strictEqual(shouldPolishParagraph('“Geez, Masachika.”', '“Tanrım, Masachika.”', { score: 0 }), true);
    assert.strictEqual(shouldPolishParagraph('“Shut up, brat!”', '“Sus, velet!”', { score: 0 }), true);
    assert.strictEqual(shouldPolishParagraph('“What the fuck!?”', '“Hayır, olamaz!”', { score: 0 }), true);
    assert.strictEqual(shouldPolishParagraph('“Like hell I will!”', '“Cehennem gibi yapacağım!”', { score: 0 }), true);
    assert.strictEqual(shouldPolishParagraph('“Amirite?”', '“Amirite?”', { score: 0 }), true);
    assert.strictEqual(shouldPolishParagraph('“Oh my, welcome back.”', '“Aman Tanrım, hoş geldin.”', { score: 0 }), false);
    assert.strictEqual(shouldPolishParagraph('', 'ÇN: Açıklama metni.', { score: 5 }), false);

    // Verify polishExistingVolume actually edits a score=0 unbacked-Tanrım paragraph via llmClient
    fs.writeFileSync(
      synSourceFile,
      JSON.stringify([{ page: 1, text: '“Geez, you are late.”\nHe smiled.' }], null, 2)
    );
    fs.writeFileSync(
      synFinalFile,
      JSON.stringify({ 1: ['“Tanrım, geç kaldın.”', 'Gülümsedi.'] }, null, 2)
    );
    let polishCalls = 0;
    await polishExistingVolume(synVolCfg, {
      llmClient: async (_msgs, len) => {
        polishCalls++;
        assert.strictEqual(len, 1, 'Only the defective score=0 paragraph should be sent to LLM polish');
        return JSON.stringify(['“Of ya, geç kaldın.”']);
      },
    });
    assert.strictEqual(polishCalls, 1);
    const polishedDisk = JSON.parse(fs.readFileSync(synFinalFile, 'utf8'));
    assert.strictEqual(polishedDisk['1'][0], '“Of ya, geç kaldın.”');
    assert.strictEqual(polishedDisk['1'][1], 'Gülümsedi.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('   ✓ Chapter-scoped rolling context, v4 cache keys, geez orthography, and expanded polish selection verified');
}

async function run() {
  console.log('=== Starting Ingestion, Translation & Multi-Volume Pipeline Tests ===\n');
  testVolumeRegistry();
  testFlipHtml5UrlRules();
  testAnubisSolverAndOcrCleanup();
  testPostProcessorsAndTranslatorHelpers();
  await testSecreftlsPendingHandling();
  testAllVolumesCanonicalArtifactsAndServer();
  testVols5To7StructuralAndTocInvariants();
  testFlipIllustrationPositionAlignment();
  testVol5To7BodyIllustrationScanAlignment();
  await testLlmLiteraryEditorAndExpandedQcScoring();
  await testOcrWatermarkServerAndAlignmentBackfill();
  await testStatefulSourceExtractionNeighborAlignmentAndQuotePreservation();
  await testCacheInvalidationMirrorsAndSiteDeduplication();
  await testShallowCloneIllustrationsServerFallbackAndBuildGate();
  await testCorpusRepairsPipelineHardeningAndCalibratedFidelityGates();
  testLigatureRepairsFlipCleanAndPromptSemanticRules();
  await testChapterScopedContextCacheV4AndArgoPromptRules();
  console.log('\n=== All Ingestion & Pipeline Tests Passed! ===');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
