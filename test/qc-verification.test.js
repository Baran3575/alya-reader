// Automated verification of QC CLI, Schema, and Regression Gating
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const CLI = path.join(ROOT, 'scripts', 'qc', 'cli.js');
const PATCH_SCRIPT = path.join(ROOT, 'scripts', 'patch.js');

const ACTIVE_RESTORES = new Map();
function restoreAllTrackedFixtures() {
  for (const [fp, snap] of ACTIVE_RESTORES.entries()) {
    try {
      fs.writeFileSync(fp, snap.bytes);
      fs.utimesSync(fp, snap.stat.atime, snap.stat.mtime);
    } catch {}
  }
  ACTIVE_RESTORES.clear();
}
process.on('exit', restoreAllTrackedFixtures);

function withExactFileRestore(filePath, fn) {
  const bytes = fs.readFileSync(filePath);
  const stat = fs.statSync(filePath);
  ACTIVE_RESTORES.set(filePath, { bytes, stat });
  try {
    return fn(bytes.toString('utf8'));
  } finally {
    fs.writeFileSync(filePath, bytes);
    try {
      fs.utimesSync(filePath, stat.atime, stat.mtime);
    } catch {}
    ACTIVE_RESTORES.delete(filePath);
  }
}

function runCLI(args = [], expectSuccess = true) {
  try {
    const out = execFileSync(process.execPath, [CLI, ...args], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env },
    });
    if (!expectSuccess) {
      assert.fail(`Expected CLI to fail with args: ${args.join(' ')}, but it succeeded:\n${out}`);
    }
    return { code: 0, out };
  } catch (err) {
    if (expectSuccess) {
      assert.fail(`Expected CLI to succeed with args: ${args.join(' ')}, but it failed (code ${err.status}):\n${err.stdout}\n${err.stderr}`);
    }
    return { code: err.status || 1, out: (err.stdout || '') + '\n' + (err.stderr || '') };
  }
}

function testCleanPass() {
  console.log('Testing clean pass for Vol 4 and Vol 4.5...');
  const v4 = runCLI(['--volume', '4', '--strict', '--check-regression'], true);
  assert(v4.out.includes('✓ Tüm eşikler içinde'), 'Vol 4 should pass clean');

  const v45 = runCLI(['--volume', '4.5', '--strict', '--check-regression'], true);
  assert(v45.out.includes('✓ Tüm eşikler içinde'), 'Vol 4.5 should pass clean');

  const both = runCLI(['--strict'], true);
  assert(both.out.includes('Cilt 4') && both.out.includes('Cilt 4.5'), 'Both volumes should run');
  console.log('  ✓ Clean passes verified');
}

function testTurkishDotlessCharacters() {
  console.log('Testing Turkish dotless characters ("andıran", "boşandı")...');
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  withExactFileRestore(v4Path, (orig) => {
    const data = JSON.parse(orig);
    // Append Turkish words with dotless characters to a paragraph
    data['14'][0] += ' Bu durum eski günleri andıran bir hava yarattı ve çift boşandı.';
    fs.writeFileSync(v4Path, JSON.stringify(data));

    const res = runCLI(['--volume', '4', '--strict'], true);
    assert(res.out.includes('İngilizce kalıntı        0'), 'Dotless characters must not trigger English residue');
    console.log('  ✓ Dotless characters produce zero defect warnings');
  });
}

function testIntentionalEnglishResidue() {
  console.log('Testing intentional English residue defect...');
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  withExactFileRestore(v4Path, (orig) => {
    const data = JSON.parse(orig);
    data['14'][0] += ' and with that there was nothing.';
    fs.writeFileSync(v4Path, JSON.stringify(data));

    const res = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(res.code, 1, 'Should exit code 1');
    assert(res.out.includes('İngilizce kalıntı'), 'Diagnostics must mention English residue');
    console.log('  ✓ Intentional English residue caught with code 1 and descriptive diagnostics');
  });
}

function testIntentionalUnclosedQuote() {
  console.log('Testing intentional unclosed quote defect...');
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  withExactFileRestore(v4Path, (orig) => {
    const data = JSON.parse(orig);
    data['14'][0] += ' “Bu tırnak hiçbir zaman kapanmayacak.';
    fs.writeFileSync(v4Path, JSON.stringify(data));

    const res = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(res.code, 1, 'Should exit code 1');
    assert(res.out.includes('kapanmamış tırnak') || res.out.includes('tek sayıda tırnak'), 'Diagnostics must mention unclosed quote');
    console.log('  ✓ Intentional unclosed quote caught with code 1');
  });
}

function testIntentionalTranslatorNote() {
  console.log('Testing intentional translator note defect...');
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  withExactFileRestore(v4Path, (orig) => {
    const data = JSON.parse(orig);
    data['14'][0] += ' (TN: This is a leftover translator note.)';
    fs.writeFileSync(v4Path, JSON.stringify(data));

    const res = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(res.code, 1, 'Should exit code 1');
    assert(res.out.includes('çevirmen notu'), 'Diagnostics must mention translator note');
    console.log('  ✓ Translator note caught with code 1');
  });
}

function testPatchValidationAndRegression() {
  console.log('Testing patch schema and regression gating...');
  const patchesPath = path.join(ROOT, 'scripts', 'patches.json');
  withExactFileRestore(patchesPath, (orig) => {
    // 1. Invalid key format
    const badKeyData = JSON.parse(orig);
    badKeyData['invalid_key_format'] = 'Metin';
    fs.writeFileSync(patchesPath, JSON.stringify(badKeyData));

    const res1 = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(res1.code, 1, 'Invalid patch key must fail CLI');
    assert(res1.out.includes('yama'), 'Must mention patch failure');

    // 2. Non-existent target paragraph
    const nonExistentData = JSON.parse(orig);
    nonExistentData['999.999'] = 'Metin';
    fs.writeFileSync(patchesPath, JSON.stringify(nonExistentData));

    const res2 = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(res2.code, 1, 'Non-existent patch target must fail CLI');

    // 3. Regressing patch (increases defect score)
    const regressingData = JSON.parse(orig);
    regressingData['14.0'] = '“Çift nokta.. ve İngilizce that vardır.” (ÇN: not)';
    fs.writeFileSync(patchesPath, JSON.stringify(regressingData));

    const res3 = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(res3.code, 1, 'Regressing patch must fail CLI');
    console.log('  ✓ Patch schema validation and regression gating verified');
  });
}

function testScoreRegressionGate() {
  console.log('Testing volume average score regression gate...');
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  withExactFileRestore(v4Path, (orig) => {
    const data = JSON.parse(orig);
    // Add multiple defective sentences to push average score above baseline
    for (let p = 14; p < 80; p++) {
      if (data[String(p)]) {
        data[String(p)].forEach((t, i) => {
          data[String(p)][i] = t + ' bir şekilde bir şekilde söz konusu lı bir şekilde olmasına rağmen';
        });
      }
    }
    fs.writeFileSync(v4Path, JSON.stringify(data));

    const res = runCLI(['--volume', '4', '--check-regression'], false);
    assert.strictEqual(res.code, 1, 'Degraded average score must be blocked');
    assert(res.out.includes('ortalama puan'), 'Must report score regression');
    console.log('  ✓ Regression gate blocks degraded average score');
  });
}

function testSchemaValidation() {
  console.log('Testing paragraphs_final.json schema validation...');
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  withExactFileRestore(v4Path, () => {
    const badData = { "not_a_number": ["paragraf"] };
    fs.writeFileSync(v4Path, JSON.stringify(badData));

    const res = runCLI(['--volume', '4'], false);
    assert.strictEqual(res.code, 1, 'Invalid schema must fail CLI');
    assert(res.out.includes('şema'), 'Must report schema error');
    console.log('  ✓ JSON schema validation verified');
  });
}

function testCleanHeadingParserFixes() {
  console.log('Testing cleanHeading Unicode boundary, canonical labels, quote preservation, and short openings...');
  const { cleanHeading } = require(path.join(ROOT, 'public', 'app.js'));
  assert.strictEqual(typeof cleanHeading, 'function', 'cleanHeading must be exported from public/app.js');

  // 1. Unicode (?![\p{L}]) boundary after Turkish 'ç' in Başlangıç (vs inflected Başlangıçta)
  assert.deepStrictEqual(
    cleanHeading(['Başlangıç: Kapak ve görseller'], { label: 'Başlangıç', title: 'Kapak ve görseller' }),
    [],
    'Standalone Başlangıç heading with colon after ç must be stripped'
  );
  assert.deepStrictEqual(
    cleanHeading(['Başlangıçta her şey sessizdi.'], { label: 'Başlangıç', title: 'her şey sessizdi.' }),
    ['Başlangıçta her şey sessizdi.'],
    'Inflected word Başlangıçta must not be misidentified as Başlangıç heading'
  );

  // 2. Canonical labels: Ek Hikâye, Yan Hikâye, Yazarın Notu, İllüstrasyonlar
  assert.deepStrictEqual(
    cleanHeading(['Ek Hikâye: Slit-Paisen’in Doğduğu Gün Kısa bir açılış.'], {
      label: 'Ek Hikâye',
      title: 'Slit-Paisen’in Doğduğu Gün',
    }),
    ['Kısa bir açılış.'],
    'Ek Hikâye heading prefix must be stripped while preserving short opening'
  );
  assert.deepStrictEqual(
    cleanHeading(['Yan Hikâye — Soğuk Bir Adamın Kalbi Kar yağıyordu.'], {
      label: 'Yan Hikâye',
      title: 'Soğuk Bir Adamın Kalbi',
    }),
    ['Kar yağıyordu.'],
    'Yan Hikâye heading prefix must be stripped'
  );
  assert.deepStrictEqual(
    cleanHeading(['Yazarın Notu: Merhaba okurlar!'], { label: 'Yazarın Notu', title: 'Yazarın Notu' }),
    ['Merhaba okurlar!'],
    'Yazarın Notu heading with label === title must strip prefix and keep remainder'
  );
  assert.deepStrictEqual(
    cleanHeading(['İllüstrasyonlar'], { label: 'İllüstrasyonlar', title: 'İllüstrasyonlar' }),
    [],
    'Standalone İllüstrasyonlar heading paragraph must be shifted'
  );

  // 3. No unconditional quote slicing at opening curly quote “
  assert.deepStrictEqual(
    cleanHeading(['Bölüm 1: Farklı Metin “Alıntı burada” devam ediyor.'], {
      label: 'Bölüm 1',
      title: 'Gerçek Başlık',
    }),
    ['Bölüm 1: Farklı Metin “Alıntı burada” devam ediyor.'],
    'Must not unconditionally slice to opening curly quote when ch.title does not match'
  );
  assert.deepStrictEqual(
    cleanHeading(['Önsöz: “Bu…” Kısa açılış cümlesi.'], { label: 'Önsöz', title: 'Bu…' }),
    ['Kısa açılış cümlesi.'],
    'Quoted heading title must be stripped cleanly without slicing into the title quote'
  );
  assert.deepStrictEqual(
    cleanHeading(['Bölüm 6: Perde Arkasındaki Patronlar Sahneye Çıkıyor “Bunun zamanı değil!”'], {
      label: 'Bölüm 6',
      title: 'Perde Arkasındaki Patronlar Sahneye Çıkıyor',
    }),
    ['“Bunun zamanı değil!”'],
    'Dialogue opening curly quote immediately after stripped title must remain intact'
  );

  // 4. Case-insensitive toLocaleLowerCase('tr') matching (İ/i, I/ı) and <= 40 char short narrative openings
  assert.deepStrictEqual(
    cleanHeading(['Bölüm 4: İFŞA Ding-dong-dang-dong!'], { label: 'Bölüm 4', title: 'İfşa' }),
    ['Ding-dong-dang-dong!'],
    'Turkish İ/i case-insensitive title match must keep 20-char opening'
  );
  assert.deepStrictEqual(
    cleanHeading(['Bölüm 2: IŞIK VE GÖLGE Kısa 19 kr açılış!!'], { label: 'Bölüm 2', title: 'Işık ve Gölge' }),
    ['Kısa 19 kr açılış!!'],
    'Turkish I/ı case-insensitive title match must keep 19-char opening'
  );
  assert.deepStrictEqual(
    cleanHeading(['Bölüm 4: İfşa'], { label: 'Bölüm 4', title: 'İfşa' }),
    [],
    'Empty remainder after stripping heading must shift standalone heading paragraph'
  );

  console.log('  ✓ All 4 cleanHeading parser fixes verified');
}

function testChaptersJsonQualityGate() {
  console.log('Testing chapters.json schema, canonical label, parity, quote, entity, glossary, and slang gates...');
  const { validateChaptersFile } = require(path.join(ROOT, 'scripts', 'qc', 'cli.js'));
  const v4ChaptersPath = path.join(ROOT, 'data', 'chapters.json');
  const v10ChaptersPath = path.join(ROOT, 'data10', 'chapters.json');

  withExactFileRestore(v4ChaptersPath, (origV4) => {
    withExactFileRestore(v10ChaptersPath, (origV10) => {
      // 1. Legacy flat-map straight quote + slang + glossary violations
      const badV4 = JSON.parse(origV4);
      badV4['Chapter 2'] = "Otaku'lar ve Brocon Öğrenci Meclisi";
      fs.writeFileSync(v4ChaptersPath, JSON.stringify(badV4, null, 2));
      const resV4 = runCLI(['--volume', '4', '--strict'], false);
      assert.strictEqual(resV4.code, 1, 'Straight quote / slang / glossary violation in Vol 4 chapters.json must fail CLI');
      assert(resV4.out.includes('chapters.json düz tırnak'), 'Must report straight quote in chapters.json');
      assert(resV4.out.includes('chapters.json sözlük/terminoloji ihlali'), 'Must report glossary violation in chapters.json');
      assert(resV4.out.includes('chapters.json İngilizce/argo kalıntısı'), 'Must report slang in chapters.json');
      fs.writeFileSync(v4ChaptersPath, origV4);

      // 2. Structured chapters.json: non-canonical label, titles{} parity mismatch, HTML entity, Yarık-paisen, Normie/Donna/Ore-sama
      const badV10 = JSON.parse(origV10);
      badV10.chapters[1].label = 'Prolog';
      badV10.titles['17'] = 'Eski Uyumsuz Başlık';
      badV10.chapters[2].title = 'Ayano &rsquo; Normie Donna Ore-sama';
      badV10.titles['38'] = badV10.chapters[2].title;
      badV10.chapters[8].title = 'Meryem Ana, Hizmetçi ve Yarık-paisen';
      badV10.titles[String(badV10.chapters[8].startPage)] = badV10.chapters[8].title;
      fs.writeFileSync(v10ChaptersPath, JSON.stringify(badV10, null, 2));

      const resV10 = runCLI(['--volume', '10', '--strict'], false);
      assert.strictEqual(resV10.code, 1, 'Defective structured chapters.json must fail CLI');
      assert(resV10.out.includes('chapters.json kanonik olmayan etiket'), 'Must reject non-canonical Prolog label');
      assert(resV10.out.includes('chapters.json titles/chapters uyumsuzluğu'), 'Must reject titles/chapters mismatch');
      assert(resV10.out.includes('chapters.json HTML entity kalıntısı'), 'Must reject HTML entities in chapters.json');
      assert(resV10.out.includes('chapters.json sözlük/terminoloji ihlali'), 'Must reject Yarık-paisen glossary violation');
      assert(resV10.out.includes('chapters.json İngilizce/argo kalıntısı'), 'Must reject Normie/Donna/Ore-sama slang');
      fs.writeFileSync(v10ChaptersPath, origV10);

      // 3. Valid series loanwords (Otaku, Otakular, Dere, Senpai, Sensei, Yuri, Onii-chan, Slit-Paisen, Animate) must pass
      const os = require('os');
      const tmpChapters = path.join(os.tmpdir(), `alya_loanword_chapters_${process.pid}.json`);
      try {
        const validLoanwords = {
          titles: {
            '1': 'Otakular, Bir Otaku’nun Senpai ve Sensei ile Yuri ve Onii-chan Hikâyesi: Rus Dere, Animate ve Slit-Paisen',
          },
          chapters: [
            {
              label: 'Ek Hikâye',
              title: 'Otakular, Bir Otaku’nun Senpai ve Sensei ile Yuri ve Onii-chan Hikâyesi: Rus Dere, Animate ve Slit-Paisen',
              enTitle: 'Valid Loanwords Test',
              startPage: 1,
            },
          ],
        };
        fs.writeFileSync(tmpChapters, JSON.stringify(validLoanwords, null, 2));
        const checkLoan = validateChaptersFile(tmpChapters, '10');
        assert.strictEqual(checkLoan.ok, true, `Valid loanwords must be exempted, got: ${JSON.stringify(checkLoan.fails)}`);

        for (const badDere of ['Rusça Cilve ya da Kısaca Açığa Çıkan Aşk', 'Rus Deresi ya da Kısaca Açığa Çıkan Aşk']) {
          validLoanwords.titles['1'] = badDere;
          validLoanwords.chapters[0].title = badDere;
          fs.writeFileSync(tmpChapters, JSON.stringify(validLoanwords, null, 2));
          const checkBadDere = validateChaptersFile(tmpChapters, '10');
          assert.strictEqual(checkBadDere.ok, false, `Mistranslated Dere ("${badDere}") must fail QC`);
          assert(
            checkBadDere.fails.some((f) => f.label === 'chapters.json sözlük/terminoloji ihlali'),
            `Must flag "${badDere}" as glossary/terminology violation`
          );
        }
      } finally {
        if (fs.existsSync(tmpChapters)) fs.unlinkSync(tmpChapters);
      }

      console.log('  ✓ chapters.json schema, canonical labels, parity, typography, glossary, and loanword exemptions verified');
    });
  });
}

function createMockDocument() {
  function makeNode(nodeType, tagName, text) {
    const node = {
      nodeType,
      tagName: tagName || null,
      className: '',
      title: '',
      dataset: {},
      childNodes: [],
      appendChild(child) {
        this.childNodes.push(child);
        return child;
      },
      get textContent() {
        if (this.nodeType === 3) return text;
        return this.childNodes.map((c) => c.textContent).join('');
      },
      set innerHTML(_v) {
        throw new Error('Unsafe innerHTML assignment is forbidden in renderParagraph');
      },
    };
    return node;
  }
  return {
    createElement(tag) {
      return makeNode(1, String(tag).toUpperCase(), '');
    },
    createTextNode(str) {
      return makeNode(3, '#text', String(str));
    },
  };
}

