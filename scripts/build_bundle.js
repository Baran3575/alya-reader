// Tarayıcıya gömülecek veri paketi: Cilt 4 – 12 Türkçe + İngilizce + bölümler.
// Sunucuya ihtiyaç duymadan okuma için public/bundle.js ve public/bundle-art.js üretir.
// Kullanım: node scripts/build_bundle.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');
const { execFileSync } = require('child_process');
const { buildBook } = require('../server.js');
const { ROOT, VOLUME_KEYS, VOLUMES } = require('./lib/volumes');
const { loadArtSeed } = require('./lib/art_seed');

const OUT = path.join(ROOT, 'public', 'bundle.js');
const ART_OUT = path.join(ROOT, 'public', 'bundle-art.js');
const SW_OUT = path.join(ROOT, 'public', 'sw.js');
const BOOKS_DIR = path.join(ROOT, 'public', 'books');

function loadExistingArtBundle() {
  const seeded = loadArtSeed();
  const result = {
    data: {
      ...(seeded['4'] ? { '4': { ...seeded['4'] } } : {}),
      ...(seeded['4.5'] ? { '4.5': { ...seeded['4.5'] } } : {}),
    },
    index: null,
  };
  for (const k of ['4', '4.5']) {
    const chunkFile = path.join(BOOKS_DIR, `art-${k}.json`);
    if (fs.existsSync(chunkFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(chunkFile, 'utf8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          result.data[k] = { ...(result.data[k] || {}), ...parsed };
        }
      } catch {}
    }
  }

  if (fs.existsSync(ART_OUT)) {
    try {
      const code = fs.readFileSync(ART_OUT, 'utf8');
      const sandbox = { window: {} };
      vm.runInNewContext(code, sandbox, { timeout: 2000 });
      if (sandbox.window.ALYA_ART_INDEX) result.index = sandbox.window.ALYA_ART_INDEX;
      if (sandbox.window.ALYA_ART) {
        for (const k of ['4', '4.5']) {
          if (sandbox.window.ALYA_ART[k] && typeof sandbox.window.ALYA_ART[k] === 'object') {
            result.data[k] = { ...(result.data[k] || {}), ...sandbox.window.ALYA_ART[k] };
          }
        }
      }
    } catch {}
  }

  // Yedek: çekirdek dosya da bulunamazsa tam git klonlarında geçmişten kurtar
  if (
    !result.data['4'] ||
    !Object.keys(result.data['4']).length ||
    !result.data['4.5'] ||
    !Object.keys(result.data['4.5']).length
  ) {
    try {
      const revs = execFileSync('git', ['log', '--format=%H', '--', 'public/bundle-art.js'], {
        cwd: ROOT,
        encoding: 'utf8',
      })
        .trim()
        .split(/\r?\n/)
        .filter(Boolean);
      for (const rev of revs) {
        const legacyCode = execFileSync('git', ['show', `${rev}:public/bundle-art.js`], {
          cwd: ROOT,
          encoding: 'utf8',
          maxBuffer: 24 * 1024 * 1024,
        });
        if (!legacyCode.includes('window.ALYA_ART=')) continue;
        const sandbox = { window: {} };
        vm.runInNewContext(legacyCode, sandbox, { timeout: 3000 });
        if (sandbox.window.ALYA_ART) {
          for (const k of ['4', '4.5']) {
            if (!result.data[k] && sandbox.window.ALYA_ART[k]) {
              result.data[k] = sandbox.window.ALYA_ART[k];
            }
          }
          break;
        }
      }
    } catch {}
  }

  return result;
}

const existingArtBundle = loadExistingArtBundle();
const existingArt = existingArtBundle.data;
const vols = {};
const art = {};

for (const k of VOLUME_KEYS) {
  const cfg = VOLUMES[k];
  if (!fs.existsSync(cfg.sourceFile) || !fs.existsSync(cfg.finalFile)) continue;

  const book = buildBook({
    key: cfg.key,
    dataDir: cfg.dataDir,
    imgPrefix: cfg.imgPrefix,
    volume: cfg.label,
    titlesFile: cfg.titlesFile,
    flip: cfg.flip,
    source: cfg.source,
    sources: cfg.sources,
  });

  // Cilt 4 ve 4.5 için ham görsel klasörü gitignore'da olduğundan gömülü data URI çekirdeğini koru
  if (k === '4' || k === '4.5') {
    art[k] = { ...(existingArt[k] || {}) };
    const diskDir = path.join(ROOT, cfg.imgDir);
    if (fs.existsSync(diskDir)) {
      for (const p of book.pages) {
        if (!p.art) continue;
        const pad = String(p.n).padStart(3, '0');
        const f = path.join(diskDir, `${pad}.webp`);
        if (fs.existsSync(f)) {
          art[k][pad] = 'data:image/webp;base64,' + fs.readFileSync(f).toString('base64');
        }
      }
    }
  }

  // Statik barındırma (GitHub Pages alt dizini dahil) için yalnızca gerçek varlığı olan yolları göreli yap
  for (const p of book.pages) {
    const pad = String(p.n).padStart(3, '0');
    const hasEmbedded = Boolean(art[k] && art[k][pad]);
    if (p.img || (p.art && hasEmbedded)) {
      p.img = cfg.relImgPrefix + pad + '.webp';
      p.hasImg = true;
    } else {
      p.img = null;
      if (hasEmbedded) p.hasImg = true;
    }
    if (p.scan) {
      p.scan = String(p.scan).replace(/^\/+/, '');
    }
  }
  vols[k] = book;
}

