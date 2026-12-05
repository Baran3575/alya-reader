// Cilt 4 ve Cilt 4.5 gömülü WebP illüstrasyon çekirdeği (scripts/lib/art_seed_v4_45.json.gz).
// Sığ git klonlarında (fetch-depth: 1 / GitHub Actions) ve temiz çalışma dizinlerinde
// git geçmişine veya gitignore altındaki public/pages* klasörlerine ihtiyaç duymadan çalışır.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ART_SEED_PATH = path.join(__dirname, 'art_seed_v4_45.json.gz');
const DATA_URI_PREFIX = 'data:image/webp;base64,';

// Cilt 4.5 çekirdeğinde cleanLen < 220 nedeniyle yer alan ancak çizim olmayan düz İngilizce metin taramaları.
// Orijinal görünümde sayfa taraması olarak korunur, Çeviri görünümünde illüstrasyon (art: true) sayılmaz.
const SEED_TEXT_ONLY_SCAN_PAGES = {
  '4.5': new Set(['083', '155', '298']),
};

const seedCache = new Map();

function isValidWebpBuffer(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 32 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function decodeWebpDataUri(uri) {
  if (typeof uri !== 'string' || !uri.startsWith(DATA_URI_PREFIX)) return null;
  const b64 = uri.slice(DATA_URI_PREFIX.length).trim();
  if (!b64) return null;
  const buf = Buffer.from(b64, 'base64');
  return isValidWebpBuffer(buf) ? buf : null;
}

function loadArtSeed(seedPath = ART_SEED_PATH) {
  const resolved = path.resolve(seedPath);
  if (!fs.existsSync(resolved)) return {};
  let sig = '';
  try {
    const st = fs.statSync(resolved);
    sig = `${st.mtimeMs}:${st.size}`;
  } catch {
    return {};
  }

  const cached = seedCache.get(resolved);
  if (cached && cached.sig === sig) {
    return cached.data;
  }

  try {
    const raw = zlib.gunzipSync(fs.readFileSync(resolved)).toString('utf8');
    const parsed = JSON.parse(raw);
    const data = {};
    for (const [vol, pack] of Object.entries(parsed || {})) {
      if (!pack || typeof pack !== 'object' || Array.isArray(pack)) continue;
      const cleanPack = {};
      for (const [pg, uri] of Object.entries(pack)) {
        if (typeof uri === 'string' && uri.startsWith(DATA_URI_PREFIX)) {
          cleanPack[String(pg).padStart(3, '0')] = uri;
        }
      }
      data[vol] = cleanPack;
    }
    seedCache.set(resolved, { sig, data, buffers: new Map() });
    return data;
  } catch {
    return {};
  }
}

function getSeedArtPack(volKey, seedPath = ART_SEED_PATH) {
  const all = loadArtSeed(seedPath);
  const pack = all[String(volKey)];
  return pack && Object.keys(pack).length > 0 ? pack : null;
}

function hasSeedArtPage(volKey, pageNum, seedPath = ART_SEED_PATH) {
  const pack = getSeedArtPack(volKey, seedPath);
  if (!pack) return false;
  const pad = String(pageNum).padStart(3, '0');
  return Boolean(pack[pad]);
}

function isSeedIllustrationPage(volKey, pageNum, seedPath = ART_SEED_PATH) {
  const v = String(volKey);
  const pad = String(pageNum).padStart(3, '0');
  if (SEED_TEXT_ONLY_SCAN_PAGES[v] && SEED_TEXT_ONLY_SCAN_PAGES[v].has(pad)) {
    return false;
  }
  return hasSeedArtPage(v, pageNum, seedPath);
}

function getSeedArtWebpBuffer(volKey, pageNum, seedPath = ART_SEED_PATH) {
  const resolved = path.resolve(seedPath);
  const pack = getSeedArtPack(volKey, resolved);
  if (!pack) return null;
  const pad = String(pageNum).padStart(3, '0');
  const uri = pack[pad];
  if (!uri) return null;

  const cached = seedCache.get(resolved);
  const bufKey = `${volKey}:${pad}`;
  if (cached && cached.buffers.has(bufKey)) {
    return cached.buffers.get(bufKey);
  }
  const buf = decodeWebpDataUri(uri);
  if (buf && cached) {
    cached.buffers.set(bufKey, buf);
  }
  return buf;
}

module.exports = {
  ART_SEED_PATH,
  DATA_URI_PREFIX,
  SEED_TEXT_ONLY_SCAN_PAGES,
  isValidWebpBuffer,
  decodeWebpDataUri,
  loadArtSeed,
  getSeedArtPack,
  hasSeedArtPage,
  isSeedIllustrationPage,
  getSeedArtWebpBuffer,
};