function testRussianDialogueDomRendering() {
  console.log('Testing safe {…} Russian dialogue DOM rendering and XSS safety...');
  const { renderParagraph } = require(path.join(ROOT, 'public', 'app.js'));
  const doc = createMockDocument();

  // 1. Brace-initial Russian line keeps braces and gets .dialog + .dialog-ru
  const pBrace = renderParagraph('{Denizanasından korkuyorum! Masa-kun, yardım et!}', doc);
  assert.strictEqual(pBrace.tagName, 'P');
  assert.strictEqual(pBrace.className, 'dialog dialog-ru', 'Brace-initial line must get dialog and dialog-ru');
  assert.strictEqual(pBrace.childNodes.length, 3, 'opening brace, span, closing brace');
  assert.strictEqual(pBrace.childNodes[1].tagName, 'SPAN');
  assert.strictEqual(pBrace.childNodes[1].className, 'ru-dialog');
  assert.strictEqual(pBrace.textContent, '{Denizanasından korkuyorum! Masa-kun, yardım et!}');
  assert(pBrace.textContent.includes('{') && pBrace.textContent.includes('}'), 'Braces must stay visible like the source');

  // 2. Quote-initial line with inline {…} keeps .dialog (without .dialog-ru)
  const pQuote = renderParagraph('“Geçen gün Rusça {onlara dokunabilirsin} dememiş miydin…?”', doc);
  assert.strictEqual(pQuote.className, 'dialog', 'Quote-initial line must keep standard .dialog');
  assert.strictEqual(pQuote.childNodes.length, 5, 'text, {, span, }, text');
  assert.strictEqual(pQuote.childNodes[2].tagName, 'SPAN');
  assert.strictEqual(pQuote.childNodes[2].className, 'ru-dialog');
  assert.strictEqual(pQuote.childNodes[2].textContent, 'onlara dokunabilirsin');
  assert.strictEqual(pQuote.textContent, '“Geçen gün Rusça {onlara dokunabilirsin} dememiş miydin…?”');

  // 3. Romanized tooltip data on {Sen daha güzelsin.}
  const pRoma = renderParagraph('{Sen daha güzelsin.} Bu fısıltı kayboldu.', doc);
  assert.strictEqual(pRoma.childNodes[1].dataset.ru, 'Ty krasivaya.');
  assert.strictEqual(pRoma.childNodes[1].title, 'Ty krasivaya.');

  // 4. XSS payload inside and outside {…} never invokes innerHTML or creates unexpected elements
  const xssInput = '{<img src=x onerror=alert(1)>} & <script>alert("xss")</script>';
  const pXss = renderParagraph(xssInput, doc);
  assert.strictEqual(pXss.childNodes.length, 4, '{, span, }, trailing text');
  assert.strictEqual(pXss.childNodes[1].tagName, 'SPAN');
  assert.strictEqual(pXss.childNodes[1].childNodes.length, 1);
  assert.strictEqual(pXss.childNodes[1].childNodes[0].nodeType, 3, 'Span child must be a pure TextNode');
  assert.strictEqual(pXss.childNodes[1].textContent, '<img src=x onerror=alert(1)>');
  assert.strictEqual(pXss.childNodes[3].nodeType, 3, 'Trailing content must be a pure TextNode');
  assert.strictEqual(pXss.childNodes[3].textContent, ' & <script>alert("xss")</script>');

  // 5. Unmatched '{' falls back safely to plain text via createTextNode (standalone and before valid span)
  const pUnmatched = renderParagraph('{Kapanmamış süslü parantez', doc);
  assert.strictEqual(pUnmatched.className, 'dialog dialog-ru');
  assert.strictEqual(pUnmatched.childNodes.length, 1);
  assert.strictEqual(pUnmatched.childNodes[0].nodeType, 3);
  assert.strictEqual(pUnmatched.textContent, '{Kapanmamış süslü parantez');

  const pMixedUnmatched = renderParagraph('{açık {Merhaba}', doc);
  assert.strictEqual(pMixedUnmatched.childNodes.length, 4);
  assert.strictEqual(pMixedUnmatched.childNodes[0].nodeType, 3);
  assert.strictEqual(pMixedUnmatched.childNodes[0].textContent, '{açık ');
  assert.strictEqual(pMixedUnmatched.childNodes[2].tagName, 'SPAN');
  assert.strictEqual(pMixedUnmatched.childNodes[2].textContent, 'Merhaba');

  // 6. Parenthetical (…) inner monologue keeps its words, marked as .thought
  const pThought = renderParagraph('(Ondan hiç nefret etmiyordum.)', doc);
  assert.strictEqual(pThought.className, 'thought');
  assert.strictEqual(pThought.childNodes.length, 1);
  assert.strictEqual(pThought.childNodes[0].nodeType, 3);
  assert.strictEqual(pThought.textContent, '(Ondan hiç nefret etmiyordum.)');

  // 7. Kanonik data*/paragraphs_final.json + (varsa) manifest ve cilt parçaları bütünlüğü
  const { VOLUME_KEYS, VOLUMES: REGISTRY } = require(path.join(ROOT, 'scripts', 'lib', 'volumes.js'));
  const v4Canonical = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'paragraphs_final.json'), 'utf8'));
  const flatV4Canonical = Object.values(v4Canonical).flat();
  assert(
    flatV4Canonical.some((x) => String(x).includes('{Denizanasından korkuyorum! Masa-kun, yardım et!}')),
    'data/paragraphs_final.json must contain repaired 149.4'
  );
  assert(
    flatV4Canonical.some((x) => String(x).includes('{Sen daha güzelsin.}')),
    'data/paragraphs_final.json must contain repaired 267.2'
  );
  for (const vk of VOLUME_KEYS) {
    const canBook = JSON.parse(fs.readFileSync(REGISTRY[vk].finalFile, 'utf8'));
    for (const [pg, lines] of Object.entries(canBook)) {
      for (const line of lines) {
        assert(!/[『』「」]/.test(line), `C${vk} p.${pg} paragraphs_final.json must not contain corner brackets`);
        assert(!/\p{Script=Cyrillic}/u.test(line), `C${vk} p.${pg} paragraphs_final.json must not contain Cyrillic`);
      }
    }
  }

  const bundleContent = fs.readFileSync(path.join(ROOT, 'public', 'bundle.js'), 'utf8');
  const manifestMatch = bundleContent.match(/window\.ALYA_BUNDLE=(\{.*\});/);
  assert(manifestMatch, 'bundle.js must define window.ALYA_BUNDLE manifest');
  const manifest = JSON.parse(manifestMatch[1]);
  assert(manifest.vols['4'] && manifest.vols['4'].total > 0, 'manifest must list Cilt 4');
  assert(manifest.vols['12'] && manifest.vols['12'].total > 0, 'manifest must list Cilt 12');
  assert(!manifest.vols['4'].pages, 'manifest must not embed full page data');

  const booksDir = path.join(ROOT, 'public', 'books');
  if (!fs.existsSync(booksDir)) {
    console.log('  (books/ yok — parça denetimi atlandı, npm run build:bundle ile üretilir)');
  } else {
    const volFiles = fs.readdirSync(booksDir).filter((f) => f.endsWith('.json') && !f.startsWith('art-'));
    assert(volFiles.length >= 11, 'public/books must contain one chunk per volume');

    const vol4 = JSON.parse(fs.readFileSync(path.join(booksDir, 'v4.json'), 'utf8'));
    const flat4 = vol4.pages.flatMap((p) => p.tr);
    assert(flat4.some((x) => String(x).includes('{Denizanasından korkuyorum! Masa-kun, yardım et!}')), 'v4.json must contain repaired 149.4');
    assert(flat4.some((x) => String(x).includes('{Sen daha güzelsin.}')), 'v4.json must contain repaired 267.2');

    const art4 = JSON.parse(fs.readFileSync(path.join(booksDir, 'art-4.json'), 'utf8'));
    assert(Object.keys(art4).length > 0 && art4['004'].startsWith('data:image/webp'), 'art-4.json must embed WebP data URIs');

    for (const file of volFiles) {
      const book = JSON.parse(fs.readFileSync(path.join(booksDir, file), 'utf8'));
      for (const pg of book.pages) {
        for (const line of pg.tr) {
          assert(!/[『』「」]/.test(line), `${file} p.${pg.n} tr must not contain corner brackets`);
          assert(!/\p{Script=Cyrillic}/u.test(line), `${file} p.${pg.n} tr must not contain Cyrillic`);
        }
      }
    }
  }

  console.log('  ✓ Safe {…} DOM spans, tooltip metadata, unmatched brace fallback, volume chunk integrity, and XSS resistance verified');
}

function testIntentionalUnbalancedDelimiters() {
  console.log('Testing unbalanced {…} and […] delimiter checks in CLI and patch validator...');
  const { validatePatches } = require(PATCH_SCRIPT);
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  withExactFileRestore(v4Path, (orig) => {
    const baseData = JSON.parse(orig);

    // 1. Unbalanced {…}
    const dBrace = JSON.parse(orig);
    dBrace['14'][0] += ' {Kapanmamış Rusça cümle';
    fs.writeFileSync(v4Path, JSON.stringify(dBrace));
    const resBrace = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(resBrace.code, 1);
    assert(resBrace.out.includes('dengesiz süslü parantez'), 'Must report unbalanced curly brace');

    // 2. Unbalanced […]
    const dBracket = JSON.parse(orig);
    dBracket['14'][0] += ' [Kapanmamış köşeli parantez';
    fs.writeFileSync(v4Path, JSON.stringify(dBracket));
    const resBracket = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(resBracket.code, 1);
    assert(resBracket.out.includes('dengesiz köşeli parantez'), 'Must report unbalanced square bracket');

    // 3. Patch validation rejects unbalanced {…} and […] and reversed delimiters
    assert.strictEqual(validatePatches({ '14.0': '{Açık kaldı' }, baseData).ok, false);
    assert.strictEqual(validatePatches({ '14.0': '}Ters süslü{' }, baseData).ok, false);
    assert.strictEqual(validatePatches({ '14.0': '[Açık köşeli' }, baseData).ok, false);
    assert.strictEqual(validatePatches({ '14.0': ']Ters köşeli[' }, baseData).ok, false);

    console.log('  ✓ Unbalanced {…} and […] delimiters caught with code 1');
  });
}

function testIntentionalCornerQuotesAndCyrillic() {
  console.log('Testing leaked 『』「」 corner brackets and Cyrillic checks...');
  const { validatePatches } = require(PATCH_SCRIPT);
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  withExactFileRestore(v4Path, (orig) => {
    const baseData = JSON.parse(orig);

    // 1. Leaked Japanese corner brackets 『…』
    const dCorner = JSON.parse(orig);
    dCorner['14'][0] += ' 『Japonca tırnak sızıntısı』';
    fs.writeFileSync(v4Path, JSON.stringify(dCorner));
    const resCorner = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(resCorner.code, 1);
    assert(resCorner.out.includes('Japonca köşe tırnağı'), 'Must report leaked corner brackets');

    // 2. Leaked Cyrillic characters
    const dCyr = JSON.parse(orig);
    dCyr['14'][0] += ' “Ты красивая.”';
    fs.writeFileSync(v4Path, JSON.stringify(dCyr));
    const resCyr = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(resCyr.code, 1);
    assert(resCyr.out.includes('Kiril kalıntısı'), 'Must report Cyrillic residue');

    // 3. Patch validation rejects 『』「」 and Cyrillic
    assert.strictEqual(validatePatches({ '14.0': '『Test』' }, baseData).ok, false);
    assert.strictEqual(validatePatches({ '14.0': '「Test」' }, baseData).ok, false);
    assert.strictEqual(validatePatches({ '14.0': '“Привет”' }, baseData).ok, false);

    console.log('  ✓ Leaked 『』「」 and Cyrillic text caught with code 1');
  });
}

function testIntentionalNestedQuotesAndRegisterViolations() {
  console.log('Testing nested double quotes and sen/siz register violation checks in CLI...');
  const v5Path = path.join(ROOT, 'data5', 'paragraphs_final.json');
  withExactFileRestore(v5Path, (orig) => {
    // 1. Nested double quotes “... “...” ...”
    const dNested = JSON.parse(orig);
    dNested['16'][0] = '“Merhaba, “iç içe” çift tırnak hatası.”';
    fs.writeFileSync(v5Path, JSON.stringify(dNested));
    const resNested = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(resNested.code, 1);
    assert(resNested.out.includes('iç içe çift tırnak'), 'Must report nested double quotes');

    // 2. -sama + sen register mismatch
    const dSama = JSON.parse(orig);
    dSama['16'][0] = '“Seni beklettiğim için üzgünüm, Yuki-sama.”';
    fs.writeFileSync(v5Path, JSON.stringify(dSama));
    const resSama = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(resSama.code, 1);
    assert(resSama.out.includes('hitap kipi ihlali (sen/siz)'), 'Must report -sama + sen mismatch');

    // 3. Single-utterance sen/siz collision
    const dColl = JSON.parse(orig);
    dColl['16'][0] = '“Sana söylüyorum ama lütfen bunu unutmayın.”';
    fs.writeFileSync(v5Path, JSON.stringify(dColl));
    const resColl = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(resColl.code, 1);
    assert(resColl.out.includes('hitap kipi ihlali (sen/siz)'), 'Must report single-utterance sen/siz collision');

    console.log('  ✓ Nested double quotes and sen/siz register violations caught with code 1');
  });
}

function testIntentionalRoshidereTerminologyAndSlangLeaks() {
  console.log('Testing Roshidere terminology and English slang leak checks in CLI...');
  const v5Path = path.join(ROOT, 'data5', 'paragraphs_final.json');
  withExactFileRestore(v5Path, (orig) => {
    // 1. English slang leak (amirite / N-whoa)
    const dSlang = JSON.parse(orig);
    dSlang['16'][0] = '“Bu gerçekten tuhaf oldu, amirite?”';
    fs.writeFileSync(v5Path, JSON.stringify(dSlang));
    const resSlang = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(resSlang.code, 1);
    assert(resSlang.out.includes('İngilizce argo kalıntısı'), 'Must report English slang leak');

    // 2. Hybrid honorific / Roshidere terminology violation (Başkan-san / Öğrenci Meclisi)
    const dTerm = JSON.parse(orig);
    dTerm['16'][0] = '“Başkan-san, Öğrenci Meclisi toplantısı başladı.”';
    fs.writeFileSync(v5Path, JSON.stringify(dTerm));
    const resTerm = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(resTerm.code, 1);
    assert(resTerm.out.includes('Roshidere terminoloji/hitap ihlali'), 'Must report Roshidere terminology violation');

    // 3. li'l / Sağ? / broken suffix (Başkan Yardımcısı’a)
    const dMore = JSON.parse(orig);
    dMore['16'][0] = '“Sevimli li’l kardeşim, Başkan Yardımcısı’a söyle. Sağ?”';
    fs.writeFileSync(v5Path, JSON.stringify(dMore));
    const resMore = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(resMore.code, 1);
    assert(resMore.out.includes('İngilizce argo kalıntısı'), 'Must report li’l / Sağ? leak');
    assert(resMore.out.includes('bozuk ek / kök birleşimi'), 'Must report broken suffix');

    console.log('  ✓ Roshidere terminology, English slang leaks, and broken suffixes caught with code 1');
  });
}

function testZeroToleranceWatermarksFootnotesGarbleAndStretchedSlang() {
  console.log('Testing 3+-letter stretched slang, fan watermarks, promo URLs, [n]: footnotes, and OCR garble gates...');
  const v95Path = path.join(ROOT, 'data95', 'paragraphs_final.json');
  withExactFileRestore(v95Path, (orig) => {
    // 1. Stretched 3+-letter English slang & inflected English noun leaks
    for (const sample of [
      '“Bu gerçekten harika oldu, amiriiiite?”',
      '“Peki o zaman, M’kayyy!”',
      '“Geeeez, abartma artık.”',
      '“Büyük bir waveeee’yi arkamıza aldık.”',
      '“Shadaaaap, seni aptal!”',
    ]) {
      const d = JSON.parse(orig);
      d['13'][0] = sample;
      fs.writeFileSync(v95Path, JSON.stringify(d));
      const res = runCLI(['--volume', '9.5', '--strict'], false);
      assert.strictEqual(res.code, 1, `Stretched slang sample must fail CLI: ${sample}`);
      assert(
        res.out.includes('İngilizce argo kalıntısı') || res.out.includes('İngilizce kalıntı'),
        `Diagnostics must report English slang/residue for: ${sample}`
      );
    }

    // Legitimate Turkish words with double vowels and apostrophes must pass cleanly
    const dCleanTr = JSON.parse(orig);
    dCleanTr['13'][0] = '“Masachika’nın saat ve maaş hesabı Alya’yla uyuşuyordu.”';
    fs.writeFileSync(v95Path, JSON.stringify(dCleanTr));
    const resCleanTr = runCLI(['--volume', '9.5', '--strict'], true);
    assert(resCleanTr.out.includes('✓ Tüm eşikler içinde'), 'Legitimate Turkish apostrophes/vowels must pass');

    // 2. Fan-translator watermark / credit leak
    const dWm = JSON.parse(orig);
    dWm['13'][0] = 'Glikoz Çevirileri 94 — Solely non-profit fan translation.';
    fs.writeFileSync(v95Path, JSON.stringify(dWm));
    const resWm = runCLI(['--volume', '9.5', '--strict'], false);
    assert.strictEqual(resWm.code, 1, 'Fan-group watermark must fail CLI');
    assert(resWm.out.includes('filigran / reklam sızıntısı'), 'Must report watermark leak');

    // 3. External promo URL leak
    const dUrl = JSON.parse(orig);
    dUrl['13'][0] = 'Destek olmak için https://ko-fi.com/example adresini ziyaret edin.';
    fs.writeFileSync(v95Path, JSON.stringify(dUrl));
    const resUrl = runCLI(['--volume', '9.5', '--strict'], false);
    assert.strictEqual(resUrl.code, 1, 'External promo URL must fail CLI');
    assert(resUrl.out.includes('filigran / reklam sızıntısı'), 'Must report URL leak');

    // 4. [n]: OCR footnote leak
    const dFn = JSON.parse(orig);
    dFn['13'].push('[1]: Japonca kelime oyunu açıklaması.');
    fs.writeFileSync(v95Path, JSON.stringify(dFn));
    const resFn = runCLI(['--volume', '9.5', '--strict'], false);
    assert.strictEqual(resFn.code, 1, '[n]: footnote leak must fail CLI');
    assert(resFn.out.includes('köşeli dipnot kalıntısı'), 'Must report [n]: footnote leak');

    // 5. Tesseract OCR garble leak
    const dGarble = JSON.parse(orig);
    dGarble['13'].push('(2) 7\\ /= | <> += @^ _§ «» garble');
    fs.writeFileSync(v95Path, JSON.stringify(dGarble));
    const resGarble = runCLI(['--volume', '9.5', '--strict'], false);
    assert.strictEqual(resGarble.code, 1, 'OCR garble paragraph must fail CLI');
    assert(resGarble.out.includes('OCR çöp / bozuk dizgi'), 'Must report OCR garble');

    // Restore clean Vol 9.5 before checking clean corpus with en_ads.js --check
    fs.writeFileSync(v95Path, orig);

    // 6. en_ads.js --check passes with exit code 0 across all volumes
    const enAdsOut = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'qc', 'en_ads.js'), '--check'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert(
      enAdsOut.includes('Cilt 5–12: 0') && enAdsOut.includes('paragraphs_final: 0 paragraf'),
      'en_ads.js --check must confirm zero leaks across Cilt 5–12 source and all paragraphs_final files'
    );

    console.log('  ✓ 3+-letter stretched slang, fan watermarks, promo URLs, [n]: footnotes, and OCR garble gates verified');
  });
}

