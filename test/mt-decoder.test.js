// MT Trigram Çözücü, {…} Fısıltı Koruma, Ayrılmış Değerlendirme ve /api/mt Ön-Yükleme Testleri
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const MODEL_JSON_PATH = path.join(ROOT, 'mt', 'model.json');
const { tokenize, words } = require('../mt/tokenize');
const { translate, loadModel, warmModel, lmLogp } = require('../mt/translate');
const { loadPairs, buildSentences, trainAll } = require('../mt/train');
const { server: appServer } = require('../server');

function fetchRaw(port, urlPath) {
  return new Promise((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port, path: urlPath, headers: { 'Accept-Encoding': 'identity' } }, (resp) => {
        const chunks = [];
        resp.on('data', (c) => chunks.push(c));
        resp.on('end', () =>
          resolve({
            status: resp.statusCode,
            headers: resp.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          })
        );
      })
      .on('error', reject);
  });
}

function testTokenizeAndRegeneratedModelBraces() {
  console.log('1. Testing {…} brace tokenization and regenerated mt/model.json cleanliness...');

  const enToks = tokenize('{What the heck, uuu...}', 'en');
  assert.strictEqual(enToks[0], '{', 'Opening curly brace must be tokenized separately');
  assert.strictEqual(enToks[enToks.length - 1], '}', 'Closing curly brace must be tokenized separately');
  assert.deepStrictEqual(
    words('{What the heck, uuu...}', 'en'),
    ['what', 'the', 'heck', 'uuu'],
    'words() must strip curly braces cleanly on EN side'
  );
  assert.deepStrictEqual(
    words('{Seni seviyorum, Masachika!}', 'tr'),
    ['seni', 'seviyorum', 'masachika'],
    'words() must strip curly braces cleanly on TR side'
  );

  const model = JSON.parse(fs.readFileSync(MODEL_JSON_PATH, 'utf8'));
  const braceUni = Object.keys(model.lm.uni).filter((k) => /[{}]/.test(k));
  const braceTriCtx = Object.keys(model.lm.tri).filter((k) => /[{}]/.test(k));
  const braceTriNext = [];
  for (const [ctx, nextMap] of Object.entries(model.lm.tri)) {
    for (const w of Object.keys(nextMap)) {
      if (/[{}]/.test(w)) braceTriNext.push(`${ctx} -> ${w}`);
    }
  }
  const bracePhraseKeys = Object.keys(model.phrases).filter((k) => /[{}]/.test(k));
  const bracePhraseVals = [];
  for (const [k, entries] of Object.entries(model.phrases)) {
    for (const [tr] of entries) {
      if (/[{}]/.test(tr)) bracePhraseVals.push(`${k} => ${tr}`);
    }
  }

  assert.deepStrictEqual(braceUni, [], 'mt/model.json lm.uni must contain zero curly-brace tokens');
  assert.deepStrictEqual(braceTriCtx, [], 'mt/model.json lm.tri contexts must contain zero curly-brace tokens');
  assert.deepStrictEqual(braceTriNext, [], 'mt/model.json lm.tri predictions must contain zero curly-brace tokens');
  assert.deepStrictEqual(bracePhraseKeys, [], 'mt/model.json phrase keys must contain zero curly-brace tokens');
  assert.deepStrictEqual(bracePhraseVals, [], 'mt/model.json phrase targets must contain zero curly-brace tokens');

  console.log('   ✓ Brace tokenization and brace-free mt/model.json verified');
}

