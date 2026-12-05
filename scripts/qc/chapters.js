// Bölüm haritası yardımcıları: sayfa yerine bölüm bazlı çalışmak için.
const fs = require('fs');
const path = require('path');
const { buildBook } = require('../../server.js');
const { VOLUMES } = require('../lib/volumes.js');

const ROOT = path.join(__dirname, '..', '..');
const BOOK_CACHE = new Map();

function volumeSig(cfg) {
  return [cfg.sourceFile, cfg.finalFile, cfg.titlesFile]
    .map((fp) => {
      try {
        const st = fs.statSync(fp);
        return `${st.mtimeMs}:${st.size}`;
      } catch {
        return '-';
      }
    })
    .join('|');
}

function loadBookMeta(vol) {
  const key = String(vol || '').trim();
  const p = path.join(ROOT, 'public', 'books', `v${key}.json`);
  if (fs.existsSync(p)) {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  }
  const cfg = VOLUMES[key];
  if (!cfg || !fs.existsSync(cfg.sourceFile) || !fs.existsSync(cfg.finalFile)) {
    return null;
  }
  const sig = volumeSig(cfg);
  const cached = BOOK_CACHE.get(key);
  if (cached && cached.sig === sig) {
    return cached.book;
  }
  const book = buildBook({
    dataDir: cfg.dataDir,
    imgPrefix: cfg.imgPrefix,
    volume: cfg.label,
    titlesFile: cfg.titlesFile,
    flip: cfg.flip,
    source: cfg.source,
    sources: cfg.sources,
  });
  BOOK_CACHE.set(key, { sig, book });
  return book;
}

function chaptersOf(vol) {
  const b = loadBookMeta(vol);
  if (!b) return [];
  const list = (b.chapters || []).slice().sort((x, y) => x.page - y.page);
  const total = Number(b.total) || (list.length ? list[list.length - 1].page : 1);
  return list.map((c, i) => ({
    n: i,
    page: c.page,
    label: c.label || `Bölüm ${i}`,
    title: c.title || '',
    from: c.page,
    to: i + 1 < list.length ? list[i + 1].page - 1 : total,
  }));
}

// spec: "3" (sıra) | "Bölüm 3" | "Sonsöz" | başlık parçası
function findChapter(vol, spec) {
  const chs = chaptersOf(vol);
  if (!chs.length || spec == null) return null;
  const s = String(spec).trim().toLocaleLowerCase('tr');
  if (!s) return null;
  return (
    chs.find((c) => `${c.label} ${c.title}`.toLocaleLowerCase('tr') === s) ||
    chs.find((c) => c.label.toLocaleLowerCase('tr') === s) ||
    chs.find((c) => c.label.toLocaleLowerCase('tr') === `bölüm ${s}`) ||
    chs.find((c) => String(c.n) === s) ||
    chs.find((c) => `${c.label} ${c.title}`.toLocaleLowerCase('tr').includes(s)) ||
    null
  );
}

function range(vol, spec) {
  const c = findChapter(vol, spec);
  return c ? { from: c.from, to: c.to, chapter: c } : null;
}

module.exports = { chaptersOf, findChapter, range };