function testUnbalancedParensAndBrokenSingleQuotesGates() {
  console.log('Testing zero-tolerance balanced parentheses and inverted/unbalanced single-quote gates...');
  const v5Path = path.join(ROOT, 'data5', 'paragraphs_final.json');
  withExactFileRestore(v5Path, (orig) => {
    // 1. Unbalanced parentheses must fail --strict CLI
    for (const badParen of [
      '(Şu ilerideki köşe de saklambaç oynarken hep saklandığım yerdi…',
      '…Ah, şu kaydırak da her seferinde birlikte kaydığımız kaydıraktı…)',
    ]) {
      const d = JSON.parse(orig);
      d['16'][0] = badParen;
      fs.writeFileSync(v5Path, JSON.stringify(d));
      const res = runCLI(['--volume', '5', '--strict'], false);
      assert.strictEqual(res.code, 1, `Unbalanced parenthesis must fail CLI: ${badParen}`);
      assert(res.out.includes('dengesiz parantez'), 'Diagnostics must report dengesiz parantez');
    }

    // 2. Inverted / unbalanced single quotes must fail --strict CLI
    for (const badSingle of [
      '“Ne? Çünkü ayrılmadan önce Riho, ‘Ben bile…‘ dedi.”',
      '“Hayır, ‘N’fu~‘yu bırakalım mı?’…Ya da daha doğrusu tehlikelidir.”',
      '“Bu,’Yedi Gizem’ olmak için daha uygun değil mi?”',
      '“Belki de hepsini uyutmalıydım,’ diye mırıldandı.”',
      '“Şimdi bahsettiniz, ‘Katılma amacınızın saf olup olmadığı hakkında.”',
    ]) {
      const d = JSON.parse(orig);
      d['16'][0] = badSingle;
      fs.writeFileSync(v5Path, JSON.stringify(d));
      const res = runCLI(['--volume', '5', '--strict'], false);
      assert.strictEqual(res.code, 1, `Broken single quote must fail CLI: ${badSingle}`);
      assert(res.out.includes('ters / dengesiz tek tırnak'), 'Diagnostics must report ters / dengesiz tek tırnak');
    }

    // 3. Valid paired single quotes with internal apostrophes, decades, and contractions must pass
    const dValid = JSON.parse(orig);
    dValid['16'][0] =
      '“Hayır, ‘N’fu~’yu bırakalım mı? ‘Hadi Yuki-san’ı görelim…’ ve ’90’larda ol’ Elena-senpai’yi ‘Dahi’ Yusho-san’a sorduk.”';
    fs.writeFileSync(v5Path, JSON.stringify(dValid));
    const resValid = runCLI(['--volume', '5', '--strict'], true);
    assert(resValid.out.includes('✓ Tüm eşikler içinde'), 'Valid paired single quotes & contractions must pass');

    console.log('  ✓ Balanced parentheses and single-quote zero-tolerance gates verified');
  });
}

function testInnerSingleQuoteMaskingAndKnownExceptionAudit() {
  console.log('Testing apostrophe-aware inner single-quote masking and KNOWN_* exception index audit...');
  const {
    stripInnerSingleQuotes,
    hasSenSizCollision,
    hasSamaSenMismatch,
    hasNestedDoubleQuotes,
  } = require(path.join(ROOT, 'scripts', 'qc', 'verify.js'));
  const {
    KNOWN_PAGE_SPLIT_QUOTES,
    KNOWN_NESTED_QUOTES,
    KNOWN_REGISTER_EXCEPTIONS,
  } = require(path.join(ROOT, 'scripts', 'qc', 'cli.js'));
  const { VOLUMES: REGISTRY } = require(path.join(ROOT, 'scripts', 'lib', 'volumes.js'));

  // 1. Inner single quote with word-internal apostrophe ('Yuki-san’ı') and 'sen' inside must NOT collide with outer 'siz' / '-sama'
  const safeQuotedSen = '“Siz az önce ‘Hadi Yuki-san’ı görelim, sen de gel…’ dediniz.”';
  assert.strictEqual(
    hasSenSizCollision(safeQuotedSen),
    false,
    'sen inside inner single quote with internal apostrophe must not collide with outer siz'
  );
  const safeQuotedSama = '“Yuki-sama, az önce ‘Hadi Yuki-san’ı görelim, sen de gel…’ dediniz.”';
  assert.strictEqual(
    hasSamaSenMismatch(safeQuotedSama),
    false,
    'sen inside inner single quote with internal apostrophe must not trigger -sama + sen mismatch'
  );
  assert.strictEqual(
    hasSenSizCollision('“Siz az önce ‘N’fu~, sen ne dersin?’ dediniz.”'),
    false,
    'sen inside inner quote with N’fu~ internal apostrophe must not collide with outer siz'
  );
  assert.strictEqual(
    hasSenSizCollision('“‘N’fu~’yu seninle ve Ali’nin sizinle niye konuşalım?”'),
    true,
    'seninle after closed ‘N’fu~’yu must not be masked up to Ali’nin'
  );

  // 2. Suffixed short inner quote followed by unquoted outer text and a later word's apostrophe MUST NOT mask outer text
  const greedyTrapCollision = '“‘A’nın seninle ve Ali’nin sizinle işi ne?”';
  assert.ok(
    stripInnerSingleQuotes(greedyTrapCollision).includes('seninle'),
    'stripInnerSingleQuotes must stop at ‘A’nın and keep unquoted seninle visible'
  );
  assert.strictEqual(
    hasSenSizCollision(greedyTrapCollision),
    true,
    '“‘A’nın seninle ve Ali’nin sizinle işi ne?” must trigger hasSenSizCollision'
  );
  assert.strictEqual(
    hasSamaSenMismatch('“‘A’nın seninle ve Ali’nin işi ne, Yuki-sama?”'),
    true,
    'Unquoted seninle after ‘A’nın must trigger hasSamaSenMismatch with Yuki-sama'
  );
  assert.strictEqual(
    hasSenSizCollision('“’Sup seninle ve Ali’nin sizinle işi ne?”'),
    true,
    'Leading contraction ’Sup must not greedily mask seninle up to Ali’nin'
  );

  // Verify CLI --strict rejects greedyTrapCollision
  const v5Path = path.join(ROOT, 'data5', 'paragraphs_final.json');
  withExactFileRestore(v5Path, (origV5) => {
    const d = JSON.parse(origV5);
    d['16'][0] = greedyTrapCollision;
    fs.writeFileSync(v5Path, JSON.stringify(d));
    const res = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(res.code, 1, 'CLI --strict must reject unmasked sen/siz collision after ‘A’nın');
    assert(res.out.includes('hitap kipi ihlali (sen/siz)'), 'CLI diagnostics must report hitap kipi ihlali');
  });

  // 3. Audit all KNOWN_PAGE_SPLIT_QUOTES, KNOWN_NESTED_QUOTES, and KNOWN_REGISTER_EXCEPTIONS against paragraphs_final.json
  let splitQuoteCount = 0;
  for (const set of Object.values(KNOWN_PAGE_SPLIT_QUOTES)) {
    splitQuoteCount += set.size;
  }
  assert.strictEqual(splitQuoteCount, 0, 'KNOWN_PAGE_SPLIT_QUOTES must contain 0 stale keys');

  // Verify all 40 formerly exempted in-bounds split-quote keys are actively checked by findUnclosedQuotes and --strict CLI
  const { findUnclosedQuotes } = require(path.join(ROOT, 'scripts', 'qc', 'cli.js'));
  const formerInBoundsSplitKeys = {
    '4': [
      '31.1', '36.0', '54.10', '115.14', '156.5', '172.9', '173.4', '175.14',
      '190.13', '196.13', '197.7', '217.8', '233.6', '234.6', '235.1', '254.14',
    ],
    '4.5': [
      '12.2', '25.7', '32.5', '33.2', '47.3', '50.3', '67.4', '122.0',
      '127.2', '133.0', '159.4', '173.1', '175.4', '197.4', '237.4', '237.5',
      '239.5', '283.2', '317.3', '317.4', '323.0', '323.1', '337.4', '337.5',
    ],
  };
  assert.strictEqual(
    formerInBoundsSplitKeys['4'].length + formerInBoundsSplitKeys['4.5'].length,
    40,
    'Must verify all 40 in-bounds keys formerly listed in KNOWN_PAGE_SPLIT_QUOTES'
  );
  for (const [vol, keys] of Object.entries(formerInBoundsSplitKeys)) {
    const baseData = JSON.parse(fs.readFileSync(REGISTRY[vol].finalFile, 'utf8'));
    for (const key of keys) {
      const [pg, idxStr] = key.split('.');
      const idx = Number(idxStr);
      assert.strictEqual(typeof baseData[pg][idx], 'string', `Expected ${vol} ${key} to exist in paragraphs_final.json`);
      const clone = { ...baseData, [pg]: [...baseData[pg]] };
      clone[pg][idx] = clone[pg][idx] + ' “Kapanmamış test tırnağı.';
      const found = findUnclosedQuotes(clone, vol);
      assert(found.some((u) => u.key === key), `findUnclosedQuotes must flag formerly exempted key ${vol}:${key}`);
    }
  }
  withExactFileRestore(REGISTRY['4'].finalFile, (orig4) => {
    const d4 = JSON.parse(orig4);
    d4['31'][1] += ' “Kapanmamış tırnak.';
    fs.writeFileSync(REGISTRY['4'].finalFile, JSON.stringify(d4));
    const r4 = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(r4.code, 1, 'CLI --strict must exit 1 on unclosed quote at formerly exempted Vol 4 key 31.1');
  });
  withExactFileRestore(REGISTRY['4.5'].finalFile, (orig45) => {
    const d45 = JSON.parse(orig45);
    d45['12'][2] += ' “Kapanmamış tırnak.';
    fs.writeFileSync(REGISTRY['4.5'].finalFile, JSON.stringify(d45));
    const r45 = runCLI(['--volume', '4.5', '--strict'], false);
    assert.strictEqual(r45.code, 1, 'CLI --strict must exit 1 on unclosed quote at formerly exempted Vol 4.5 key 12.2');
  });
  for (const [vol, set] of Object.entries(KNOWN_NESTED_QUOTES)) {
    const data = JSON.parse(fs.readFileSync(REGISTRY[vol].finalFile, 'utf8'));
    for (const key of set) {
      const [pg, idxStr] = key.split('.');
      const text = data[pg] && data[pg][Number(idxStr)];
      assert.strictEqual(typeof text, 'string', `KNOWN_NESTED_QUOTES[${vol}] stale index ${key} does not exist`);
      assert.strictEqual(hasNestedDoubleQuotes(text), true, `KNOWN_NESTED_QUOTES[${vol}] ${key} is no longer nested`);
    }
  }
  for (const [vol, set] of Object.entries(KNOWN_REGISTER_EXCEPTIONS)) {
    const data = JSON.parse(fs.readFileSync(REGISTRY[vol].finalFile, 'utf8'));
    for (const key of set) {
      const [pg, idxStr] = key.split('.');
      const text = data[pg] && data[pg][Number(idxStr)];
      assert.strictEqual(typeof text, 'string', `KNOWN_REGISTER_EXCEPTIONS[${vol}] stale index ${key} does not exist`);
      assert.strictEqual(
        hasSamaSenMismatch(text) || hasSenSizCollision(text),
        true,
        `KNOWN_REGISTER_EXCEPTIONS[${vol}] ${key} is no longer a register exception`
      );
    }
  }

  console.log('  ✓ Apostrophe-aware inner single-quote masking and KNOWN_* exception audit verified');
}

function testCanonicalCorpusNotesAndChapterGates() {
  console.log('Testing canonical corpus retirement of data/quality, insert_notes --check, and clean-checkout chapter gates...');
  const { VOLUME_KEYS, VOLUMES: REGISTRY } = require(path.join(ROOT, 'scripts', 'lib', 'volumes.js'));
  const { chaptersOf } = require(path.join(ROOT, 'scripts', 'qc', 'chapters.js'));

  // 1. Shadow data/quality/ and retired scripts must not exist
  assert.strictEqual(fs.existsSync(path.join(ROOT, 'data', 'quality')), false, 'data/quality/ must be retired');
  assert.strictEqual(fs.existsSync(path.join(ROOT, 'scripts', 'fix_quality.js')), false, 'scripts/fix_quality.js must be retired');
  assert.strictEqual(fs.existsSync(path.join(ROOT, 'scripts', 'apply_tn_notes.js')), false, 'scripts/apply_tn_notes.js must be retired');

  // 2. insert_notes.js --check passes on canonical corpus and exits 1 when a required ÇN: note is missing
  const insertNotesScript = path.join(ROOT, 'scripts', 'insert_notes.js');
  const notesOk = execFileSync(process.execPath, [insertNotesScript, '--check'], { cwd: ROOT, encoding: 'utf8' });
  assert(notesOk.includes('eksiksiz'), 'insert_notes.js --check must pass on canonical corpus');

  withExactFileRestore(REGISTRY['4'].finalFile, (orig4) => {
    const d4 = JSON.parse(orig4);
    d4['15'] = d4['15'].filter((p) => !String(p).startsWith('ÇN:'));
    fs.writeFileSync(REGISTRY['4'].finalFile, JSON.stringify(d4));
    let exitedOne = false;
    try {
      execFileSync(process.execPath, [insertNotesScript, '--check'], { cwd: ROOT, encoding: 'utf8', stdio: 'pipe' });
    } catch (err) {
      exitedOne = (err.status || 1) === 1;
    }
    assert.strictEqual(exitedOne, true, 'insert_notes.js --check must exit 1 when a required ÇN: note is missing');
  });

  // 3. Canonical 147 chapters resolve without public/books/ and invalid --bolum exits 1
  const totalChapters = VOLUME_KEYS.reduce((sum, k) => sum + chaptersOf(k).length, 0);
  assert.strictEqual(totalChapters, 147, `Expected 147 canonical chapters across 11 volumes, got ${totalChapters}`);

  const argoPass = execFileSync(
    process.execPath,
    [path.join(ROOT, 'scripts', 'qc', 'argo.js'), '--vol', '10', '--bolum', 'Bölüm 8', '--check'],
    { cwd: ROOT, encoding: 'utf8' }
  );
  assert(argoPass.includes('✓ Argo sadakati'), 'argo.js --vol 10 --bolum "Bölüm 8" --check must succeed');

  const capsPass = execFileSync(
    process.execPath,
    [path.join(ROOT, 'scripts', 'qc', 'caps.js'), '--vol', '9', '--bolum', '3', '--check'],
    { cwd: ROOT, encoding: 'utf8' }
  );
  assert(capsPass.includes('✓ Büyük harf sadakati'), 'caps.js --vol 9 --bolum 3 --check must succeed');

  for (const [scriptName, extraArgs] of [
    ['argo.js', ['--vol', '10', '--bolum', 'Olmayan Bölüm', '--check']],
    ['caps.js', ['--vol', '9', '--bolum', 'Olmayan Bölüm', '--check']],
    ['deep.js', ['--vol', '4', '--bolum', 'Olmayan Bölüm']],
    ['clean.js', ['--vol', '4', '--bolum', 'Olmayan Bölüm']],
  ]) {
    let failed = false;
    try {
      execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'qc', scriptName), ...extraArgs], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (err) {
      failed = (err.status || 1) === 1;
    }
    assert.strictEqual(failed, true, `${scriptName} must exit 1 when --bolum does not match any chapter`);
  }

  console.log('  ✓ Shadow overrides retired, ÇN: footnote gate verified, and 147-chapter QC tools verified');
}