function testChronologicalTrigramScoringAndFirstWordUnigram() {
  console.log('2. Testing chronological trigram lookup and first-word unigram scoring...');

  const syntheticLm = {
    uni: {
      masachika: 0.05,
      ona: 0.02,
      baktı: 0.01,
      yanlış: 0.04,
    },
    tri: {
      '<s> masachika': { ona: 0.6, yanlış: 0.001 },
      'masachika ona': { baktı: 0.7, yanlış: 0.001 },
    },
  };

  // First word (ctx2 === '') must score directly with log10(lm.uni[w]) without -0.6 backoff penalty
  assert.ok(
    Math.abs(lmLogp(syntheticLm, '', '<s>', 'masachika') - Math.log10(0.05)) < 1e-9,
    'First word with empty ctx2 must use log10(lm.uni[w]) without -0.6 backoff penalty'
  );
  assert.strictEqual(
    lmLogp(syntheticLm, '', '<s>', 'bilinmeyen'),
    -4.5,
    'Unknown first word with empty ctx2 must return -4.5'
  );

  // Chronological trigram ('<s> masachika' -> 'ona') vs reversed ('masachika <s>' -> miss)
  const chronScore = lmLogp(syntheticLm, '<s>', 'masachika', 'ona');
  const revScore = lmLogp(syntheticLm, 'masachika', '<s>', 'ona');
  assert.ok(Math.abs(chronScore - Math.log10(0.6)) < 1e-9, 'Chronological ctx2="<s>", ctx1="masachika" must hit lm.tri');
  assert.ok(chronScore > revScore + 1.5, 'Chronological trigram hit must beat unigram backoff');

  // Verify corpus/decoder trigram hit rate recovery (>50% chronological vs <1% reversed)
  delete process.env.ALYA_MT_MODEL;
  const model = loadModel();
  const sents = buildSentences(loadPairs());
  let chronQueries = 0;
  let chronHits = 0;
  let revQueries = 0;
  let revHits = 0;
  for (const s of sents.slice(0, 400)) {
    let l2 = '';
    let l1 = '<s>';
    for (const w of s.f) {
      if (l2) {
        chronQueries++;
        if (model.lm.tri[l2 + ' ' + l1]?.[w]) chronHits++;
      }
      l2 = l1;
      l1 = w;
    }
    let r1 = '<s>';
    let r2 = '<s>';
    for (const w of s.f) {
      revQueries++;
      if (model.lm.tri[r1 + ' ' + r2]?.[w]) revHits++;
      r2 = r1;
      r1 = w;
    }
  }
  const chronRate = chronHits / chronQueries;
  const revRate = revHits / revQueries;
  assert.ok(chronRate > 0.45, `Chronological trigram hit rate must exceed 45%, got ${(chronRate * 100).toFixed(2)}%`);
  assert.ok(revRate < 0.01, `Reversed trigram hit rate baseline should be <1%, got ${(revRate * 100).toFixed(2)}%`);

  // End-to-end synthetic decoder test verifying chronological context order wins
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-mt-tri-'));
  const tmpModelPath = path.join(tmpDir, 'tri-order.json');
  const prevEnv = process.env.ALYA_MT_MODEL;
  try {
    fs.writeFileSync(
      tmpModelPath,
      JSON.stringify({
        phrases: {
          he: [['masachika', 10]],
          looked: [
            ['ona', 10],
            ['yanlış', 12],
          ],
          back: [
            ['baktı', 10],
            ['seçim', 12],
          ],
        },
        lm: {
          uni: { masachika: 0.05, ona: 0.02, baktı: 0.02, yanlış: 0.03, seçim: 0.03 },
          tri: {
            '<s> masachika': { ona: 0.8 },
            'masachika ona': { baktı: 0.85 },
          },
        },
      })
    );
    process.env.ALYA_MT_MODEL = tmpModelPath;
    assert.strictEqual(translate('He looked back.'), 'Masachika ona baktı.');
  } finally {
    if (prevEnv === undefined) delete process.env.ALYA_MT_MODEL;
    else process.env.ALYA_MT_MODEL = prevEnv;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('   ✓ Chronological trigram context order and first-word unigram scoring verified');
}

function testRepetitionAndStutterSuppression() {
  console.log('3. Testing adjacent stutter and sentence-level repetition penalties...');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-mt-rep-'));
  const tmpModelPath = path.join(tmpDir, 'stutter.json');
  const prevEnv = process.env.ALYA_MT_MODEL;
  try {
    fs.writeFileSync(
      tmpModelPath,
      JSON.stringify({
        phrases: {
          of: [
            ['bir', 500],
            ['güzel', 25],
          ],
          a: [
            ['bir', 600],
            ['gün', 25],
          ],
          long: [
            ['bir', 400],
            ['uzun', 20],
          ],
          summer: [
            ['bir', 400],
            ['yaz', 20],
          ],
        },
        lm: {
          uni: { bir: 0.25, güzel: 0.02, gün: 0.02, uzun: 0.02, yaz: 0.02 },
          tri: {},
        },
      })
    );
    process.env.ALYA_MT_MODEL = tmpModelPath;
    const decoded = translate('of a long summer');
    const outToks = words(decoded, 'tr');
    for (let i = 1; i < outToks.length; i++) {
      assert.notStrictEqual(outToks[i], outToks[i - 1], `Adjacent stutter leaked in "${decoded}"`);
    }
    const birCount = outToks.filter((w) => w === 'bir').length;
    assert.ok(birCount <= 1, `Repeated unigram "bir" must be suppressed across sentence, got "${decoded}"`);
  } finally {
    if (prevEnv === undefined) delete process.env.ALYA_MT_MODEL;
    else process.env.ALYA_MT_MODEL = prevEnv;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Real model stutter check (short & long sentences) & synchronous CLI check (without warmModel)
  delete process.env.ALYA_MT_MODEL;
  for (const sampleEn of [
    'I have never heard of a belly fetish.',
    'On the way home after the closing ceremony, Masachika had promised Alisa that they would meet occasionally during the summer, but when it came time to invite her, he could not find an excuse.',
  ]) {
    const realOut = translate(sampleEn);
    const realWords = words(realOut, 'tr');
    assert.ok(realWords.length >= 3, 'Real model translation must be non-empty');
    for (let i = 1; i < realWords.length; i++) {
      assert.notStrictEqual(realWords[i], realWords[i - 1], `Real model stuttered in "${realOut}"`);
    }
  }

  const cliOut = execFileSync(
    process.execPath,
    [path.join(ROOT, 'mt', 'translate.js'), 'I have never heard of a belly fetish.'],
    { cwd: ROOT, encoding: 'utf8' }
  ).trim();
  assert.ok(cliOut.includes('skor:'), 'CLI debug output must print score');
  assert.ok(!/\bbir bir\b/i.test(cliOut), `CLI output must not stutter "bir bir": ${cliOut}`);

  console.log('   ✓ Adjacent stutter suppression, sentence repetition penalty, and CLI sync execution verified');
}

function testWhisperBracePreservationAndUnknownWords() {
  console.log('4. Testing {…} Russian whisper preservation and unknown braced word copy-through...');

  delete process.env.ALYA_MT_MODEL;

  assert.strictEqual(translate('{Spasibo}'), '{Spasibo}');
  assert.strictEqual(translate('{Overwrite}'), '{Overwrite}');

  const inlineWhisper = translate('She whispered {Spasibo} in Russian.');
  assert.ok(inlineWhisper.includes('{spasibo}'), `Unknown Russian word inside braces must copy through: ${inlineWhisper}`);
  assert.strictEqual((inlineWhisper.match(/\{/g) || []).length, 1);
  assert.strictEqual((inlineWhisper.match(/\}/g) || []).length, 1);

  const cyrillicWhisper = translate('Alya murmured {Спасибо, милая} softly.');
  assert.ok(
    cyrillicWhisper.includes('{спасибо милая}'),
    `Cyrillic words inside braces must copy through without orphan braces: ${cyrillicWhisper}`
  );

  const multiWhisper = translate('She said {privet} and {spasibo}.');
  assert.ok(multiWhisper.includes('{privet}') && multiWhisper.includes('{spasibo}'), `Multiple whispers must survive: ${multiWhisper}`);

  const knownPlusUnknown = translate('{What the heck, uuu...}');
  assert.ok(knownPlusUnknown.startsWith('{') && knownPlusUnknown.endsWith('}'), `Standalone whisper must stay braced: ${knownPlusUnknown}`);
  assert.ok(knownPlusUnknown.toLowerCase().includes('uuu'), `Unknown token inside whisper must survive: ${knownPlusUnknown}`);
  assert.ok(!/\{\s|\s\}/.test(knownPlusUnknown), `No padding spaces allowed just inside braces: ${knownPlusUnknown}`);

  // Malformed / unbalanced / empty brace inputs must never emit orphan braces
  for (const malformed of ['{unclosed whisper Masachika', 'orphan close Masachika}', '{}', '{...}']) {
    const res = translate(malformed);
    assert.ok(!/[{}]/.test(res), `Malformed brace input "${malformed}" leaked orphan brace in "${res}"`);
  }
  assert.strictEqual(translate('{{Spasibo}}'), '{Spasibo}', 'Nested duplicate braces must collapse to a balanced pair');

  console.log('   ✓ Balanced {…} whisper preservation, unknown word copy-through, and orphan-brace guards verified');
}

function testHoldoutModelIsolation() {
  console.log('5. Testing ALYA_MT_MODEL switching and mt/eval.js holdout isolation...');

  const evalSrc = fs.readFileSync(path.join(ROOT, 'mt', 'eval.js'), 'utf8');
  assert.ok(!evalSrc.includes('bilingual.json'), 'mt/eval.js must not read unused data/bilingual.json');
  assert.ok(
    /process\.env\.ALYA_MT_MODEL\s*=/.test(evalSrc) && evalSrc.includes('model.holdout.json'),
    'mt/eval.js must set process.env.ALYA_MT_MODEL to model.holdout.json before calling translate'
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-mt-iso-'));
  const modelAPath = path.join(tmpDir, 'modelA.json');
  const modelBPath = path.join(tmpDir, 'modelB.json');
  const prevEnv = process.env.ALYA_MT_MODEL;

  try {
    const trainTiny = [
      { e: ['secret', 'holdout', 'token', 'NULL'], eRaw: ['secret', 'holdout', 'token'], f: ['gizli', 'ayrılmış', 'kelime'] },
      { e: ['secret', 'holdout', 'token', 'NULL'], eRaw: ['secret', 'holdout', 'token'], f: ['gizli', 'ayrılmış', 'kelime'] },
      { e: ['secret', 'alpha', 'beta', 'NULL'], eRaw: ['secret', 'alpha', 'beta'], f: ['gizli', 'alfa', 'beta'] },
      { e: ['gamma', 'holdout', 'delta', 'NULL'], eRaw: ['gamma', 'holdout', 'delta'], f: ['gama', 'ayrılmış', 'delta'] },
      { e: ['eps', 'zeta', 'token', 'NULL'], eRaw: ['eps', 'zeta', 'token'], f: ['eps', 'zeta', 'kelime'] },
    ];
    const trainWithoutHoldout = [
      { e: ['common', 'known', 'phrase', 'NULL'], eRaw: ['common', 'known', 'phrase'], f: ['ortak', 'bilinen', 'ifade'] },
      { e: ['common', 'known', 'phrase', 'NULL'], eRaw: ['common', 'known', 'phrase'], f: ['ortak', 'bilinen', 'ifade'] },
      { e: ['common', 'first', 'entry', 'NULL'], eRaw: ['common', 'first', 'entry'], f: ['ortak', 'ilk', 'kayıt'] },
      { e: ['second', 'known', 'item', 'NULL'], eRaw: ['second', 'known', 'item'], f: ['ikinci', 'bilinen', 'öğe'] },
      { e: ['third', 'fourth', 'phrase', 'NULL'], eRaw: ['third', 'fourth', 'phrase'], f: ['üçüncü', 'dördüncü', 'ifade'] },
    ];

    fs.writeFileSync(modelAPath, JSON.stringify(trainAll([...trainWithoutHoldout, ...trainTiny])));
    fs.writeFileSync(modelBPath, JSON.stringify(trainAll(trainWithoutHoldout)));

    process.env.ALYA_MT_MODEL = modelAPath;
    const leakedOut = translate('secret holdout token');
    assert.strictEqual(leakedOut, 'Gizli ayrılmış kelime.', 'Leaked model must know holdout sentence');

    process.env.ALYA_MT_MODEL = modelBPath;
    const isolatedOut = translate('secret holdout token');
    assert.strictEqual(isolatedOut, '', 'Isolated holdout model must not leak phrases from previously loaded model');
    assert.strictEqual(translate('common known phrase'), 'Ortak bilinen ifade.');
  } finally {
    if (prevEnv === undefined) delete process.env.ALYA_MT_MODEL;
    else process.env.ALYA_MT_MODEL = prevEnv;
    loadModel(); // restore default model cache
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('   ✓ Path-aware ALYA_MT_MODEL reload and holdout isolation verified');
}

async function testWarmModelAndServerMtEndpoint() {
  console.log('6. Testing async warmModel shared promise, /api/mt endpoint, and missing-model HTTP 500 resilience...');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alya-mt-warm-'));
  const warmPath = path.join(tmpDir, 'warm-model.json');
  const prevEnv = process.env.ALYA_MT_MODEL;

  fs.writeFileSync(
    warmPath,
    JSON.stringify({
      phrases: {
        alya: [['alya', 20]],
        smiled: [['gülümsedi', 20]],
      },
      lm: {
        uni: { alya: 0.2, gülümsedi: 0.2 },
        tri: { '<s> alya': { gülümsedi: 0.9 } },
      },
    })
  );

  let asyncReadCalls = 0;
  let syncReadCalls = 0;
  const origAsyncRead = fs.promises.readFile;
  const origSyncRead = fs.readFileSync;

  try {
    fs.promises.readFile = function (...args) {
      if (String(args[0]) === warmPath) asyncReadCalls++;
      return origAsyncRead.apply(this, args);
    };
    fs.readFileSync = function (...args) {
      if (String(args[0]) === warmPath) syncReadCalls++;
      return origSyncRead.apply(this, args);
    };

    process.env.ALYA_MT_MODEL = warmPath;
    const [m1, m2, m3] = await Promise.all([warmModel(), warmModel(), warmModel()]);
    assert.strictEqual(asyncReadCalls, 1, 'Concurrent warmModel() calls must share a single in-flight readFile promise');
    assert.strictEqual(syncReadCalls, 0, 'warmModel() must not invoke fs.readFileSync');
    assert.strictEqual(m1, m2);
    assert.strictEqual(m2, m3);

    // Subsequent translate() must use warmed cache with zero sync reads
    assert.strictEqual(translate('Alya smiled {spasibo}'), 'Alya gülümsedi {spasibo}');
    assert.strictEqual(syncReadCalls, 0, 'translate() after warmModel() must not invoke fs.readFileSync');
  } finally {
    fs.promises.readFile = origAsyncRead;
    fs.readFileSync = origSyncRead;
  }

  // Test HTTP /api/mt endpoint (200 OK, 400 missing q, and 500 missing model without crashing server)
  try {
    await new Promise((resolve, reject) => {
      appServer.listen(0, '127.0.0.1', async () => {
        try {
          const port = appServer.address().port;

          const badReq = await fetchRaw(port, '/api/mt?q=%20%20');
          assert.strictEqual(badReq.status, 400, 'Empty q parameter must return HTTP 400');

          process.env.ALYA_MT_MODEL = warmPath;
          const okRes = await fetchRaw(port, '/api/mt?q=' + encodeURIComponent('Alya smiled {spasibo}'));
          assert.strictEqual(okRes.status, 200, 'Valid /api/mt request must return HTTP 200');
          const okJson = JSON.parse(okRes.body);
          assert.strictEqual(okJson.out, 'Alya gülümsedi {spasibo}');

          // Point ALYA_MT_MODEL to a missing file: background warmModel + /api/mt must return 500 without crashing server
          process.env.ALYA_MT_MODEL = path.join(tmpDir, 'missing-model.json');
          await warmModel().catch(() => {});
          const errRes = await fetchRaw(port, '/api/mt?q=Alya');
          assert.strictEqual(errRes.status, 500, 'Missing model file must return HTTP 500 on /api/mt');
          const errJson = JSON.parse(errRes.body);
          assert.ok(errJson.error, 'HTTP 500 response must include error message');

          // Server must remain alive and serve other routes and recover when ALYA_MT_MODEL is restored
          const bookRes = await fetchRaw(port, '/api/book?v=4');
          assert.strictEqual(bookRes.status, 200, '/api/book?v=4 must remain healthy after /api/mt 500 error');

          delete process.env.ALYA_MT_MODEL;
          const recoveredRes = await fetchRaw(port, '/api/mt?q=' + encodeURIComponent('{Spasibo}'));
          assert.strictEqual(recoveredRes.status, 200, '/api/mt must recover once ALYA_MT_MODEL points to valid model.json');
          assert.strictEqual(JSON.parse(recoveredRes.body).out, '{Spasibo}');

          resolve();
        } catch (err) {
          reject(err);
        } finally {
          appServer.close();
        }
      });
    });

    // Also verify server.js start() preloads warmModel without crashing when ALYA_MT_MODEL is missing
    await new Promise((resolve, reject) => {
      const probe = http.createServer();
      probe.listen(0, '127.0.0.1', () => {
        const freePort = probe.address().port;
        probe.close(() => {
          const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
            cwd: ROOT,
            env: {
              ...process.env,
              PORT: String(freePort),
              ALYA_MT_MODEL: path.join(tmpDir, 'nonexistent-startup-model.json'),
            },
            stdio: ['ignore', 'pipe', 'pipe'],
          });
          let stdout = '';
          let stderr = '';
          child.stdout.on('data', (d) => {
            stdout += d.toString('utf8');
          });
          child.stderr.on('data', (d) => {
            stderr += d.toString('utf8');
          });
          const poll = async () => {
            for (let attempt = 0; attempt < 40; attempt++) {
              if (stdout.includes('Okuyucu hazır:')) break;
              await new Promise((r) => setTimeout(r, 50));
            }
            try {
              const mt500 = await fetchRaw(freePort, '/api/mt?q=hello');
              assert.strictEqual(mt500.status, 500, 'Spawned server.js with missing model must return HTTP 500 on /api/mt');
              assert.strictEqual(stderr, '', `Spawned server.js must not emit unhandled rejection stderr: ${stderr}`);
              child.kill('SIGTERM');
              resolve();
            } catch (err) {
              child.kill('SIGTERM');
              reject(err);
            }
          };
          poll();
        });
      });
    });
  } finally {
    if (prevEnv === undefined) delete process.env.ALYA_MT_MODEL;
    else process.env.ALYA_MT_MODEL = prevEnv;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('   ✓ Async warmModel deduplication, start() preload, and /api/mt HTTP 200/400/500 behavior verified');
}

async function run() {
  console.log('=== Starting MT Trigram Decoder & Holdout Evaluation Tests ===\n');
  testTokenizeAndRegeneratedModelBraces();
  testChronologicalTrigramScoringAndFirstWordUnigram();
  testRepetitionAndStutterSuppression();
  testWhisperBracePreservationAndUnknownWords();
  testHoldoutModelIsolation();
  await testWarmModelAndServerMtEndpoint();
  console.log('\n=== All MT Trigram Decoder Tests Passed! ===');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
