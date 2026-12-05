#!/usr/bin/env node
// GitHub Pages statik site derleyicisi -> dist/
// public/ içeriğini, pages5..pages12 görsellerini ve books/v<vol>.json statik kitap paketlerini dist/ dizinine üretir.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT, VOLUME_KEYS, VOLUMES } = require('./lib/volumes');

const DIST = path.join(ROOT, 'dist');
const PUB = path.join(ROOT, 'public');

// 1) Önce güncel bundle.js / bundle-art.js / sw.js ve books/v*.json üret
execFileSync(process.execPath, [path.join(__dirname, 'build_bundle.js')], { stdio: 'inherit' });

// 2) dist/ dizinini temizle ve public/ ağacını kopyala
fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(PUB, DIST, { recursive: true });
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

// 3) Kopyalanan dist/books/v<vol>.json paketlerinden kaynak aynalarını ve WebP varlıklarını doğrula
const booksDir = path.join(DIST, 'books');
fs.mkdirSync(booksDir, { recursive: true });

let builtCount = 0;
let missingBooks = 0;
let invalidSources = 0;
let missingAssets = 0;

for (const k of VOLUME_KEYS) {
  const cfg = VOLUMES[k];
  if (!fs.existsSync(cfg.sourceFile) || !fs.existsSync(cfg.finalFile)) continue;

  const legacyPath = path.join(booksDir, `${k}.json`);
  if (fs.existsSync(legacyPath)) {
    fs.unlinkSync(legacyPath);
  }

  const bookPath = path.join(booksDir, `v${k}.json`);
  if (!fs.existsSync(bookPath)) {
    console.error(`✗ Eksik statik cilt paketi (Cilt ${k}): books/v${k}.json`);
    missingBooks++;
    continue;
  }

  const book = JSON.parse(fs.readFileSync(bookPath, 'utf8'));
  const expectedSources = Array.isArray(cfg.sources) ? cfg.sources : [];
  const hasMatchingSources =
    Array.isArray(book.sources) &&
    book.sources.length === expectedSources.length &&
    expectedSources.every(
      (s, idx) => book.sources[idx] && book.sources[idx].label === s.label && book.sources[idx].url === s.url
    );
  if (!hasMatchingSources) {
    console.error(
      `✗ Kaynak aynası uyuşmazlığı (Cilt ${k}): beklenen ${expectedSources.length}, bulunan ${
        Array.isArray(book.sources) ? book.sources.length : 'yok'
      }`
    );
    invalidSources++;
  }

  for (const p of book.pages) {
    if (p.art && k !== '4' && k !== '4.5') {
      const assetPath = p.img ? path.join(DIST, p.img) : null;
      if (!assetPath || !fs.existsSync(assetPath)) {
        console.error(`✗ Eksik illüstrasyon dosyası (Cilt ${k}): ${p.img}`);
        missingAssets++;
      }
    }
  }

  builtCount++;
}

if (missingBooks > 0 || invalidSources > 0 || missingAssets > 0) {
  console.error(
    `✗ Statik derleme başarısız: ${missingBooks} eksik cilt paketi, ${invalidSources} kaynak hatası, ${missingAssets} eksik illüstrasyon.`
  );
  process.exit(1);
}

console.log(`✓ Statik site hazır: dist/ (${builtCount} cilt, .nojekyll + books/v*.json + WebP varlıkları doğrulandı).`);