function testSourceLigatureArgoAndAuditMeaningSemanticGates() {
  console.log('Testing en_quality ligature detection, argo sarcastic-hell rejection, and audit_meaning --check diagnostics...');
  const os = require('os');
  const { spawnSync } = require('child_process');
  const { analyse, findLigaturePages } = require(path.join(ROOT, 'scripts', 'qc', 'en_quality.js'));
  const { evaluatePageArgo, TR_STRONG } = require(path.join(ROOT, 'scripts', 'qc', 'argo.js'));
  const { detectPairMeaningIssues, auditAllVolumes, hasTurkishRejectionOrNegation } = require(
    path.join(ROOT, 'scripts', 'qc', 'audit_meaning.js')
  );

  // 1) en_quality.js detects uncleaned ff, ffi, and dropped-f stems while allowing valid words & three-dot ellipses
  assert(analyse('She was in a dif erent class.').includes('kopuk ligatür'), 'Uncleaned ff stem must fail en_quality');
  assert(analyse('A student council of icer spoke.').includes('kopuk ligatür'), 'Uncleaned ffi stem must fail en_quality');
  assert(analyse('“Take of .” “*Snif *” Pf t!?').includes('kopuk ligatür'), 'Dropped-f tokens must fail en_quality');
  assert(!analyse('something she would be made fun of ...').includes('kopuk ligatür'), 'Three-dot of ... must pass en_quality');
  assert(!analyse('A brief sigh of relief, if you ask me.').includes('kopuk ligatür'), 'Valid single-f words must pass en_quality');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-enq-'));
  try {
    const sampleSrc = path.join(tmpDir, 'source.json');
    fs.writeFileSync(
      sampleSrc,
      JSON.stringify([
        { page: 1, text: 'A brief moment of relief ...' },
        { page: 2, text: 'falling of the horse!' },
      ])
    );
    const ligHits = findLigaturePages(sampleSrc);
    assert.strictEqual(ligHits.length, 1);
    assert.strictEqual(ligHits[0].page, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 2) argo.js rejects literal cehennem on sarcastic English hell denials
  assert(!TR_STRONG.includes('cehennem'), 'Literal cehennem must not be in TR_STRONG');
  const calqueHell1 = evaluatePageArgo('“Like hell it is!”', '“Cehennem gibi!”');
  assert.strictEqual(calqueHell1.trS.n, 0, 'Cehennem gibi must not count as strong Turkish slang');
  assert.strictEqual(calqueHell1.hellCalque, true, 'Cehennem gibi on Like hell must flag hellCalque');
  const calqueHell2 = evaluatePageArgo('“Huh? No way in hell.”', '“Ha? Cehennemde olamaz.”');
  assert.strictEqual(calqueHell2.hellCalque, true, 'Cehennemde olamaz on No way in hell must flag hellCalque');
  const calqueHell3 = evaluatePageArgo('“The hell I will!”', '“Cehennem gibi yaparım!”');
  assert.strictEqual(calqueHell3.hellCalque, true, 'Literal cehennem on The hell denial must flag hellCalque');
  const questionHell = evaluatePageArgo('“The hell are you saying?”', '“Sen ne diyorsun?”');
  assert.strictEqual(questionHell.hellCalque, false, 'Interrogative The hell are you saying must not flag hellCalque');
  const idiomaticHell = evaluatePageArgo('“Like hell it is!”', '“Ne münasebet be!”');
  assert.strictEqual(idiomaticHell.hellCalque, false);
  assert.strictEqual(idiomaticHell.deficit, 0, 'Idiomatic rejection must satisfy mild hell without deficit');

  // 3) audit_meaning.js unit diagnostics across all required semantic defect classes
  assert(detectPairMeaningIssues('“Like hell it is!”', '“Cehennem gibi!”').some((x) => x.kind === 'sarcastic-hell-calque'));
  assert(detectPairMeaningIssues('“Like hell we can, idiot.”', '“Yapabiliriz, aptal.”').some((x) => x.kind === 'sarcastic-hell-polarity-flip'));
  assert(detectPairMeaningIssues('“Huh? No way in hell.”', '“Ha? Cehennemde olamaz.”').some((x) => x.kind === 'sarcastic-hell-calque'));
  assert(detectPairMeaningIssues('Gentleman my ass!', 'Beyefendi kıçım!').some((x) => x.kind === 'my-ass-calque'));
  assert.deepStrictEqual(
    detectPairMeaningIssues('I finally got off my ass.', 'Sonunda kıçımı kaldırdım.'),
    [],
    'Physical idiom got off my ass must not trigger sarcastic my-ass calque'
  );
  assert(detectPairMeaningIssues('—Yeah, as if.', '—Evet sanki.').some((x) => x.kind === 'standalone-as-if-calque'));
  assert.deepStrictEqual(
    detectPairMeaningIssues('It was as if Masachika were alone.', 'Sanki Masachika yalnızdı.'),
    [],
    'Non-standalone It was as if must not trigger standalone-as-if-calque'
  );
  assert(
    detectPairMeaningIssues('both girls obeyed this quote unquote referee.', 'iki kız da hakemin bu alıntısız alıntısına uydu.').some(
      (x) => x.kind === 'quote-unquote-calque'
    )
  );
  assert.deepStrictEqual(
    detectPairMeaningIssues('both girls obeyed this quote unquote referee.', 'iki kız da bu sözüm ona hakeme itaat etti.'),
    []
  );
  assert(
    detectPairMeaningIssues(
      'The thought had barely crossed his mind when Nonoa split off from Alisa.',
      'Nonoa Alisa’dan ayrıldığında bu düşünce aklından bile geçmemişti.'
    ).some((x) => x.kind === 'barely-when-inversion')
  );
  assert.deepStrictEqual(
    detectPairMeaningIssues(
      'The thought had barely crossed his mind when Nonoa split off from Alisa.',
      'Bu düşünce daha yeni aklından geçmişti ki Nonoa Alisa’dan ayrıldı.'
    ),
    []
  );
  assert(
    detectPairMeaningIssues(
      'Much less would an ordinary student dare interfere with the organization.',
      'Sıradan bir öğrencinin organizasyona çok daha az müdahale etmeye cesareti vardır.'
    ).some((x) => x.kind === 'much-less-polarity-flip')
  );
  assert(detectPairMeaningIssues('“Saa-kun… *sniff*…”', '“Saa-kun… *nif*…”').some((x) => x.kind === 'leaked-nif-token'));

  // 3b) Role, grade, and kinship calque detectors (all 6 subcategories)
  assert(
    detectPairMeaningIssues(
      'That day, Ayano gained a secret she could never share with her mistress.',
      'O gün Ayano, metresiyle asla paylaşamayacağı bir sırrı elde etti.'
    ).some((x) => x.kind === 'mistress-metres-calque'),
    'mistress -> metres must trigger mistress-metres-calque'
  );
  assert(
    detectPairMeaningIssues(
      'She wanted to do a shoulder massage for her master, who was exhausted.',
      'Yorgun olan ustasına omuz masajı yapmak istedi.'
    ).some((x) => x.kind === 'master-usta-calque'),
    'retainer master -> usta must trigger master-usta-calque'
  );
  assert(
    detectPairMeaningIssues(
      '“So we can write Nonoa’s and Master’s name here~”',
      '“Böylece Nonoa’nın ve Master’ın adını buraya yazabiliriz~”'
    ).some((x) => x.kind === 'master-usta-calque'),
    'untranslated Master in TR must trigger master-usta-calque'
  );
  assert(
    detectPairMeaningIssues(
      '“Well, I guess that’s typical for seniors.”',
      '“Eh, sanırım bu yaşlılar için tipik bir durum.”'
    ).some((x) => x.kind === 'age-epithet-calque'),
    'school senior -> yaşlılar must trigger age-epithet-calque'
  );
  assert(
    detectPairMeaningIssues(
      '“Waaah, poor ol’ Elena-senpai feels so lonely~!”',
      '“Waah, zavallı ihtiyar Elena-senpai kendini çok yalnız hissediyor~!”'
    ).some((x) => x.kind === 'age-epithet-calque'),
    'ol’ epithet -> ihtiyar must trigger age-epithet-calque'
  );
  assert(
    detectPairMeaningIssues(
      'More than half of the staff were older than Masachika.',
      'Personelin yarısından fazlası Masachika’dan yaşlıydı.'
    ).some((x) => x.kind === 'age-epithet-calque'),
    'teen older than -> yaşlıydı must trigger age-epithet-calque'
  );
  assert(
    detectPairMeaningIssues(
      '“That leaves us four third-years…” Masachika uttered.',
      '“Bu bize dört üçüncü yıl bırakıyor…” diye söylendi Masachika.'
    ).some((x) => x.kind === 'school-grade-year-calque'),
    'third-years -> üçüncü yıl must trigger school-grade-year-calque'
  );
  assert(
    detectPairMeaningIssues(
      '“Should we start with the first years?”',
      '“O halde ilk yıllarla mı başlamalıyız?”'
    ).some((x) => x.kind === 'school-grade-year-calque'),
    'first years -> ilk yıllarla must trigger school-grade-year-calque'
  );
  assert(
    detectPairMeaningIssues(
      'Masachika greeted his upperclassman politely.',
      'Masachika alt sınıf öğrencisini kibarca selamladı.'
    ).some((x) => x.kind === 'school-rank-inversion'),
    'upperclassman -> alt sınıf must trigger school-rank-inversion'
  );
  assert(
    detectPairMeaningIssues(
      'Elena teased her underclassman in the council room.',
      'Elena konsey odasında üst sınıf öğrencisine takıldı.'
    ).some((x) => x.kind === 'school-rank-inversion'),
    'underclassman -> üst sınıf must trigger school-rank-inversion'
  );
  assert(
    detectPairMeaningIssues(
      'Tomohisa, his paternal grandfather, had once told him that he and Yumi were alike.',
      'Babasının büyükbabası Tomohisa bir keresinde ona kendisinin ve Yumi’nin birbirine benzediğini söylemişti.'
    ).some((x) => x.kind === 'kinship-shift'),
    'paternal grandfather -> Babasının büyükbabası must trigger kinship-shift'
  );
  assert(
    detectPairMeaningIssues('“Uncle… Naotaka?”', '“Amca… Naotaka?”').some((x) => x.kind === 'kinship-shift'),
    'Uncle Naotaka -> Amca must trigger kinship-shift'
  );
  assert(
    detectPairMeaningIssues(
      'the main character gives his remaining right hand to the headmaster’s granddaughter',
      'başkarakter kalan sağ elini müdür yardımcısının kızına verip'
    ).some((x) => x.kind === 'kinship-shift'),
    'headmaster’s granddaughter -> müdür yardımcısının kızı must trigger kinship-shift'
  );
  assert(
    detectPairMeaningIssues(
      '“No way you’ll cut it out as my sister-in-law if you’re already breaking down over something like this…”',
      '“Eğer zaten böyle bir şey yüzünden moralin bozulduysa, görümcem olmayı bırakmanın imkanı yok…”'
    ).some((x) => x.kind === 'kinship-shift'),
    'Yuki sister-in-law -> görümcem must trigger kinship-shift'
  );

  // 3c) Verified false-positive exclusions (all 6 craft, alumnus, armor, game-master, and temporal patterns)
  assert.deepStrictEqual(
    detectPairMeaningIssues(
      'The former student council president was a master of his craft, and the people gathered at the meeting listened to him with complete trust.',
      'Eski öğrenci konseyi başkanı işinin ustasıydı ve toplantıda toplanan insanlar onu tam bir güven ve inançla dinlediler.'
    ),
    [],
    'Craft idiom "master of his craft" must produce zero issues'
  );
  assert.deepStrictEqual(
    detectPairMeaningIssues(
      'After receiving an apology from Touya, the oldest and most senior member of the group spoke up on behalf of the others.',
      'Touya’dan özür aldıktan sonra grubun en yaşlı ve en kıdemli üyesi diğerleri adına konuştu.'
    ),
    [],
    'Elderly Raikokai alumnus "oldest and most senior member" must produce zero issues'
  );
  assert.deepStrictEqual(
    detectPairMeaningIssues(
      'I remember thinking it was really cool when I read about the master’s armor that had tiger embroidery.',
      'Ustanın kaplan işlemeli zırhını okuduğumda bunun gerçekten harika olduğunu düşündüğümü hatırlıyorum.'
    ),
    [],
    'Martial-arts "master’s armor" must produce zero issues'
  );
  assert.deepStrictEqual(
    detectPairMeaningIssues(
      '“Fufufu… resisting the game master’s plan to force you all to fight over snacks… Impressive.”',
      '“Fufufu… oyun ustasının hepinizi atıştırmalıklar için kavga etmeye zorlama planına direniyorum… Etkileyici.”'
    ),
    [],
    'Game master ("oyun ustasının") must produce zero issues'
  );
  assert.deepStrictEqual(
    detectPairMeaningIssues(
      'In the winter of our first year of high school, Kyotarou-san confessed his feelings to me, and we began dating.',
      'Lisedeki ilk yılımızın kışında Kyotarou-san bana duygularını itiraf etti ve çıkmaya başladık.'
    ),
    [],
    'Temporal "first year of high school" must produce zero issues'
  );
  assert.deepStrictEqual(
    detectPairMeaningIssues(
      'Finally, in the third year of serialization, I got to meet her in person.',
      'Serinin üçüncü yılında nihayet şahsen görüşme fırsatı buldum.'
    ),
    [],
    'Temporal "third year of serialization" must produce zero issues'
  );

  // 3d) Clause-scoped negation & verbal-negation false-positive exclusions
  for (const affirmativeWord of [
    'tamam',
    'komedi',
    'konuşmam',
    'başlamam',
    'yamamaya',
    'giymiş',
    'duymuş',
    'doğruymuş',
    'düşünmeden',
  ]) {
    assert.strictEqual(
      hasTurkishRejectionOrNegation(affirmativeWord),
      false,
      `hasTurkishRejectionOrNegation("${affirmativeWord}") must return false`
    );
  }
  assert(
    detectPairMeaningIssues(
      '“The hell I am!” he shouted without thinking.',
      '“Öyleyim!” diye bağırdı hiç düşünmeden.'
    ).some((x) => x.kind === 'sarcastic-hell-polarity-flip'),
    'Narrative düşünmeden outside quote must not mask affirmative flip inside The hell quote'
  );
  assert(
    detectPairMeaningIssues(
      '“Like hell we can!”',
      '“Tamam, yapabiliriz!”'
    ).some((x) => x.kind === 'sarcastic-hell-polarity-flip'),
    'Affirmative tamam inside quote must not mask sarcastic-hell-polarity-flip'
  );
  assert(
    detectPairMeaningIssues(
      '“The hell I will!”',
      '“Cehennem gibi yaparım!”'
    ).some((x) => x.kind === 'sarcastic-hell-calque'),
    'The hell denial with literal cehennem must trigger sarcastic-hell-calque'
  );
  assert.deepStrictEqual(
    detectPairMeaningIssues('“Kimishima… The hell are you saying?”', '“Kimishima… Sen ne diyorsun?”'),
    [],
    'Interrogative "The hell are you saying?" must not trigger sarcastic-hell-polarity-flip'
  );

  // 3e) Expanded barely...before, barely stopped, couldn't bring, only for, didn't just, Anything but, Tell me about it, and ordinal calques
  assert(
    detectPairMeaningIssues(
      'Masachika—who had barely even stepped a foot into the room before being ambushed—muffled a strained voice.',
      'Pusuya düşürülmeden önce odaya bir adım bile atmamış olan Masachika boğuk bir ses çıkardı.'
    ).some((x) => x.kind === 'barely-when-inversion'),
    'barely ... before with participial -mamış olan must trigger barely-when-inversion'
  );
  assert(
    detectPairMeaningIssues(
      'He thought about asking the question he had barely stopped himself from asking Elena earlier.',
      'Daha önce Elena’ya sormaktan kendini alıkoyamadığı soruyu sormayı düşündü.'
    ).some((x) => x.kind === 'barely-when-inversion'),
    'barely stopped himself with alıkoyamadığı must trigger barely-when-inversion'
  );
  assert(
    detectPairMeaningIssues(
      'Alisa just simply couldn’t bring herself to declare and insist that she’d stay by his side.',
      'Alisa onun yanında kalacağını beyan edip ısrar etmekten kendini alamıyordu.'
    ).some((x) => x.kind === 'couldnt-bring-inversion'),
    'couldn’t bring herself with kendini alamıyordu must trigger couldnt-bring-inversion'
  );
  assert(
    detectPairMeaningIssues(
      'Alisa had suggested she’d stay, only for Takeshi and Hikaru to bring her back with them.',
      'Alisa kalmayı önermişti… yalnızca Takeshi ve Hikaru için onu yanlarında geri getirmeleri için.'
    ).some((x) => x.kind === 'frustrative-only-for-calque'),
    'Frustrative only for translated as yalnızca ... için must trigger frustrative-only-for-calque'
  );
  assert(
    detectPairMeaningIssues(
      '“…Are you sure? He didn’t just nod because you asked a question, and went along with it without thinking?”',
      '“…Emin misin? Bir soru sorduğun için başını sallamadı ve hiç düşünmeden soruyu kabul etti?”'
    ).some((x) => x.kind === 'didnt-just-polarity-flip'),
    'didn’t just ... because split negation must trigger didnt-just-polarity-flip'
  );
  assert(
    detectPairMeaningIssues(
      '“Wait, not the basement! Anything but the basement!”',
      '“Bir dakika, bodrum değil! Bodrum dışında her şey!”'
    ).some((x) => x.kind === 'anything-but-calque'),
    'Anything but -> dışında her şey must trigger anything-but-calque'
  );
  assert(
    detectPairMeaningIssues(
      '“Tell me about it. Good dancers always do their own thing.”',
      '“Bana anlat. İyi dansçılar her zaman bildiklerini okur.”'
    ).some((x) => x.kind === 'tell-me-about-it-calque'),
    'Tell me about it. -> Bana anlat. must trigger tell-me-about-it-calque'
  );
  for (const [enOrd, trOrd] of [
    ['“We’ll have to tell you,” the former mused.', '“Sana söylememiz gerekecek,” eskisi düşündü.'],
    ['The culprits were among the former’s supporters.', 'Failler eskinin destekçileri arasındaydı.'],
    ['“Yeah?” the former answered.', '“Evet?” ilki cevap verdi.'],
    ['“Really,” the former said.', 'İlki, “Gerçekten,” dedi.'],
    ['“Is this it?” the former inquired.', '“Bu o mu?” birincisi sordu.'],
    ['“Hm?” the latter replied.', '“Hım?” ikincisi cevap verdi.'],
    ['The latter met her gaze.', 'İkincisi bakışlarıyla karşılaştı.'],
  ]) {
    assert(
      detectPairMeaningIssues(enOrd, trOrd).some((x) => x.kind === 'ordinal-referent-calque'),
      `Pronominal ordinal calque must trigger ordinal-referent-calque for: ${trOrd}`
    );
  }
  assert.deepStrictEqual(
    detectPairMeaningIssues('“Of course, the former. I am not a masochist.”', '“Elbette birincisi. Ben mazoşist değilim.”'),
    [],
    'Exempted Vol 8 s.81.10 "Of course, the former. I am not a masochist." must produce zero issues'
  );

  // 3b) All 15 false-friend and idiom-calque rules detect mistranslations while preserving valid loanwords & literal contexts
  const falseFriendAndIdiomCases = [
    ['Casting a slightly sympathetic glance at Elena.', 'Elena’ya biraz sempatik bir bakış attı.', 'sympathetic-sempatik-false-friend'],
    ['Unbeknownst to them, a shadowy figure observed them.', 'Onların haberi olmadan gölgeli bir figür onları gözlemledi.', 'figure-figur-false-friend'],
    ['The darkness sent a blend of nervousness and excitement.', 'Karanlık vücudunda garip bir sinirlilik ve heyecan dolaştırdı.', 'nervous-sinirli-false-friend'],
    ['Following a D1 college American football tackle.', 'D1 kolejindeki Amerikan futbolu müdahalesinin ardından.', 'college-kolej-false-friend'],
    ['I didn’t see any burnt, intoxicated dishes.', 'Yanmış ya da sarhoş gibi görünen yemeklere rastlamadım.', 'intoxicated-sarhos-false-friend'],
    ['She is a fundamentally sensible person.', 'Özünde çok hassas bir insan.', 'sensible-sensitive-false-friend'],
    ['She is actually quite sensitive about that.', 'Bu konuda aslında oldukça mantıklı.', 'sensible-sensitive-false-friend'],
    ['Masachika asked back with a straight face.', 'Masachika düz bir yüzle sordu.', 'straight-face-calque'],
    ['“I see, my bad.”', '“Anlıyorum, kötüyüm.”', 'my-bad-calque'],
    ['It had become second nature to her.', 'Bu onun ikinci doğası hâline gelmişti.', 'second-nature-calque'],
    ['I wouldn’t have gone out of my way to demand a recount.', 'Yeniden sayım talep etmek için yolumdan çıkmazdım.', 'go-out-of-way-calque'],
    ['As if to throw cold water on the wave of sympathy.', 'Sanki anlayış dalgasına soğuk su serpmek istercesine.', 'cold-water-calque'],
    ['She quickly looked away and muttered under her breath.', 'Hemen bakışlarını çevirdi ve nefesinin altında mırıldandı.', 'under-breath-calque'],
    ['“Takeshi, read the room.”', '“Takeshi, odayı oku.”', 'read-the-room-calque'],
    ['“Phew… well, let’s call it a day for now.”', '“Oh… peki, şimdilik buna bir gün diyelim.”', 'call-it-a-day-calque'],
    ['Someone eventually addressed the elephant in the room.', 'Sonunda birisi odadaki file seslendi.', 'elephant-in-room-calque'],
  ];
  for (const [enCase, trCase, expectedKind] of falseFriendAndIdiomCases) {
    const found = detectPairMeaningIssues(enCase, trCase);
    assert(
      found.some((x) => x.kind === expectedKind),
      `Expected ${expectedKind} for "${trCase}", got: ${JSON.stringify(found)}`
    );
  }

  const falseFriendValidExclusions = [
    ['My parents were perfect leading figures of the Suou family.', 'Annem ve babam Suou ailesinin mükemmel lider figürleriydi.'],
    ['He remained an unwavering public figure to the end.', 'Sonuna kadar sarsılmaz bir halk figürü olarak kaldı.'],
    ['The pitiful figure of a father who loved his daughter.', 'Kızını ölesiye seven acınası bir baba figürü ortaya çıktı.'],
    ['When it comes to character figures in particular, Alya looks great.', 'Özellikle karakter figürlerinde Alya harika görünüyor.'],
    ['The day after the “Maria intoxication incident,” everyone gathered.', '“Maria sarhoşluğu olayının” ertesi günü herkes toplandı.'],
    ['What if, in her intoxicated state, Maria mistakenly called him that?', 'Ya sarhoş hâlindeki Maria yanlışlıkla ona öyle seslenirse?'],
    ['She’s actually shy and sensitive, yet a fundamentally sensible person.', 'Aslında utangaç ve hassas ama özünde sağduyulu bir insan.'],
    ['I didn’t see any burnt, intoxicated dishes.', 'Yanmış ya da alkollü yemeklere rastlamadım.'],
    ['“I see, my bad.”', '“Anlıyorum, benim hatam.”'],
    ['As if to throw cold water on the wave of sympathy.', 'Salondaki o anlayış dalgasının üzerine buz gibi bir hava çöktürdü.'],
  ];
  for (const [enClean, trClean] of falseFriendValidExclusions) {
    assert.deepStrictEqual(
      detectPairMeaningIssues(enClean, trClean),
      [],
      `Valid loanword or clean translation must not be flagged: "${trClean}"`
    );
  }

  // 3f) Gesture polarity & bilingual sense inversion rules (6 rules + physical/literal exclusions)
  const gestureAndSenseCases = [
    ['However, Yuki shook her head.', 'Ancak Yuki başını salladı.', 'head-shake-polarity-flip'],
    [
      'No one nodded in response. Exchanging glances, they all shook their heads.',
      'Cevap olarak kimse başını sallamadı. Bakışlarını değiştirerek hepsi başlarını salladı.',
      'head-shake-polarity-flip',
    ],
    [
      'But since Alisa hadn’t done anything of the sort, she shook her own head.',
      'Ancak Alisa böyle bir şey yapmadığı için kafasını salladı.',
      'head-shake-polarity-flip',
    ],
    [
      'According to Ayano, who’d been nursing Yuki all night with Natsu, her fever had already subsided.',
      'Bütün gece Yuki’yi Natsu’yla birlikte emziren Ayano’ya göre ateşi çoktan düşmüştü.',
      'nursing-emzir-inversion',
    ],
    [
      '“Whom would you like to be nursed by, Masachika-sama?”',
      '“Kimin tarafından emzirilmesini istersin, Masachika-sama?”',
      'nursing-emzir-inversion',
    ],
    [
      'Masachika continued to update himself with black history one after another.',
      'Masachika birbiri ardına siyah tarihle ilgili bilgileri öğrenmeye devam etti.',
      'black-history-calque',
    ],
    [
      'Masachika returned to the topic when reminded of his black history.',
      'Masachika, siyah geçmişi hatırlatıldığında konuya geri döndü.',
      'black-history-calque',
    ],
    [
      'And thus, the student council president quietly got a painful dose of black-history cringe.',
      'Ve böylece, öğrenci konseyi başkanı sessizce acı verici bir dozda kara tarih utancına maruz kaldı.',
      'black-history-calque',
    ],
    [
      'It couldn’t be helped, after all. They were opposing candidates.',
      'Sonuçta yardım edilemezdi. Adaylara karşı çıkıyorlardı.',
      'cant-be-helped-inversion',
    ],
    [
      'It can’t be helped if it just can’t be helped, I guess.',
      'Eğer yardım edilemiyorsa, yardım da edilemez sanırım.',
      'cant-be-helped-inversion',
    ],
    [
      '“Whoaaa, that’s incredibleee~” Alisa remarked, unable to help as she marveled in amazement as well.',
      '“Vay be, bu inanılmaz~” diye belirtti Alisa, kendisi de şaşkınlıktan hayrete düştüğü için yardım edemedi.',
      'cant-be-helped-inversion',
    ],
    ['“... Nee, Masachika-kun.”', '“…Hayır, Masachika-kun.”', 'nee-hayir-inversion'],
    ['“Nee~ could this be the person Maria onee-chan mentioned a lot?”', '“Hayır〜 bu Maria onee-chan’ın en çok bahsettiği kişi olabilir mi?”', 'nee-hayir-inversion'],
    ['Touya crossed his arms as he thoughtfully hummed.', 'Touya düşünceli bir tavırla mırıldanırken kollarını çaprazladı.', 'crossed-arms-calque'],
    ['Elena then hurriedly crossed both her arms to cover her body in a panic.', 'Elena, ardından panikle iki kolunu göğsünde çaprazlayıp kendini kapattı.', 'crossed-arms-calque'],
  ];
  for (const [enCase, trCase, expectedKind] of gestureAndSenseCases) {
    const found = detectPairMeaningIssues(enCase, trCase);
    assert(
      found.some((x) => x.kind === expectedKind),
      `Expected ${expectedKind} for "${trCase}", got: ${JSON.stringify(found)}`
    );
  }

  const gestureAndSenseExclusions = [
    // Qualified head-shakes & 9.5:13.0 nod-vs-head-shake distinction
    ['However, Yuki shook her head.', 'Ancak Yuki başını iki yana salladı.'],
    ['No one nodded in response. Exchanging glances, they all shook their heads.', 'Cevap olarak kimse başını sallamadı. Birbirlerine bakışarak hepsi başlarını iki yana salladılar.'],
    ['Alisa shook her head firmly.', 'Alisa hayır anlamında başını salladı.'],
    ['Masachika shook his head slowly.', 'Masachika başını olumsuz anlamda salladı.'],
    // 4:60.0 physical hair-shake after undoing twintails
    [
      'She then took off her twintail hairstyle, shook her head lightly, and spoke to Sayaka with a graceful smile.',
      'Peşinden ikiz kuyruk saç stilini çözdü, başını hafifçe salladı ve zarif bir gülümsemeyle Sayaka’ya seslendi.',
    ],
    // 4:211.2 physical jostling of sleeping head on shoulder
    [
      'For now, the first thing he had to do was to take care of Maria’s head resting on his shoulder. No matter which way he went, shaking her head was something Masachika had to avoid.',
      'Her şeyden önce omzunu Maria’nın başının altından dikkatlice çekmeliydi, başını sallamaktan kaçınmalıydı.',
    ],
    // 6:51.14 stuffed animal shaking its head after cork bullet hit
    [
      'Masachika hit it cleanly on the forehead and it just shook its head a little.',
      'Masachika alnına açıkça vurdu ve o yalnızca başını hafifçe salladı.',
    ],
    // 7:153.5 literal active-voice help sentence
    [
      'Just as he was about to explain that she couldn’t help them, Masachika suddenly realized something.',
      'Tam onlara yardım edemeyeceğini açıklamak üzereyken Masachika aniden bir şeyin farkına vardı.',
    ],
    // Valid clean rewrites for the other 5 rules
    ['According to Ayano, who’d been nursing Yuki all night with Natsu, her fever had already subsided.', 'Bütün gece Natsu’yla birlikte Yuki’ye bakan Ayano’ya göre ateşi çoktan düşmüştü.'],
    ['Masachika returned to the topic when reminded of his black history.', 'Masachika, utanç verici geçmişi hatırlatıldığında konuya geri döndü.'],
    ['It couldn’t be helped, after all.', 'Sonuçta elde değildi.'],
    ['“... Nee, Masachika-kun.”', '“…Şey, Masachika-kun.”'],
    ['“Ow, that hurts, Sumire-nee-san!”', '“Hayır, canım acıyor Sumire-nee-san!”'],
    ['Touya crossed his arms as he thoughtfully hummed.', 'Touya düşünceli bir tavırla mırıldanırken kollarını kavuşturdu.'],
  ];
  for (const [enClean, trClean] of gestureAndSenseExclusions) {
    assert.deepStrictEqual(
      detectPairMeaningIssues(enClean, trClean),
      [],
      `Valid exclusion or clean translation must not be flagged: "${trClean}"`
    );
  }

  // 3c) Polysemy, additional idiom calques, and "It's not like..." polarity/calque rules (12 rules)
  const polysemyIdiomAndNotLikeCases = [
    ['“The first round will be decided with… their laps!”', '“İlk tur… onların turlarıyla belirlenecek!”', 'lap-tur-polysemy'],
    ['“Hold it,” Miyabi stopped her flat with a reproachful stare.', '“Durun,” Miyabi sitemkar bir bakışla dairesini durdurdu.', 'flat-daire-polysemy'],
    ['“Seriously, we’re getting treated?!”', '“Cidden, tedavi mi görüyoruz?!”', 'treat-tedavi-polysemy'],
    ['“Maybe it was careless of you to accept the date…”', '“Belki de tarihi kabul etmek dikkatsizliğindi…”', 'date-tarih-polysemy'],
    ['“It’s a relief that you’re so dense… Well, I’m fine now.”', '“Bu kadar yoğun olman beni rahatlattı… Eh, artık iyiyim.”', 'dense-yogun-polysemy'],
    ['As soon as first period class ended, classmates crowded around Masachika.', 'Birinci dönem dersi biter bitmez sınıf arkadaşları Masachika’nın etrafında toplandılar.', 'period-donem-polysemy'],
    ['Masachika casually lied with a poker face.', 'Masachika, poker yüzüyle kayıtsızca yalan söyledi.', 'poker-face-calque'],
    ['Plus, it’s not like I was the only one kept in the dark…', 'Ayrıca, karanlıkta kalan tek kişi ben değildim…', 'in-the-dark-calque'],
    ['these two might just cast blank votes at this rate.', 'bu ikisi bu oranda boş oy verebilirler.', 'at-this-rate-calque'],
    ['Maria didn’t seem like she would walk towards the sofa at this rate.', 'Maria bu hızla kanepeye doğru yürüyecek gibi görünmüyordu.', 'at-this-rate-calque'],
    ['“Oh, don’t mention it, Kuzecchi.”', '“Ah, bundan bahsetme Kuzecchi.”', 'dont-mention-it-calque'],
    ['Yuki continued to grin from ear to ear.', 'Yuki kulaktan kulağa sırıtmaya devam etti.', 'ear-to-ear-calque'],
    ['“Hm? It’s not like I want to.”', '“Hm? İstediğim gibi değil.”', 'not-like-calque'],
    ['“It’s not like I wasn’t satisfied with your work and cheated on you with another maid...”', '“İşinden memnun olmadığım ve seni başka bir hizmetçiyle aldatmadığım söylenemez…”', 'not-like-polarity-flip'],
    ['“What the hell? It’s not like that’s what we came here for in the first place.”', '“Ne olmuş? Zaten başta bunun için gelmedik mi.”', 'not-like-polarity-flip'],
    ['Masachika gave a wry smile.', 'Masachika alaycı bir gülümsemeyle karşılık verdi.', 'wry-smile-calque'],
    ['To Sayaka’s revelation, Masachika widened his eyes in shock.', 'Sayaka’nın açıklaması üzerine Masachika şaşkınlıkla gözlerini genişletti.', 'eyes-widened-calque'],
    ['Snorting lightly, Alisa pushed the bottle towards Masachika and turned on her heel.', 'Alisa hafifçe homurdanarak şişeyi Masachika’ya doğru itti ve topuklarının üzerinde döndü.', 'turned-on-heel-calque'],
    ['“Quite right, the class chair has a different look……!”', '“Çok doğru, sınıf sandalyesinin farklı bir görünümü var……!”', 'class-chair-polysemy'],
    ['Sloppy, frequently has bed hair, always looking at my chest.', 'Özensiz, sık sık yatakta kılları var, her zaman göğsüme bakıyor.', 'bed-hair-calque'],
    ['Without realizing it, Alisa was falling right into Nonoa’s trap.', 'Alisa istem dışı doğrudan Nonoa’nın tuzağına düşüyordu.', 'without-realizing-calque'],
    ['“And your band outfit was super cool too!”', '“Ve bando kıyafetiniz de çok güzeldi!”', 'band-outfit-bando-false-friend'],
    ['“I wouldn’t mix personal and class matters like that.”', '“Kişisel meseleleri sınıfsal meselelerle karıştırmazdım.”', 'class-matters-sinifsal-false-friend'],
    ['“Alya gets intimidated by high-spirited people.”', '“Alya yüksek ruhlu insanlardan korkan biri.”', 'high-spirited-calque'],
    ['“Now, now.”', '“Şimdi, şimdi.”', 'now-now-calque'],
    ['across the distance of a dozen meters.', 'bir düzine metrelik mesafe boyunca.', 'dozen-measure-calque'],
    ['memories from several dozen minutes ago flashed through his mind.', 'birkaç düzine dakika öncesine ait anılar zihninde canlandı.', 'dozen-measure-calque'],
    ['Borrowing from a stranger is impossible.', 'Bir yabancıdan borç almak imkânsızdır.', 'scavenger-borrow-loan-false-friend'],
  ];
  for (const [enCase, trCase, expectedKind] of polysemyIdiomAndNotLikeCases) {
    const found = detectPairMeaningIssues(enCase, trCase);
    assert(
      found.some((x) => x.kind === expectedKind),
      `Expected ${expectedKind} for EN="${enCase}" / TR="${trCase}", got ${JSON.stringify(found)}`
    );
  }

  // Valid literal exclusions for the 18 rules must produce 0 false positives
  const polysemyAndNotLikeExclusions = [
    ['their dignified stride somehow resembled a victory lap.', 'attıkları vakur yürüyüşler bir bakıma zafer turunu andırıyordu.'],
    ['“The first round will be decided with… their laps!”', '“İlk tur… kucaklarıyla belirlenecek!”'],
    ['even when the release date got delayed', 'çıkış tarihi geciktiğinde bile'],
    ['“(After Hikaru’s treatment is done, please go back to the stage.)”', '“(Hikaru’nun tedavisi bittikten sonra lütfen sahneye dönün.)”'],
    ['The physical presence of Maria assaulted him with a violently dense intensity.', 'Maria’nın fiziksel varlığı ona şiddetli bir yoğunlukla saldırıyordu.'],
    ['“No, it’s not like that...”', '“Eh? Şey, olamaz… aşıkların el ele tutuşması gibi değil mi~? Utanç verici~”'],
    ['The exam period took place for two weeks.', 'Sınav dönemi iki hafta sürdü.'],
    ['Masachika gave a wry smile.', 'Masachika buruk bir gülümsemeyle karşılık verdi.'],
    ['She gave him a mocking smile.', 'Ona alaycı bir gülümsemeyle baktı.'],
    ['To Sayaka’s revelation, Masachika widened his eyes in shock.', 'Sayaka’nın açıklaması üzerine Masachika şaşkınlıkla gözlerini kocaman açtı.'],
    ['Snorting lightly, Alisa turned on her heel.', 'Alisa hafifçe homurdanarak arkasını döndü.'],
    ['“Quite right, the class chair has a different look……!”', '“Çok doğru, sınıf başkanının farklı bir görünümü var……!”'],
    ['Sloppy, frequently has bed hair.', 'Özensiz, sık sık dağınık uyku saçı oluyor.'],
    ['Without realizing it, Alisa fell into the trap.', 'Alisa farkına varmadan tuzağa düştü.'],
    ['He flinched involuntarily.', 'İstem dışı irkildi.'],
    ['“And your band outfit was super cool too!”', '“Ve grup kıyafetiniz de çok güzeldi!”'],
    ['“I wouldn’t mix personal and class matters like that.”', '“Kişisel meseleleri sınıf işleriyle karıştırmazdım.”'],
    ['“Alya gets intimidated by high-spirited people.”', '“Alya coşkulu insanlardan korkan biri.”'],
    ['“Now, now.”', '“Sakin ol, sakin ol.”'],
    ['across the distance of a dozen meters.', 'on küsur metrelik mesafe boyunca.'],
    ['Borrowing from a stranger is impossible.', 'Bir yabancıdan ödünç istemek imkânsızdır.'],
    ['He had to borrow money from a friend.', 'Bir arkadaşından borç almak zorunda kaldı.'],
  ];
  for (const [enClean, trClean] of polysemyAndNotLikeExclusions) {
    assert.deepStrictEqual(
      detectPairMeaningIssues(enClean, trClean),
      [],
      `Valid literal exclusion must not be flagged: "${trClean}"`
    );
  }

  // Page-scope fallback must catch cross-sentence merges even when DP pairs shift the clause
  const { auditVolumeMeaning } = require(path.join(ROOT, 'scripts', 'qc', 'audit_meaning.js'));
  const syntheticMergedViolations = auditVolumeMeaning('4.5', {
    srcPages: [
      {
        page: 1,
        text: '“Hello, Touya.”\n\n(Not to think about it.)\n\nMasachika remained silent and lightly placed his hand on Touya’s shoulder to convey his sympathy. Then Touya turned to walk up the stairs.',
      },
    ],
    trData: {
      '1': [
        '“Merhaba, Touya.” Masachika sessiz kaldı ve sempatisini göstermek için elini Touya’nın omzuna koydu.',
        '(Bunu düşünmemeliyim.)',
        'Sonra Touya merdivenlerden yukarı çıkmak için döndü.',
      ],
    },
  });
  assert(
    syntheticMergedViolations.some((v) => v.kind === 'sympathetic-sempatik-false-friend' && v.trKey === '1.0'),
    'Page-scope fallback must catch cross-sentence merged sympathetic-sempatik-false-friend'
  );

  // Glossary _disambiguation must inject new polysemy/idiom/polarity rules into buildLlmMessages
  const { buildLlmMessages } = require(path.join(ROOT, 'scripts', 'translate_llm.js'));
  const llmMsgs = buildLlmMessages(['Test sentence.']);
  const sysPrompt = llmMsgs[0].content;
  assert(
    sysPrompt.includes('[polysemy]') &&
      sysPrompt.includes('poker face') &&
      sysPrompt.includes("It's not like...") &&
      sysPrompt.includes('wry smile') &&
      sysPrompt.includes('eyes widened') &&
      sysPrompt.includes("turn on one's heel") &&
      sysPrompt.includes('class chair') &&
      sysPrompt.includes('bed hair') &&
      sysPrompt.includes('without realizing'),
    'buildLlmMessages must inject new _disambiguation entries from glossary.json'
  );

  // 4) Full 11-volume corpus passes auditAllVolumes() with zero violations and never writes data/audit_meaning.json
  const auditJsonPath = path.join(ROOT, 'data', 'audit_meaning.json');
  const hadAuditJson = fs.existsSync(auditJsonPath);
  const beforeAuditJson = hadAuditJson ? fs.readFileSync(auditJsonPath, 'utf8') : null;
  if (hadAuditJson) fs.chmodSync(auditJsonPath, 0o444);
  let fullReport;
  try {
    fullReport = auditAllVolumes();
  } finally {
    if (hadAuditJson) fs.chmodSync(auditJsonPath, 0o644);
  }
  assert.strictEqual(fullReport.ok, true, `Expected 0 semantic violations across Vols 4..12, got: ${JSON.stringify(fullReport.violations)}`);
  assert.strictEqual(
    fs.existsSync(auditJsonPath) ? fs.readFileSync(auditJsonPath, 'utf8') : null,
    beforeAuditJson,
    'audit_meaning.js must remain read-only and never modify or create data/audit_meaning.json'
  );

  // 5) Subprocess CLI --check failure diagnostics on audit_meaning.js and cli.js --strict
  const v5Path = path.join(ROOT, 'data5', 'paragraphs_final.json');
  withExactFileRestore(v5Path, (origV5) => {
    const d5 = JSON.parse(origV5);
    d5['165'][16] = '“…‘Kimin erkek arkadaşı var’ kıçımda.”';
    fs.writeFileSync(v5Path, JSON.stringify(d5));

    const auditFail = spawnSync(
      process.execPath,
      [path.join(ROOT, 'scripts', 'qc', 'audit_meaning.js'), '--vol', '5', '--check'],
      { cwd: ROOT, encoding: 'utf8' }
    );
    assert.strictEqual(auditFail.status, 1, 'audit_meaning.js --check must exit 1 on sarcastic denial calque');
    assert(auditFail.stderr.includes('my-ass-calque') && auditFail.stderr.includes('165.16'), 'audit_meaning.js --check must print offending key and kind');

    const cliFail = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(cliFail.code, 1, 'cli.js --strict must exit 1 when audit_meaning detects polarity/calque violation');
    assert(cliFail.out.includes('anlam / kutupluluk (polarity) ihlali'), 'cli.js --strict must report semantic polarity violation');
  });

  const v95Path = path.join(ROOT, 'data95', 'paragraphs_final.json');
  withExactFileRestore(v95Path, (origV95) => {
    const d95 = JSON.parse(origV95);
    d95['116'][7] = 'O gün Ayano, metresiyle asla paylaşamayacağı bir sırrı elde etti.';
    fs.writeFileSync(v95Path, JSON.stringify(d95));

    const roleAuditFail = spawnSync(
      process.execPath,
      [path.join(ROOT, 'scripts', 'qc', 'audit_meaning.js'), '--vol', '9.5', '--check'],
      { cwd: ROOT, encoding: 'utf8' }
    );
    assert.strictEqual(roleAuditFail.status, 1, 'audit_meaning.js --check must exit 1 on role/grade/kinship calque');
    assert(
      roleAuditFail.stderr.includes('mistress-metres-calque') && roleAuditFail.stderr.includes('116.7'),
      'audit_meaning.js --check must print offending key and mistress-metres-calque kind'
    );
  });

  const v10Path = path.join(ROOT, 'data10', 'paragraphs_final.json');
  withExactFileRestore(v10Path, (origV10) => {
    const d10 = JSON.parse(origV10);
    d10['216'][2] = 'Ah, pekâlâ, bunun böyle bitmesinin imkânı yok, diye düşündü özgüvenle, sanki sempati dalgasına soğuk su serpmek istercesine, seyircilerin çeşitli üyelerinden yorumlar yükselmeye başladı.';
    fs.writeFileSync(v10Path, JSON.stringify(d10));

    const calqueAuditFail = spawnSync(
      process.execPath,
      [path.join(ROOT, 'scripts', 'qc', 'audit_meaning.js'), '--vol', '10', '--check'],
      { cwd: ROOT, encoding: 'utf8' }
    );
    assert.strictEqual(calqueAuditFail.status, 1, 'audit_meaning.js --check must exit 1 on injected false-friend/idiom-calque');
    assert(
      calqueAuditFail.stderr.includes('sympathetic-sempatik-false-friend') &&
        calqueAuditFail.stderr.includes('cold-water-calque') &&
        calqueAuditFail.stderr.includes('216.2'),
      'audit_meaning.js --check must report sympathetic-sempatik-false-friend, cold-water-calque, and 216.2'
    );
  });

  console.log('  ✓ Source ligature, argo sarcastic-hell, and audit_meaning --check semantic gates verified');
}

function testCorpusContaminationAndHardenedQcGates() {
  console.log('Testing [1]:-[9]: footnote stripping/flagging, OCR acronym caps gate, doxx & source credit gates...');
  const os = require('os');
  const { notes } = require('../scripts/naturalize');
  const { TN_RE } = require('../scripts/qc/verify');
  const { AD_RE, scanSourceAds } = require('../scripts/qc/en_ads');

  // 1) naturalize.notes() strips standalone and inline [1]:-[9]: footnotes while preserving ÇN: and {...} whispers
  assert.strictEqual(notes('[1]: Japoncada dousen bakır tel demektir.'), '');
  assert.strictEqual(notes('“Ah, Rentsuku, değil mi?” [4]: Kurgusal seri adı.'), '“Ah, Rentsuku, değil mi?”');
  assert.strictEqual(notes('{Seni asla affetmeyeceğim…} [2]: Rusça fısıltı.'), '{Seni asla affetmeyeceğim…}');
  assert.strictEqual(notes('ÇN: “Sumire” menekşe anlamına gelir.'), 'ÇN: “Sumire” menekşe anlamına gelir.');

  // 2) verify.TN_RE flags [1]:-[9]: and TN:, while ignoring ÇN:
  for (let n = 1; n <= 9; n++) {
    assert.strictEqual(new RegExp(TN_RE.source, 'u').test(`[${n}]: Dipnot metni`), true, `TN_RE must match [${n}]:`);
  }
  assert.strictEqual(new RegExp(TN_RE.source, 'u').test('ÇN: Meşru çevirmen notu.'), false, 'TN_RE must not match ÇN:');
  assert.strictEqual(AD_RE.test('If you repost this we will doxx you.'), true, 'AD_RE must flag doxx threats');

  // 3) All non-legacy volumes (4.5 and 5..12) have zero source fan-credit/ad hits
  for (const vol of ['4.5', '5', '6', '7', '8', '9', '9.5', '10', '11', '12']) {
    assert.deepStrictEqual(scanSourceAds(vol), [], `Expected 0 source ad/credit hits in Vol ${vol}`);
  }

  // 4) caps.js --check passes cleanly and rejects removed OCR tokens (MMLC, NM, ASK, FTL)
  const capsClean = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'qc', 'caps.js'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.strictEqual(capsClean.status, 0, `caps.js --check must exit 0 on clean corpus: ${capsClean.stdout}`);

  const v95Path = path.join(ROOT, 'data95', 'paragraphs_final.json');
  withExactFileRestore(v95Path, (origV95) => {
    for (const ocrTok of ['MMLC', 'NM', 'ASK', 'FTL']) {
      const d = JSON.parse(origV95);
      d['16'][0] = `${ocrTok} SSSS~`;
      fs.writeFileSync(v95Path, JSON.stringify(d));
      const capsFail = spawnSync(
        process.execPath,
        [path.join(ROOT, 'scripts', 'qc', 'caps.js'), '--vol', '9.5', '--check'],
        { cwd: ROOT, encoding: 'utf8' }
      );
      assert.strictEqual(capsFail.status, 1, `caps.js --check must reject OCR uppercase token ${ocrTok}`);
      assert(capsFail.stdout.includes(ocrTok), `caps.js output must report ${ocrTok}`);
    }

    // 5) cli.js --strict flags [1]:-[9]: footnotes and doxx strings in paragraphs_final.json
    const dNote = JSON.parse(origV95);
    dNote['13'][0] = '[1]: Çevirmen dipnotu sızıntısı.';
    fs.writeFileSync(v95Path, JSON.stringify(dNote));
    const resNote = runCLI(['--volume', '9.5', '--strict'], false);
    assert.strictEqual(resNote.code, 1, '[1]: footnote must fail cli.js --strict');
    assert(resNote.out.includes('çevirmen notu'), 'cli.js must report çevirmen notu for [1]:');

    const dDoxx = JSON.parse(origV95);
    dDoxx['13'][0] = 'Paylaşanları doxxlayacağız.';
    fs.writeFileSync(v95Path, JSON.stringify(dDoxx));
    const resDoxx = runCLI(['--volume', '9.5', '--strict'], false);
    assert.strictEqual(resDoxx.code, 1, 'doxx threat must fail cli.js --strict');
    assert(resDoxx.out.includes('filigran / reklam sızıntısı'), 'cli.js must report filigran / reklam sızıntısı for doxx');
  });

  // 6) cli.js zero-tolerance source fan-credit gate fails when sourceFile contains credits/doxx (without mutating read-only source.json)
  const tmpSrc = path.join(os.tmpdir(), `alya-qc-src-credit-${process.pid}.json`);
  const tmpPreload = path.join(os.tmpdir(), `alya-qc-preload-${process.pid}.js`);
  try {
    const cleanSrc95 = JSON.parse(fs.readFileSync(path.join(ROOT, 'data95', 'source.json'), 'utf8'));
    cleanSrc95[0] = { ...cleanSrc95[0], text: 'TLed and Edited by: NaCl — do not repost or we will doxx you' };
    fs.writeFileSync(tmpSrc, JSON.stringify(cleanSrc95));
    fs.writeFileSync(
      tmpPreload,
      `const { VOLUMES } = require(${JSON.stringify(path.join(ROOT, 'scripts', 'lib', 'volumes.js'))});\n` +
        `VOLUMES['9.5'].sourceFile = ${JSON.stringify(tmpSrc)};\n`
    );
    const srcGateRes = spawnSync(
      process.execPath,
      ['-r', tmpPreload, CLI, '--volume', '9.5', '--strict'],
      { cwd: ROOT, encoding: 'utf8' }
    );
    assert.strictEqual(srcGateRes.status, 1, 'cli.js must exit 1 when source.json contains fan-credit or doxx text');
    assert(
      (srcGateRes.stdout + srcGateRes.stderr).includes('kaynak metinde fan-kredi / reklam sızıntısı'),
      'cli.js must report kaynak metinde fan-kredi / reklam sızıntısı'
    );
  } finally {
    if (fs.existsSync(tmpSrc)) fs.unlinkSync(tmpSrc);
    if (fs.existsSync(tmpPreload)) fs.unlinkSync(tmpPreload);
  }

  console.log('  ✓ [1]:-[9]: footnote, OCR acronym caps, doxx, and zero-tolerance source credit gates verified');
}

function testArgoAllahTanriSofteningPatchAndMultiVolLedgerGates() {
  console.log('Testing argo Allah/Tanrım/softening/hayır gates, stateless patch.js + bilingual sync, and multi-volume patches*.json CLI validation...');
  const os = require('os');
  const { spawnSync } = require('child_process');
  const { evaluatePageArgo, detectParagraphArgoIssues } = require(path.join(ROOT, 'scripts', 'qc', 'argo.js'));
  const { validatePatches, hasForbiddenPatchNote, applyVolumePatches } = require(path.join(ROOT, 'scripts', 'patch.js'));
  const { TITLE_TERMINOLOGY_RE } = require(path.join(ROOT, 'scripts', 'qc', 'cli.js'));
  const { VOLUME_KEYS, VOLUMES: REGISTRY } = require(path.join(ROOT, 'scripts', 'lib', 'volumes.js'));

  // 1) argo.js: 'hay' stem exclusion ('Hayır!' must never mask EN_HARD profanity)
  const hayirMaskEv = evaluatePageArgo('“What the fuck are you doing, you bitch!?”', '“Hayır! Haydi dur!”');
  assert.strictEqual(hayirMaskEv.trS.n, 0, 'Hayır / Haydi must not count as TR_STRONG profanity');
  assert.ok(hayirMaskEv.hardDef > 0, 'EN_HARD profanity rendered only with Hayır must trigger hardDef > 0');

  // 2) argo.js: consecutive sarcastic-hell calques both caught without stateful /g alternation
  const calq1 = evaluatePageArgo('“Like hell I will!”', '“Cehennem gibi yapacağım!”');
  const calq2 = evaluatePageArgo('“No way in hell!”', '“Cehennemde olamaz!”');
  assert.strictEqual(calq1.hellCalque, true, 'First sarcastic-hell calque must be flagged');
  assert.strictEqual(calq2.hellCalque, true, 'Second consecutive sarcastic-hell calque must be flagged');

  // 3) argo.js: zero-tolerance Allah gate (including enS.n === 0 pages and even when EN has God)
  for (const allahTr of [
    '“Hay Allah, geç kaldık.”',
    '“Allah aşkına yapma!”',
    'Her Allah’ın günü burada çalışıyorum.',
    '“Vallahi bilmiyorum, inşallah gelir.”',
  ]) {
    const ev = evaluatePageArgo('“Oh my God, hurry up!”', allahTr);
    assert.ok(ev.allahCount > 0, `Allah expression must be flagged with zero tolerance: ${allahTr}`);
    assert.ok(detectParagraphArgoIssues('“Oh my God!”', allahTr).includes('allah-idiom'));
  }

  // 4) argo.js: source-backed 'Oh my' / 'God' allowed for Tanrı/Tanrım/Aman Tanrım, unbacked 'geez'/'gosh'/'good' rejected
  for (const [enBacked, trBacked] of [
    ['“Oh my, this one’s tougher than I thought.”', '“Aman Tanrım, bu düşündüğümden daha çetin çıktı.”'],
    ['“Oh, my! Welcome back!”', '“Aman Tanrım! Hoş geldiniz!”'],
    ['“Oh myyy~, how cute!”', '“Aman Tanrım~, ne kadar tatlı!”'],
    ['“Thank God we made it.”', '“Tanrı’ya şükür yetiştik.”'],
    ['“You insult my god!”', '“Tanrıma hakaret ediyorsun!”'],
  ]) {
    const ev = evaluatePageArgo(enBacked, trBacked);
    assert.strictEqual(ev.unbackedTanriCount, 0, `Source-backed "${enBacked}" must permit Tanrı/Aman Tanrım`);
    assert.strictEqual(detectParagraphArgoIssues(enBacked, trBacked).includes('unbacked-tanri'), false);
  }

  for (const [enUnbacked, trUnbacked] of [
    ['“Geez, Masachika. Still half-asleep?”', '“Tanrım, Masachika. Hâlâ yarı uyuyor musun?”'],
    ['“Gosh, what kind of girl do you think I am?”', '“Tanrım, beni ne tür bir kız sanıyorsun?”'],
    ['“Thank… goodness… Oh thank goodness…”', '“Şükür… Tanrım… Ah, Tanrım…”'],
    ['“Good job today! That looks really good!”', '“Tanrım, bugün harika iş çıkardın!”'], // 2-'o' "good" must NOT match "god"
    ['“My, how courteous of you…”', '“Aman Tanrım, ne kadar naziksiniz…”'],
    ['“Oh dear, excuse me.”', '“Aman Tanrım, affedersiniz.”'],
  ]) {
    const ev = evaluatePageArgo(enUnbacked, trUnbacked);
    assert.ok(ev.unbackedTanriCount > 0, `Unbacked "${enUnbacked}" -> "${trUnbacked}" must flag unbackedTanriCount > 0`);
    assert.ok(detectParagraphArgoIssues(enUnbacked, trUnbacked).includes('unbacked-tanri'));
  }

  // 5) argo.js: brat/punk softening into velet/serseri rejected
  assert.strictEqual(evaluatePageArgo('“Shut up, you little brat.”', '“Kapa çeneni küçük velet.”').weakSoftening, true);
  assert.strictEqual(evaluatePageArgo('“At least you can squeeze it, you punk!”', '“En azından sıkılabiliyor, serseri!”').weakSoftening, true);
  assert.strictEqual(evaluatePageArgo('“Shut up, you little brat.”', '“Kapa çeneni, seni gidi küstah bücür.”').weakSoftening, false);

  // 6) patch.js: consecutive TN: detection (no /g alternation), standalone ÇN: allowed, pretty JSON + compact bilingual.json sync
  assert.strictEqual(hasForbiddenPatchNote('ÇN: Japonca kelime oyunu açıklaması.'), false, 'Standalone ÇN: must be allowed');
  assert.strictEqual(hasForbiddenPatchNote('“Merhaba.” (ÇN: satır içi not)'), true, 'Inline (ÇN: ...) must be rejected');
  assert.strictEqual(hasForbiddenPatchNote('“Merhaba.” [1]: dipnot'), true, '[1]: footnote must be rejected');
  const consecPatchCheck = validatePatches(
    {
      '1.0': '“Birinci satır.” (TN: first leak)',
      '1.1': '“İkinci satır.” (TN: second consecutive leak)',
    },
    { 1: ['“Birinci satır.”', '“İkinci satır.”'] }
  );
  assert.strictEqual(
    consecPatchCheck.errors.filter((e) => e.includes('çevirmen notu bulundu')).length,
    2,
    'validatePatches must catch BOTH consecutive TN: entries without /g lastIndex alternation'
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-patch-sync-'));
  try {
    const tmpFinal = path.join(tmpDir, 'paragraphs_final.json');
    const tmpBil = path.join(tmpDir, 'bilingual.json');
    const tmpPatch = path.join(tmpDir, 'patches_test.json');
    fs.writeFileSync(tmpFinal, JSON.stringify({ 1: ['“Eski metin.”', 'ÇN: Dipnot korunmalı.'] }));
    fs.writeFileSync(
      tmpBil,
      JSON.stringify({
        1: [
          { g: '“Eski metin.”', d: '“Eski metin.”' },
          { g: 'ÇN: Dipnot korunmalı.', d: 'ÇN: Dipnot korunmalı.' },
        ],
      })
    );
    fs.writeFileSync(tmpPatch, JSON.stringify({ '1.0': '“Yeni özenli metin.”' }, null, 2));

    const resApply = applyVolumePatches(
      {
        key: '4',
        slug: '',
        dataDir: tmpDir,
        finalFile: tmpFinal,
        finalRel: 'tmp/paragraphs_final.json',
        bilingualFile: tmpBil,
      },
      { patchFile: tmpPatch, quiet: true }
    );
    assert.strictEqual(resApply.ok, true);
    const rawFinalAfter = fs.readFileSync(tmpFinal, 'utf8');
    assert.ok(rawFinalAfter.includes('\n  "1": [\n'), 'patch.js must format paragraphs_final.json as 2-space pretty JSON');
    const rawBilAfter = fs.readFileSync(tmpBil, 'utf8');
    assert.strictEqual(rawBilAfter.trim().split('\n').length, 1, 'bilingual.json must stay single-line compact JSON');
    const parsedBil = JSON.parse(rawBilAfter);
    assert.strictEqual(parsedBil['1'][0].d, '“Yeni özenli metin.”', 'bilingual.json must sync patched paragraph');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 7) cli.js: stateless TITLE_TERMINOLOGY_RE & multi-volume patches*.json validation (e.g., patches5.json)
  assert.strictEqual(TITLE_TERMINOLOGY_RE.global, false, 'TITLE_TERMINOLOGY_RE must not carry stateful /g flag');
  assert.strictEqual(TITLE_TERMINOLOGY_RE.test('Bölüm 1 — Başkan-san'), true);
  assert.strictEqual(TITLE_TERMINOLOGY_RE.test('Bölüm 2 — Rusça Cilve'), true);

  const patches5Path = path.join(ROOT, 'scripts', 'patches5.json');
  withExactFileRestore(patches5Path, (origP5) => {
    const brokenP5 = JSON.parse(origP5);
    brokenP5['9999.0'] = '“Olmayan sayfa yaması.”';
    fs.writeFileSync(patches5Path, JSON.stringify(brokenP5, null, 2) + '\n');
    const r5 = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(r5.code, 1, 'cli.js --volume 5 --strict must fail when scripts/patches5.json has an invalid patch');
    assert.ok(r5.out.includes('geçersiz yama formatı / regresyonu'), 'Diagnostics must report geçersiz yama formatı / regresyonu');
  });

  // 8) argo.js --check CLI exits 1 on injected Allah or unbacked Tanrım and passes (exit 0) on canonical 11-volume corpus
  const v9Path = REGISTRY['9'].finalFile;
  withExactFileRestore(v9Path, (origV9) => {
    const d9 = JSON.parse(origV9);
    d9['140'][2] = 'Tanrım. Suçun kısmen bende olduğunu biliyorum.';
    fs.writeFileSync(v9Path, JSON.stringify(d9, null, 2) + '\n');
    const failTanri = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'qc', 'argo.js'), '--vol', '9', '--check'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.strictEqual(failTanri.status, 1, 'argo.js --check must exit 1 on unbacked Tanrım');
  });

  const fullArgoPass = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'qc', 'argo.js'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.ok(fullArgoPass.includes('✓ Argo sadakati'), 'argo.js --check must pass across all 11 volumes');

  for (const k of VOLUME_KEYS) {
    const fin = JSON.parse(fs.readFileSync(REGISTRY[k].finalFile, 'utf8'));
    for (const [pg, arr] of Object.entries(fin)) {
      arr.forEach((p, idx) => {
        assert.ok(
          !/(?<!\p{L})(?:allah\p{L}*|vallah\p{L}*|inşallah\p{L}*|maşallah\p{L}*)(?!\p{L})/iu.test(p),
          `Zero-tolerance Allah rule violated at C${k} ${pg}.${idx}: ${p}`
        );
      });
    }
  }

  console.log('  ✓ Argo Allah/Tanrım/softening/hayır gates, stateless patch.js + bilingual sync, and multi-volume patches*.json validation verified');
}

function testAsteriskMarkupAndEnglishInterjectionGates() {
  console.log('Testing literal asterisk markup, case-insensitive repeat collapsing, and 18 English interjection family gates...');
  const {
    collapseRepeatedLetters,
    findEnSlangMatches,
    hasLiteralAsteriskProse,
  } = require(path.join(ROOT, 'scripts', 'qc', 'verify.js'));
  const { score } = require(path.join(ROOT, 'scripts', 'qc', 'quality.js'));
  const { validatePatches } = require(PATCH_SCRIPT);
  const { normalizeStretchedSlang } = require(path.join(ROOT, 'scripts', 'translate_llm.js'));
  const { VOLUME_KEYS, VOLUMES: REGISTRY } = require(path.join(ROOT, 'scripts', 'lib', 'volumes.js'));

  // 1. Literal asterisk prose detection vs standalone divider / ÇN: exemptions
  assert.strictEqual(hasLiteralAsteriskProse('“*Munch*”'), true, 'Wrapped *Munch* must be flagged');
  assert.strictEqual(hasLiteralAsteriskProse('Masachika baktı. *Kimse bilmiyordu.'), true, 'Unpaired * must be flagged');
  assert.strictEqual(hasLiteralAsteriskProse('⋆⋅☆⋅⋆ *Hışırtı.* Bir ses geldi.'), true, 'Fused divider + * must be flagged');
  assert.strictEqual(hasLiteralAsteriskProse('* * *'), false, 'Standalone * * * scene divider must be preserved');
  assert.strictEqual(hasLiteralAsteriskProse('***'), false, 'Standalone *** scene divider must be preserved');
  assert.strictEqual(hasLiteralAsteriskProse('⋆⋅☆⋅⋆'), false, 'Standalone star scene divider must be preserved');
  assert.strictEqual(hasLiteralAsteriskProse('◇◇◇◇'), false, 'Standalone diamond scene divider must be preserved');
  assert.strictEqual(hasLiteralAsteriskProse('ÇN: *örnek dipnot*'), false, 'Standalone ÇN: footnote must be preserved');

  // 2. Case-insensitive repeat collapsing for capitalized stretched interjections (Eeek)
  assert.strictEqual(collapseRepeatedLetters('Eeek', 1), 'Ek', 'collapseRepeatedLetters must collapse mixed-case Eeek');
  assert.strictEqual(collapseRepeatedLetters('Eeek', 2), 'EEk', 'collapseRepeatedLetters(2) must collapse mixed-case Eeek');
  assert.ok(findEnSlangMatches('“Eeek! Beni ürpertiyorsun!”').length > 0, 'Capitalized Eeek must be caught');

  // 3. All 18+ audited English interjection families caught; valid Turkish & anime laughs preserved
  const interjectionSamples = [
    '“Uh, bilmiyorum.”',
    '“Uhhh… ne desem…”',
    '(Uh-oh, bu kötü.)',
    '“Um, bir dakika.”',
    '“Ugh, ne can sıkıcı!”',
    '“Hmph, fark etmez.”',
    '“Mm-hmm, anladım.”',
    '“Mhm—”',
    '“Pfft, ciddi olamazsın!”',
    '“Huh? Ne dedin?”',
    '“Boing-boing.”',
    '“Tch, yine mi?”',
    '“Tsk.”',
    '“Eep!”',
    '“Eek!”',
    '“Eeek!”',
    '“Ta-da! İşte burada!”',
    'Phew… sonunda bitti.',
    'Ahem, sözümü bitireyim.',
    '“…Teehee☆”',
    '“Oof! Canım yandı!”',
    'Yaramaz bir “meh” sesi çıkardı.',
    '“Mwah…”',
    'Hemen ardından—Smack!',
    'Clack. Kapı açıldı.',
    'Kalplerine bir BANG!',
    'Telefonu Buzz diye titredi.',
    '“Grrr… unutmayacağım!”',
  ];
  for (const sample of interjectionSamples) {
    assert.ok(findEnSlangMatches(sample).length > 0, `Must flag English interjection: ${sample}`);
    assert.ok(score('1', 0, sample).score >= 3, `quality.js score() must penalize English interjection: ${sample}`);
  }

  // Valid Turkish interjections, words, apostrophe suffixes, and anime laughs must pass cleanly
  const validSamples = [
    '“Eh, ne yapalım, er ya da geç bir yay çizip of çekeriz, off!”',
    '“Fufufu, kyaa~! Bu J-POP şarkısı ve hoge’um çok hoş.”',
  ];
  for (const sample of validSamples) {
    assert.deepStrictEqual(findEnSlangMatches(sample), [], `Valid Turkish/anime sample must not trigger slang: ${sample}`);
  }
  assert.strictEqual(score('1', 0, '* * *').score, 0, 'Standalone * * * divider must have 0 quality penalty');
  assert.strictEqual(score('1', 0, 'ÇN: *not*').score, 0, 'Standalone ÇN: line must have 0 quality penalty');
  assert.ok(score('1', 0, '“*Munch*”').score >= 3, 'Literal asterisk prose must incur quality penalty');

  // 4. ORTHOGRAPHY_FIXES emits plain Turkish prose without literal asterisks
  for (const [raw, expected] of [
    ['*munch*', 'çiğner'],
    ['*munch…*', 'çiğner…'],
    ['*sniff*', 'burnunu çeker'],
    ['*hic*', 'hık'],
    ['*hisss!*', 'tısss!'],
  ]) {
    const out = normalizeStretchedSlang(raw);
    assert.strictEqual(out, expected, `ORTHOGRAPHY_FIXES must convert ${raw} -> ${expected}`);
    assert.ok(!out.includes('*'), `ORTHOGRAPHY_FIXES output must not contain literal *: ${out}`);
  }

  // 5. validatePatches rejects literal asterisks and English interjections
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  const v4Data = JSON.parse(fs.readFileSync(v4Path, 'utf8'));
  const astPatch = validatePatches({ '14.0': '“*Munch*”' }, v4Data);
  assert.strictEqual(astPatch.ok, false, 'validatePatches must reject literal * in prose');
  assert.ok(astPatch.errors.some((e) => e.includes('ham yıldız imi')), 'Error must mention ham yıldız imi');

  const slangPatch = validatePatches({ '14.0': '“Hmph, pekâlâ.”' }, v4Data);
  assert.strictEqual(slangPatch.ok, false, 'validatePatches must reject English interjections');
  assert.ok(slangPatch.errors.some((e) => e.includes('İngilizce ünlem/argo')), 'Error must mention İngilizce ünlem/argo');

  // 6. Strict CLI integration checks (exit code 1 on injected defects)
  withExactFileRestore(v4Path, (orig) => {
    for (const [sample, expectedMsg] of [
      ['“*Munch*”', 'ham yıldız imi (*)'],
      ['Masachika baktı. *Kimse bilmiyordu.', 'ham yıldız imi (*)'],
      ['“Eeek! Beni ürpertiyorsun!”', 'İngilizce argo kalıntısı'],
      ['“Hmph, Pfft, Tsk, Eep, Phew, Ta-da!”', 'İngilizce argo kalıntısı'],
    ]) {
      const d = JSON.parse(orig);
      d['14'][0] = sample;
      fs.writeFileSync(v4Path, JSON.stringify(d));
      const res = runCLI(['--volume', '4', '--strict'], false);
      assert.strictEqual(res.code, 1, `Strict CLI must exit 1 for: ${sample}`);
      assert.ok(res.out.includes(expectedMsg), `CLI output must include "${expectedMsg}" for: ${sample}`);
    }
  });

  // 7. Full 11-volume corpus assertion: 0 literal asterisks and 0 English interjections
  for (const k of VOLUME_KEYS) {
    const fin = JSON.parse(fs.readFileSync(REGISTRY[k].finalFile, 'utf8'));
    for (const [pg, arr] of Object.entries(fin)) {
      arr.forEach((p, idx) => {
        assert.strictEqual(hasLiteralAsteriskProse(p), false, `Literal * leaked at C${k} ${pg}.${idx}: ${p}`);
        assert.deepStrictEqual(findEnSlangMatches(p), [], `English interjection leaked at C${k} ${pg}.${idx}: ${p}`);
      });
    }
  }

  console.log('  ✓ Literal asterisk markup, case-insensitive repeat collapsing, and 18 English interjection family gates verified');
}

function testIntentionalDuplicatesAndExcessEllipses() {
  console.log('Testing intentional unbacked duplicate paragraph and excess ellipsis gates...');
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');

  // 1. Injected unbacked duplicate paragraph
  withExactFileRestore(v4Path, (orig) => {
    const data = JSON.parse(orig);
    data['14'].splice(1, 0, data['14'][0]);
    fs.writeFileSync(v4Path, JSON.stringify(data));

    const res = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(res.code, 1, 'Duplicate paragraph overwrite must fail strict CLI');
    assert(res.out.includes('kaynaksız yinelenen paragraf'), 'Diagnostics must mention unbacked duplicate paragraph');
  });

  // 2. Injected excess bare ellipsis
  withExactFileRestore(v4Path, (orig) => {
    const data = JSON.parse(orig);
    data['14'].splice(1, 0, '…');
    fs.writeFileSync(v4Path, JSON.stringify(data));

    const res = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(res.code, 1, 'Excess bare ellipsis must fail strict CLI');
    assert(res.out.includes('kaynaksız üç nokta paragrafı'), 'Diagnostics must mention source-absent ellipsis');
  });

  // 3. Injected excess quoted ellipsis
  withExactFileRestore(v4Path, (orig) => {
    const data = JSON.parse(orig);
    data['14'].splice(1, 0, '“……”');
    fs.writeFileSync(v4Path, JSON.stringify(data));

    const res = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(res.code, 1, 'Excess quoted ellipsis must fail strict CLI');
    assert(res.out.includes('kaynaksız üç nokta paragrafı'), 'Diagnostics must mention source-absent ellipsis');
  });

  console.log('  ✓ Unbacked duplicate paragraph and excess bare/quoted ellipsis gates verified');
}

function testBodyGlossaryDereAndSuffixHarmonyGates() {
  console.log('Testing body glossary, Dere preservation, and Turkish suffix harmony gates...');
  const {
    buildGlossaryForbiddenRules,
    findBodyGlossaryViolations,
  } = require('../scripts/qc/cli');
  const { findBrokenSuffixMatches } = require('../scripts/qc/verify');
  const { detectPairMeaningIssues } = require('../scripts/qc/audit_meaning');

  // 1. Unit tests: buildGlossaryForbiddenRules ignores _-prefixed metadata keys & catches bare/inflected stems
  const rules = buildGlossaryForbiddenRules();
  assert(rules.every((r) => !r.from.startsWith('_')), 'buildGlossaryForbiddenRules must ignore _-prefixed metadata keys');

  const glossaryBad = findBodyGlossaryViolations({
    '10': [
      'Kyotarou odaya girdi.',
      'Kyoutaro’nun planı işledi.',
      'Disiplin komitesinin kararı kesindi.',
      'Masachika-oniichan buraya gel.',
      'Seirei Lisesi Gakuen’e yeni girdi.',
      'Bu öğrenci topluluğu için önemli.',
    ],
  }, rules);
  assert.strictEqual(glossaryBad.length, 6, `Expected 6 body glossary violations, got ${glossaryBad.length}`);

  const glossaryGood = findBodyGlossaryViolations({
    '10': [
      'Kyoutarou’nun planı Disiplin Kurulunun onayından geçti.',
      'Onii-chan, Seirei Akademisi’ne gidiyoruz.',
      'Maria sanki bir şey söyleyecekmiş gibi Sayaka sandalyesine baktı.',
      'Öğrenci konseyi kararını verdi.',
    ],
  }, rules);
  assert.strictEqual(glossaryGood.length, 0, `Clean glossary prose must have 0 violations, got: ${glossaryGood.join('; ')}`);

  // 2. Unit tests: findBrokenSuffixMatches catches vowel harmony & missing buffer consonants, exempts loanwords
  const badSuffixes = [
    'Onii-chan’in odası',
    'Onii-chan’le evlenirse',
    'Sumire’e karşı',
    'Sumire’in araştırması',
    'Slit-Paisen’ı gözden kaçırdı',
    'XX-chan’in sandığı',
    'Alya-hime’ın yardımı',
    'Ayame’e karşı',
    'Başkan’in villası',
  ];
  for (const sample of badSuffixes) {
    const hits = findBrokenSuffixMatches(sample);
    assert(hits.length > 0, `Expected broken suffix match for: ${sample}`);
  }

  const goodSuffixes = [
    'Onii-chan’ın odası ve Onii-chan’la konuşması',
    'Sumire’ye karşı Sumire’nin araştırması',
    'Slit-Paisen’i ve XX-chan’ın hayranları',
    'Alya-hime’nin ve Ayame’ye destek',
    'Kyoutarou’nun ve Başkan’ın kararı',
    'Fortitude’un gücü, Beatrice’e bakış, USB’de kayıt, Cosplay’in tadı',
  ];
  for (const sample of goodSuffixes) {
    const hits = findBrokenSuffixMatches(sample);
    assert.strictEqual(hits.length, 0, `Expected 0 suffix errors for clean sample "${sample}", got: ${hits.join(', ')}`);
  }

  // 3. Unit tests: bilingual Dere preservation in detectPairMeaningIssues
  const dereLost = detectPairMeaningIssues(
    "For some reason, he could accept Alisa's dere side without being moved.",
    'Nedense Alisa’nın bu utangaç hâlini hiç sarsılmadan kabullenebiliyordu.'
  );
  assert(
    dereLost.some((iss) => iss.kind === 'lost-dere-term'),
    'detectPairMeaningIssues must flag lost-dere-term when EN has dere and TR drops it'
  );

  const derePreserved = detectPairMeaningIssues(
    "For some reason, he could accept Alisa's dere side without being moved.",
    'Nedense Alisa’nın bu Dere yanını hiç sarsılmadan kabullenebiliyordu.'
  );
  assert(
    !derePreserved.some((iss) => iss.kind === 'lost-dere-term'),
    'detectPairMeaningIssues must pass when TR preserves Dere'
  );

  // 4. Strict CLI regression tests: body glossary, suffix harmony, and lost Dere fail with exit code 1
  const v5Path = path.join(ROOT, 'data5', 'paragraphs_final.json');
  withExactFileRestore(v5Path, (orig) => {
    // 4a. Inflected body glossary violation
    const dGloss = JSON.parse(orig);
    dGloss['16'][0] = '“Kyotarou’nun ve Disiplin komitesinin kararı bu.”';
    fs.writeFileSync(v5Path, JSON.stringify(dGloss));
    const resGloss = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(resGloss.code, 1, 'Inflected body glossary violation must fail strict CLI');
    assert(
      resGloss.out.includes('sözlük / terminoloji ihlali (gövde metni)'),
      'CLI output must report body glossary violation'
    );

    // 4b. Harmonic & buffer-consonant suffix errors
    const dSuf = JSON.parse(orig);
    dSuf['16'][0] = '“Onii-chan’in odasında Sumire’e bir mektup bıraktı.”';
    fs.writeFileSync(v5Path, JSON.stringify(dSuf));
    const resSuf = runCLI(['--volume', '5', '--strict'], false);
    assert.strictEqual(resSuf.code, 1, 'Turkish suffix harmony/buffer error must fail strict CLI');
    assert(resSuf.out.includes('bozuk ek / kök birleşimi'), 'CLI output must report broken suffix');
  });

  // 4c. Dropped Dere in Volume 4 fails strict CLI
  const v4Path = path.join(ROOT, 'data', 'paragraphs_final.json');
  withExactFileRestore(v4Path, (orig) => {
    const dDere = JSON.parse(orig);
    dDere['98'][9] = dDere['98'][9].replace('Dere yanını', 'utangaç hâlini');
    fs.writeFileSync(v4Path, JSON.stringify(dDere));
    const resDere = runCLI(['--volume', '4', '--strict'], false);
    assert.strictEqual(resDere.code, 1, 'Dropped Dere term must fail strict CLI');
    assert(resDere.out.includes('lost-dere-term'), 'CLI output must report lost-dere-term');
  });

  console.log('  ✓ Body glossary, Dere preservation, and Turkish suffix harmony gates verified');
}

function testSplitPatchesDialogClassifierAndQuoteDividerQc() {
  console.log('Testing index-stable visual splits, dash-started narration classification, inverted nested quotes, and inline divider/merged-turn QC...');
  const os = require('os');
  const { renderParagraph, renderParagraphBlocks, splitParagraphSegments } = require(path.join(ROOT, 'public', 'app.js'));
  const { hasNestedDoubleQuotes } = require(path.join(ROOT, 'scripts', 'qc', 'verify.js'));
  const {
    KNOWN_NESTED_QUOTES,
    findInlineSceneDividers,
    findMergedWhisperDialogueTurns,
  } = require(path.join(ROOT, 'scripts', 'qc', 'cli.js'));
  const { validatePatches, applyVolumePatches } = require(PATCH_SCRIPT);

  // 1. renderParagraph must NOT assign .dialog to dash-started narration or list paragraphs
  const doc = createMockDocument();
  const dashSamples = [
    '— Evet, tam da geçenlerde bir mangada okuduğum gibi.',
    '—Ama… nazik.',
    '– Alt madde açıklaması.',
    '- Sonuncu sıra (0 kedi): Maria, Chisaki',
    '-- Beş dakika sonra.',
  ];
  for (const sample of dashSamples) {
    const el = renderParagraph(sample, doc);
    assert.strictEqual(el.className, '', `Dash-started paragraph must not get .dialog: ${sample}`);
    assert.strictEqual(el.textContent, sample);
  }
  assert.strictEqual(renderParagraph('“Merhaba.”', doc).className, 'dialog');
  assert.strictEqual(renderParagraph('"Merhaba."', doc).className, 'dialog');
  assert.strictEqual(renderParagraph('{Sen de}', doc).className, 'dialog dialog-ru');

  // 1b. Index-stable render-time splitting via renderParagraphBlocks / splitParagraphSegments
  assert.deepStrictEqual(
    splitParagraphSegments('◇◇◇◇\n“Ahhh.”'),
    ['◇◇◇◇', '“Ahhh.”'],
    'splitParagraphSegments must split newline-delimited visual segments'
  );
  const whisperBlocks = renderParagraphBlocks('{Eğer öyle hissediyorsan… Beni de yanına al}\n“…Az önce bir şey mi dedin?”', doc);
  assert.strictEqual(whisperBlocks.length, 2, 'Whisper + dialogue must render as 2 separate <p> elements');
  assert.strictEqual(whisperBlocks[0].tagName, 'P');
  assert.strictEqual(whisperBlocks[0].className, 'dialog dialog-ru');
  assert.strictEqual(whisperBlocks[0].childNodes[1].tagName, 'SPAN');
  assert.strictEqual(whisperBlocks[0].childNodes[1].className, 'ru-dialog');
  assert.strictEqual(whisperBlocks[0].textContent, '{Eğer öyle hissediyorsan… Beni de yanına al}');
  assert.strictEqual(whisperBlocks[1].tagName, 'P');
  assert.strictEqual(whisperBlocks[1].className, 'dialog');
  assert.strictEqual(whisperBlocks[1].textContent, '“…Az önce bir şey mi dedin?”');

  const dividerBlocks = renderParagraphBlocks('Buna karar verdiği anda uykuya daldı…\n◇◇◇◇\n“Ahhh.”', doc);
  assert.strictEqual(dividerBlocks.length, 3, 'Narration + divider + dialogue must render as 3 separate <p> elements');
  assert.strictEqual(dividerBlocks[0].className, '');
  assert.strictEqual(dividerBlocks[1].className, '');
  assert.strictEqual(dividerBlocks[1].textContent, '◇◇◇◇');
  assert.strictEqual(dividerBlocks[2].className, 'dialog');

  const multiBlocks = renderParagraphBlocks('Anlatım.\n{Rusça fısıltı}\n(İç düşünce)\n<img src=x onerror=alert(1)>', doc);
  assert.strictEqual(multiBlocks.length, 4);
  assert.strictEqual(multiBlocks[0].className, '');
  assert.strictEqual(multiBlocks[1].className, 'dialog dialog-ru');
  assert.strictEqual(multiBlocks[2].className, 'thought');
  assert.strictEqual(multiBlocks[3].className, '');
  assert.strictEqual(multiBlocks[3].childNodes[0].nodeType, 3, 'XSS payload in split segment must stay a pure TextNode');

  // 1c. server.js filterCleanParagraphs must preserve explicit \n visual breaks
  const { filterCleanParagraphs } = require(path.join(ROOT, 'server.js'));
  assert.deepStrictEqual(
    filterCleanParagraphs(['{Eğer öyle hissediyorsan…} \n  “…Az önce bir şey mi dedin?”', '◇◇◇◇\n“Ahhh.”']),
    ['{Eğer öyle hissediyorsan…}\n“…Az önce bir şey mi dedin?”', '◇◇◇◇\n“Ahhh.”'],
    'filterCleanParagraphs must preserve explicit newline visual breaks while normalizing horizontal spaces'
  );

  // 2. hasNestedDoubleQuotes flags standard nested, inverted inner, and top-level inverted pairs
  assert.strictEqual(
    hasNestedDoubleQuotes('“Yani gacha, açıkça “yedi” gizemi tamamlamak için uydurulmuş, değil mi?”'),
    true,
    'Standard nested double quotes must be flagged'
  );
  assert.strictEqual(
    hasNestedDoubleQuotes(
      '“O zaman önce resim odasına gidelim. Ondan sonra da okul binasını dolaşıp” kırmızı üniformalı kız“ın nerede olduğunu arayabiliriz.”'
    ),
    true,
    'Inverted closing-before-opening inner double quotes (V4.5 p.157[8] pattern) must be flagged'
  );
  assert.strictEqual(
    hasNestedDoubleQuotes('“O zaman ”kırmızı kız“ nerede?”'),
    true,
    'Inverted inner double quotes with trailing space after opening quote must be flagged'
  );
  assert.strictEqual(
    hasNestedDoubleQuotes('”Ters açılmış çift tırnak“'),
    true,
    'Top-level inverted double quotes must be flagged'
  );
  assert.strictEqual(
    hasNestedDoubleQuotes('“Evet,” dedi Masachika, “gidelim.”'),
    false,
    'Valid dialogue split by narration tag must not be flagged'
  );
  assert.strictEqual(
    hasNestedDoubleQuotes(
      '“O zaman önce resim odasına gidelim. Ondan sonra da okul binasını dolaşıp ‘kırmızı üniformalı kız’ın nerede olduğunu arayabiliriz.”'
    ),
    false,
    'Repaired Turkish single inner quotes must pass'
  );
  assert.strictEqual(
    KNOWN_NESTED_QUOTES['4.5'] ? KNOWN_NESTED_QUOTES['4.5'].size : 0,
    0,
    'KNOWN_NESTED_QUOTES must have no active Volume 4.5 exemptions'
  );

  // 3. Inline scene dividers and adjacent merged whisper/dialogue turns detection (newline-aware)
  const divHits = findInlineSceneDividers({
    '10': [
      '◇◇◇◇',
      '⋆⋅☆⋅⋆',
      '◇◇◇◇\n“Ahhh.”',
      'Bitti.\n⋆⋅☆⋅⋆\n“Başlayalım.”',
      '◇◇◇◇ “Ahhh.”',
      'Bitti. ⋆⋅☆⋅⋆\n“Başlayalım.”',
    ],
  });
  assert.deepStrictEqual(
    divHits.map((h) => h.key),
    ['10.4', '10.5'],
    'findInlineSceneDividers must flag inline dividers while allowing standalone and newline-separated dividers'
  );

  const mergedHits = findMergedWhisperDialogueTurns({
    '20': [
      '{Sen de}',
      '“Hmm?”',
      '{Sen de}\n“Hmm?”',
      '“{Birinci}”\n“{İkinci}”',
      '{Sen de} “Hmm?”',
      '“{Birinci}” “{İkinci}”',
      '{Masaachika} {Ne?}',
    ],
  });
  assert.deepStrictEqual(
    mergedHits.map((h) => h.key),
    ['20.4', '20.5', '20.6'],
    'findMergedWhisperDialogueTurns must flag adjacent merged turns while allowing newline-separated turns'
  );

  // 4. Index-stable patches in scripts/patch.js (reject arrays & empty newline segments, preserve exact array lengths)
  const sampleData = {
    '1': [
      '{Birinci fısıltı} “Birinci cevap”',
      'Ara anlatım.',
      '{İkinci fısıltı} “İkinci cevap”',
      'Eski satır.',
    ],
  };

  // Reject array split patches (index-shifting is forbidden)
  assert.strictEqual(
    validatePatches({ '1.0': ['{Birinci fısıltı}', '“Birinci cevap”'] }, sampleData).ok,
    false,
    'Array-based split patches must be rejected to prevent paragraph index shifting'
  );
  // Reject malformed empty newline segments and straight quotes inside newline segments
  assert.strictEqual(
    validatePatches({ '1.0': '{Birinci fısıltı}\n\n“Birinci cevap”' }, sampleData).ok,
    false,
    'Empty newline segment must be rejected'
  );
  assert.strictEqual(
    validatePatches({ '1.0': '\n{Birinci fısıltı}\n“Birinci cevap”' }, sampleData).ok,
    false,
    'Leading newline segment must be rejected'
  );
  assert.strictEqual(
    validatePatches({ '1.0': '{Birinci fısıltı}\n"Düz tırnak"' }, sampleData).ok,
    false,
    'Newline segment with straight quotes must be rejected'
  );

  // Apply index-stable newline patches + verify exact paragraph count preservation + bilingual sync + idempotency
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-stable-patch-'));
  try {
    const finPath = path.join(tmpDir, 'paragraphs_final.json');
    const biPath = path.join(tmpDir, 'bilingual.json');
    const patchPath = path.join(tmpDir, 'patches.json');

    fs.writeFileSync(finPath, JSON.stringify(sampleData, null, 2) + '\n');
    fs.writeFileSync(
      biPath,
      JSON.stringify({
        '1': [
          { g: 'EN 0', d: '{Birinci fısıltı} “Birinci cevap”' },
          { g: 'EN 1', d: 'Ara anlatım.' },
          { g: 'EN 2', d: '{İkinci fısıltı} “İkinci cevap”' },
          { g: 'EN 3', d: 'Eski satır.' },
        ],
      })
    );
    fs.writeFileSync(
      patchPath,
      JSON.stringify(
        {
          '1.0': '{Birinci fısıltı}\n“Birinci cevap”',
          '1.2': '{İkinci fısıltı}\n“İkinci cevap”',
          '1.3': 'Yeni satır.',
        },
        null,
        2
      ) + '\n'
    );

    const syntheticVol = { key: '99', slug: '99', finalFile: finPath, finalRel: finPath, bilingualFile: biPath };
    const applyRes = applyVolumePatches(syntheticVol, { patchFile: patchPath, targetFile: finPath });
    assert.strictEqual(applyRes.ok, true, `Index-stable patch apply must succeed: ${applyRes.errors}`);

    const afterFin = JSON.parse(fs.readFileSync(finPath, 'utf8'));
    assert.strictEqual(afterFin['1'].length, sampleData['1'].length, 'Page paragraph count must NEVER shift');
    assert.deepStrictEqual(afterFin['1'], [
      '{Birinci fısıltı}\n“Birinci cevap”',
      'Ara anlatım.',
      '{İkinci fısıltı}\n“İkinci cevap”',
      'Yeni satır.',
    ]);

    const afterBi = JSON.parse(fs.readFileSync(biPath, 'utf8'));
    assert.strictEqual(afterBi['1'].length, sampleData['1'].length, 'bilingual.json must keep exact original paragraph count');
    assert.strictEqual(afterBi['1'][0].g, 'EN 0', 'Patched index 0 must keep original bilingual g');
    assert.strictEqual(afterBi['1'][1].g, 'EN 1', 'Untouched index 1 must keep original bilingual g');
    assert.strictEqual(afterBi['1'][2].g, 'EN 2', 'Patched index 2 must keep original bilingual g');
    assert.strictEqual(afterBi['1'][3].g, 'EN 3', 'Patched index 3 must keep original bilingual g');

    // Re-running validatePatches on already-patched output must be idempotent with all alreadyApplied === true
    const recheck = validatePatches(JSON.parse(fs.readFileSync(patchPath, 'utf8')), afterFin);
    assert.strictEqual(recheck.ok, true, `Idempotent recheck must pass: ${recheck.errors}`);
    assert.strictEqual(
      recheck.applied.every((item) => item.alreadyApplied),
      true,
      'All applied patches must report alreadyApplied === true'
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('  ✓ Index-stable visual splits, dash-started narration classifier, inverted nested quotes, and divider/merged-turn QC verified');
}

function testCalqueDetectorsAndCliRatchetGate() {
  console.log('Testing 7 Turkish calque detectors (positive/negative) and CLI calque budget ratchet...');
  const { CALQUE_SIGNS, detectCalques, score, evaluateData } = require(path.join(ROOT, 'scripts', 'qc', 'quality.js'));

  assert.strictEqual(CALQUE_SIGNS.length, 7, 'quality.js must define all 7 high-precision calque detectors');

  // 1. Positive tests for all 7 calque families
  const positiveSamples = [
    ['calque: yanıt/cevap olarak', 'Soruya yanıt olarak başını salladı.'],
    ['calque: yanıt/cevap olarak', 'Cevap olarak hafifçe gülümsedi.'],
    ['calque: bir ses çıkardı', 'Masachika istemsizce tuhaf bir ses çıkardı.'],
    ['calque: beklen(il)diği gibi', 'Beklenildiği gibi sınıf bir anda sessizleşti.'],
    ['calque: beklen(il)diği gibi', 'Yuki’den beklendiği gibi plan kusursuz işledi.'],
    ['calque: bir sebepten/nedenden dolayı', 'Bir nedenden dolayı kalbi hızla çarpmaya başladı.'],
    ['calque: bir sebepten/nedenden dolayı', 'Bir sebepten dolayı oradan hemen uzaklaştı.'],
    ['calque: tarif edilemez (bir) yüz/ifade', 'Alisa yüzünde tarif edilemez bir ifadeyle ona baktı.'],
    ['calque: tarif edilemez (bir) yüz/ifade', 'Yüzünde tarif edilemez ifadeler belirdi.'],
    ['calque: potansiyel olarak', 'Bu karar potansiyel olarak büyük bir risk taşıyordu.'],
    ['calque: bakımından/açısından bakıldığında', 'Sonuç bakımından bakıldığında oldukça başarılı bir gündü.'],
    ['calque: bakımından/açısından bakıldığında', 'Güvenlik açısından bakıldığında bu hamle doğruydu.'],
  ];

  for (const [expectedLabel, sample] of positiveSamples) {
    const det = detectCalques(sample);
    assert(det.count >= 1, `Expected calque hit for "${sample}"`);
    assert(
      det.matches.some((m) => m.name === expectedLabel),
      `Expected detector "${expectedLabel}" on "${sample}", got: ${JSON.stringify(det.matches)}`
    );
  }

  // 2. Negative tests: natural Turkish phrases & word-boundary safety must not trigger calques
  const negativeSamples = [
    'Masachika bu yanıta karşılık gülümsedi.',
    'Boğazından boğuk bir inilti döküldü.',
    'Tahmin ettiği üzere herkes salonda toplanmıştı.',
    'Nedense içine garip bir huzursuzluk çöktü.',
    'Yüzünde ne düşündüğünü ele vermeyen tuhaf bir ifade vardı.',
    'Bu durum ileride ciddi bir risk doğurabilirdi.',
    'Sonuca bakılırsa harika bir gösteri oldu.',
    'Cevaplar olarak değil, sorular olarak düşündü.',
  ];

  for (const clean of negativeSamples) {
    const det = detectCalques(clean);
    assert.strictEqual(det.count, 0, `Natural Turkish phrase must not trigger calque detector: "${clean}"`);
  }

  // 3. evaluateData reports per-volume calques and calqueKeys without inflating flagged counts
  const syntheticBook = {
    '1': [
      'Masachika bu soruya yanıt olarak başını salladı ve bir ses çıkardı.',
      'Bu durum potansiyel olarak sorun yaratabilirdi.',
      'Tamamen temiz ve doğal bir Türkçe cümle.',
    ],
  };
  const evalRes = evaluateData(syntheticBook);
  assert.strictEqual(evalRes.calques, 3, 'evaluateData must sum all calque hits across paragraphs');
  assert.deepStrictEqual(evalRes.calqueKeys.sort(), ['1.0', '1.1'], 'evaluateData must report matched paragraph keys');
  assert.strictEqual(evalRes.flagged, 0, 'Calque matches must not inflate score >= 3 flagged counts');
  const row0 = score('1', 0, syntheticBook['1'][0]);
  assert.strictEqual(row0.calques, 2, 'score() must report per-paragraph calque hit count');
  assert.strictEqual(row0.score, 0, 'score() must not inflate numeric defect score from calques');

  // 4. Baseline verifies Volume 8 flagged === 0 and all 11 volumes have numeric calques budgets
  const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'qc_baseline.json'), 'utf8'));
  const { VOLUME_KEYS } = require(path.join(ROOT, 'scripts', 'lib', 'volumes.js'));
  assert.strictEqual(baseline['8'].flagged, 0, 'Volume 8 baseline flagged count must be 0');
  for (const vk of VOLUME_KEYS) {
    assert(
      baseline[vk] && typeof baseline[vk].calques === 'number' && baseline[vk].calques >= 0,
      `qc_baseline.json must record numeric calques budget for Volume ${vk}`
    );
  }

  // 5. CLI --strict --check-regression blocks calque budget regressions with exit code 1 and diagnostics
  const v8Path = path.join(ROOT, 'data8', 'paragraphs_final.json');
  withExactFileRestore(v8Path, (orig) => {
    const data = JSON.parse(orig);
    data['12'][0] += ' Bu durum potansiyel olarak yeni bir sorun doğurabilir.';
    fs.writeFileSync(v8Path, JSON.stringify(data));

    const res = runCLI(['--volume', '8', '--strict', '--check-regression'], false);
    assert.strictEqual(res.code, 1, 'Calque budget regression must exit with code 1');
    assert(res.out.includes('calque'), 'Diagnostics must report calque budget violation');
    assert(res.out.includes('s12.0') || res.out.includes('calque: potansiyel olarak'), 'Diagnostics must include matched key or detector label');
  });

  console.log('  ✓ 7 calque detectors (positive/negative), non-inflating evaluateData metrics, and CLI ratchet gate verified');
}