// cilt başına ayrı JSON parçaları (ilk yükleme hafif olsun)
fs.mkdirSync(BOOKS_DIR, { recursive: true });
const manifestVols = {};
for (const [k, book] of Object.entries(vols)) {
  fs.writeFileSync(path.join(BOOKS_DIR, 'v' + k + '.json'), JSON.stringify(book));
  const legacyBookFile = path.join(BOOKS_DIR, k + '.json');
  if (fs.existsSync(legacyBookFile)) {
    fs.unlinkSync(legacyBookFile);
  }
  const artFile = path.join(BOOKS_DIR, 'art-' + k + '.json');
  if (art[k] && Object.keys(art[k]).length) {
    fs.writeFileSync(artFile, JSON.stringify(art[k]));
  } else if (fs.existsSync(artFile)) {
    fs.unlinkSync(artFile);
  }
  manifestVols[k] = {
    label: book.volume || 'Cilt ' + k,
    total: book.total,
    chapters: book.chapters,
    scan: book.pages.some((p) => p.scan),
  };
}

// Sürüm damgası: manifest + çeviri/kaynak/bölüm/tarama içerik özetleri + kaynak aynaları + görseller.
// Böylece çeviri metni, bölüm başlıkları, tarama haritası veya kaynak listesi değiştiğinde
// tarayıcı (localStorage) ve Service Worker önbelleği kendiliğinden yenilenir.
const DATA_HASH_FILES = ['paragraphs_final.json', 'source.json', 'chapters.json', 'scan_map.json'];
const dataSig = VOLUME_KEYS.map((k) => {
  const dir = path.join(ROOT, VOLUMES[k].dataDir);
  const digests = DATA_HASH_FILES.map((name) => {
    const f = path.join(dir, name);
    if (!fs.existsSync(f)) return name + ':-';
    return name + ':' + crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
  }).join(',');
  return k + ':' + digests;
}).join('|');
// Görsel içerik imzası: bir illüstrasyon dosyası değiştiğinde (aynı ad, yeni çizim)
// istemci önbelleği kendiliğinden düşsün. Yalnızca gövde illüstrasyonları (scan/ hariç).
const imgSigParts = [];
for (const k of VOLUME_KEYS) {
  const dir = path.join(ROOT, VOLUMES[k].imgDir);
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).sort()) {
      if (!f.endsWith('.webp')) continue;
      const fp = path.join(dir, f);
      if (!fs.statSync(fp).isFile()) continue;
      imgSigParts.push(k + '/' + f + ':' + crypto.createHash('sha1').update(fs.readFileSync(fp)).digest('hex').slice(0, 10));
    }
  }
  if (art[k]) {
    for (const pad of Object.keys(art[k]).sort()) {
      imgSigParts.push(
        k + '/art-' + pad + ':' + crypto.createHash('sha1').update(String(art[k][pad])).digest('hex').slice(0, 10)
      );
    }
  }
}
const imgSig = imgSigParts.join('|');
const sourcesPath = path.join(ROOT, 'data', 'sources.json');
const srcSig = fs.existsSync(sourcesPath)
  ? crypto.createHash('sha1').update(fs.readFileSync(sourcesPath)).digest('hex')
  : '';
const raw = JSON.stringify({ vols: manifestVols });
const hash = crypto
  .createHash('sha1')
  .update(raw + '|' + dataSig + '|' + srcSig + '|' + imgSig)
  .digest('hex')
  .slice(0, 12);

const body =
  '/* otomatik üretildi: scripts/build_bundle.js — elle düzenlemeyin */\n' +
  '/* yalnızca cilt manifesti; metin public/books/v<CİLT>.json dosyalarından yüklenir */\n' +
  'window.ALYA_BUNDLE=' + raw + ';\n' +
  'window.ALYA_BUNDLE_VERSION=' + JSON.stringify(hash) + ';\n';

fs.writeFileSync(OUT, body);

if (fs.existsSync(SW_OUT)) {
  const swCode = fs.readFileSync(SW_OUT, 'utf8');
  const nextSwCode = swCode.replace(/^const VERSION\s*=\s*['"][^'"]*['"];/m, `const VERSION = 'alya-${hash}';`);
  if (nextSwCode !== swCode) {
    fs.writeFileSync(SW_OUT, nextSwCode);
  }
}

const artIndex = Object.fromEntries(Object.entries(art).map(([k, v]) => [k, Object.keys(v).length]));

const artBody =
  '/* otomatik üretildi: scripts/build_bundle.js — illüstrasyon görselleri cilt başına public/books/art-<cilt>.json içinde */\n' +
  'window.ALYA_ART_INDEX=' + JSON.stringify(artIndex) + ';\n';
fs.writeFileSync(ART_OUT, artBody);

console.log(
  'illüstrasyon (gömülü Cilt 4/4.5):',
  Object.values(art).reduce((a, o) => a + Object.keys(o).length, 0),
  'görsel |',
  (artBody.length / 1048576).toFixed(2),
  'MB'
);
const kb = (body.length / 1024).toFixed(0);
console.log('yazıldı:', path.relative(ROOT, OUT), kb + ' KB', '| sürüm:', hash);
for (const [k, b] of Object.entries(vols)) {
  const paras = b.pages.reduce((a, p) => a + p.tr.length, 0);
  console.log('  Cilt ' + k + ':', b.total, 'sayfa |', paras, 'paragraf |', b.chapters.length, 'bölüm');
}
