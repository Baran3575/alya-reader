#!/usr/bin/env node
// GitHub Pages statik site derleyicisi -> dist/
// public/ içeriğini, pages5..pages12 görsellerini ve books/v<vol>.json statik kitap paketlerini dist/ dizinine üretir.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { ROOT, VOLUME_KEYS, VOLUMES } = require('./lib/volumes');
const { decodeWebpDataUri, isValidWebpBuffer } = require('./lib/art_seed');

const DIST = path.join(ROOT, 'dist');
const PUB = path.join(ROOT, 'public');
const skipBundle = process.argv.includes('--skip-bundle');

// 1) Önce güncel bundle.js / bundle-art.js / sw.js ve books/v*.json + books/art-*.json üret
if (!skipBundle) {
  execFileSync(process.execPath, [path.join(__dirname, 'build_bundle.js')], { stdio: 'inherit' });
}

// 2) dist/ dizinini temizle ve public/ ağacını kopyala
fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(PUB, DIST, { recursive: true });
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

// 3) Kopyalanan dist/books/v<vol>.json paketlerinden kaynak aynalarını ve tüm 11 cildin WebP / gömülü görsellerini doğrula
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

  let artPack = null;
  if (k === '4' || k === '4.5') {
    const artPath = path.join(booksDir, `art-${k}.json`);
    if (!fs.existsSync(artPath)) {
      console.error(`✗ Eksik gömülü illüstrasyon paketi (Cilt ${k}): books/art-${k}.json`);
      missingAssets++;
    } else {
      try {
        artPack = JSON.parse(fs.readFileSync(artPath, 'utf8'));
      } catch (e) {
        console.error(`✗ Bozuk illüstrasyon paketi (Cilt ${k}): books/art-${k}.json (${e.message})`);
        missingAssets++;
      }
    }

    // Gömülü data URI görsellerini dist/pages*/ altına gerçek .webp dosyaları olarak da yaz (doğrudan URL erişimi için)
    if (artPack && typeof artPack === 'object') {
      const targetImgDir = path.join(DIST, cfg.relImgPrefix);
      fs.mkdirSync(targetImgDir, { recursive: true });
      for (const [pad, uri] of Object.entries(artPack)) {
        const outWebp = path.join(targetImgDir, `${String(pad).padStart(3, '0')}.webp`);
        if (!fs.existsSync(outWebp)) {
          const buf = decodeWebpDataUri(uri);
          if (!buf) {
            console.error(`✗ Geçersiz gömülü WebP verisi (Cilt ${k}, sayfa ${pad})`);
            missingAssets++;
          } else {
            fs.writeFileSync(outWebp, buf);
          }
        }
      }
    }
  }

  const artPages = book.pages.filter((p) => p.art);
  if (artPages.length === 0) {
    console.error(`✗ Cilt ${k} içinde hiç illüstrasyon sayfası bulunamadı (art=0).`);
    missingAssets++;
  }

  for (const p of book.pages) {
    const pad = String(p.n).padStart(3, '0');
    if (p.art) {
      if (k === '4' || k === '4.5') {
        if (!artPack || !artPack[pad] || !decodeWebpDataUri(artPack[pad])) {
          console.error(`✗ Eksik gömülü illüstrasyon kaydı (Cilt ${k}, sayfa ${pad}): books/art-${k}.json`);
          missingAssets++;
        }
      }
      const assetPath = p.img ? path.join(DIST, String(p.img).replace(/^\/+/, '')) : null;
      if (!assetPath || !fs.existsSync(assetPath) || !isValidWebpBuffer(fs.readFileSync(assetPath))) {
        console.error(`✗ Eksik veya bozuk illüstrasyon dosyası (Cilt ${k}, sayfa ${p.n}): ${p.img}`);
        missingAssets++;
      }
    } else if (p.img) {
      const assetPath = path.join(DIST, String(p.img).replace(/^\/+/, ''));
      if (!fs.existsSync(assetPath)) {
        console.error(`✗ Karşılıksız görsel yolu (Cilt ${k}, sayfa ${p.n}): ${p.img}`);
        missingAssets++;
      }
    }

    if (p.scan) {
      const scanPath = path.join(DIST, String(p.scan).replace(/^\/+/, ''));
      if (!fs.existsSync(scanPath)) {
        console.error(`✗ Eksik sayfa taraması (Cilt ${k}, sayfa ${p.n}): ${p.scan}`);
        missingAssets++;
      }
    }
  }

  builtCount++;
}

if (missingBooks > 0 || invalidSources > 0 || missingAssets > 0) {
  console.error(
    `✗ Statik derleme başarısız: ${missingBooks} eksik cilt paketi, ${invalidSources} kaynak hatası, ${missingAssets} eksik/bozuk görsel.`
  );
  process.exit(1);
}

console.log(`✓ Statik site hazır: dist/ (${builtCount} cilt, .nojekyll + books/v*.json + books/art-*.json + WebP varlıkları doğrulandı).`);