function testJpPunctuationZeroToleranceGates() {
  console.log('Testing Japanese double-ellipsis (……) and tilde/wave-dash (~ / 〜) zero-tolerance gates in patch.js and cli.js...');
  const { validatePatches } = require(PATCH_SCRIPT);
  const { runVerify } = require(path.join(ROOT, 'scripts', 'qc', 'verify.js'));

  const sampleData = { '1': ['“Merhaba dünya.”'] };

  // 1. patch.js rejects ……, ~, and 〜 on enforced volumes (6, 7, 8)
  for (const vol of ['6', '7', '8']) {
    const rEll = validatePatches({ '1.0': '“Merhaba…… dünya.”' }, sampleData, { volumeKey: vol });
    assert.strictEqual(rEll.ok, false, `Vol ${vol} patch with …… must be rejected`);
    assert(
      rEll.errors.some((e) => e.includes('Japonca çift üç nokta')),
      `Vol ${vol} …… error must include Turkish diagnostic: ${rEll.errors.join('; ')}`
    );

    const rTilde = validatePatches({ '1.0': '“Merhaba dünya~”' }, sampleData, { volumeKey: vol });
    assert.strictEqual(rTilde.ok, false, `Vol ${vol} patch with ~ must be rejected`);
    assert(
      rTilde.errors.some((e) => e.includes('Japonca dalga/tilde')),
      `Vol ${vol} ~ error must include Turkish diagnostic: ${rTilde.errors.join('; ')}`
    );

    const rWave = validatePatches({ '1.0': '“Merhaba dünya〜”' }, sampleData, { volumeKey: vol });
    assert.strictEqual(rWave.ok, false, `Vol ${vol} patch with 〜 must be rejected`);
    assert(
      rWave.errors.some((e) => e.includes('Japonca dalga/tilde')),
      `Vol ${vol} 〜 error must include Turkish diagnostic: ${rWave.errors.join('; ')}`
    );
  }

  // 2. patch.js allows legacy volumes (e.g. Vol 4) to remain exempt
  const legacyRes = validatePatches({ '1.0': '“Merhaba…… dünya~”' }, sampleData, { volumeKey: '4' });
  assert.strictEqual(legacyRes.ok, true, `Legacy Vol 4 patch should stay exempt: ${legacyRes.errors.join('; ')}`);

  // 3. Clean Volumes 6–8 report 0 for both rows in verify.js
  for (const vol of ['6', '7', '8']) {
    const vPath = path.join(ROOT, `data${vol}`, 'paragraphs_final.json');
    const vRes = runVerify(vPath);
    const ellRow = vRes.rows.find((r) => r[2].includes('Japonca çift üç nokta'));
    const tildeRow = vRes.rows.find((r) => r[2].includes('Japonca dalga/tilde'));
    assert(ellRow && ellRow[1] === 0, `Vol ${vol} must have 0 …… in verify.js`);
    assert(tildeRow && tildeRow[1] === 0, `Vol ${vol} must have 0 [~〜] in verify.js`);
  }

  // 4. scripts/qc/cli.js rejects ……, ~, and 〜 on enforced Volume 6 with exit code 1 and Turkish diagnostics
  const v6Path = path.join(ROOT, 'data6', 'paragraphs_final.json');
  withExactFileRestore(v6Path, (orig) => {
    const dataEll = JSON.parse(orig);
    const firstPg = Object.keys(dataEll).find((p) => Array.isArray(dataEll[p]) && dataEll[p].length > 0);
    dataEll[firstPg][0] = `${dataEll[firstPg][0]} ……`;
    fs.writeFileSync(v6Path, JSON.stringify(dataEll));

    const resEll = runCLI(['--volume', '6', '--strict'], false);
    assert.strictEqual(resEll.code, 1, 'Injected …… in Vol 6 must fail CLI');
    assert(resEll.out.includes('Japonca çift üç nokta'), 'CLI output must report Japonca çift üç nokta');

    const dataTilde = JSON.parse(orig);
    dataTilde[firstPg][0] = `${dataTilde[firstPg][0]}~`;
    fs.writeFileSync(v6Path, JSON.stringify(dataTilde));

    const resTilde = runCLI(['--volume', '6', '--strict'], false);
    assert.strictEqual(resTilde.code, 1, 'Injected ~ in Vol 6 must fail CLI');
    assert(resTilde.out.includes('Japonca dalga/tilde'), 'CLI output must report Japonca dalga/tilde');

    const dataWave = JSON.parse(orig);
    dataWave[firstPg][0] = `${dataWave[firstPg][0]}〜`;
    fs.writeFileSync(v6Path, JSON.stringify(dataWave));

    const resWave = runCLI(['--volume', '6', '--strict'], false);
    assert.strictEqual(resWave.code, 1, 'Injected 〜 in Vol 6 must fail CLI');
    assert(resWave.out.includes('Japonca dalga/tilde'), 'CLI output must report Japonca dalga/tilde');
  });

  console.log('  ✓ Japanese double-ellipsis and tilde/wave-dash zero-tolerance gates verified');
}

function runAll() {
  console.log('=== Starting QC CLI and Matrix Verification Tests ===\n');
  testCleanPass();
  testRussianDialogueDomRendering();
  testTurkishDotlessCharacters();
  testIntentionalEnglishResidue();
  testIntentionalUnclosedQuote();
  testIntentionalTranslatorNote();
  testIntentionalUnbalancedDelimiters();
  testIntentionalCornerQuotesAndCyrillic();
  testIntentionalNestedQuotesAndRegisterViolations();
  testIntentionalRoshidereTerminologyAndSlangLeaks();
  testZeroToleranceWatermarksFootnotesGarbleAndStretchedSlang();
  testUnbalancedParensAndBrokenSingleQuotesGates();
  testInnerSingleQuoteMaskingAndKnownExceptionAudit();
  testPatchValidationAndRegression();
  testScoreRegressionGate();
  testSchemaValidation();
  testCleanHeadingParserFixes();
  testChaptersJsonQualityGate();
  testCanonicalCorpusNotesAndChapterGates();
  testSourceLigatureArgoAndAuditMeaningSemanticGates();
  testCorpusContaminationAndHardenedQcGates();
  testArgoAllahTanriSofteningPatchAndMultiVolLedgerGates();
  testAsteriskMarkupAndEnglishInterjectionGates();
  testIntentionalDuplicatesAndExcessEllipses();
  testBodyGlossaryDereAndSuffixHarmonyGates();
  testSplitPatchesDialogClassifierAndQuoteDividerQc();
  testCalqueDetectorsAndCliRatchetGate();
  testJpPunctuationZeroToleranceGates();
  console.log('\n=== All Verification Tests Passed Successfully! ===');
}

runAll();

// --- Okuma konumu kalıcılığı (çıkıp girince kaldığı yerden devam) -----------
(() => {
  const app = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(/const bootVol = initialUrlVol \|\| LS\.get\('vol', '4'\);/.test(app),
    'açılışta cilt önce belirlenmeli');
  assert.ok(/LS\.get\('page:' \+ bootVol, LS\.get\('page', 1\)\)/.test(app),
    'açılış sayfası cildin kendi kaydından okunmalı');
  assert.ok(/LS\.set\('page:' \+ state\.vol, /.test(app),
    'sayfa değişince cilt bazlı kayıt yazılmalı');
  console.log('   ✓ Okuma konumu cilt bazlı saklanıyor (yeniden açılışta devam)');
})();
