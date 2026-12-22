// Elle düzeltmeler: patches.json { "sayfa.index": "yeni metin" | ["parça 1", "parça 2", ...] }
// Kullanım:
//   node scripts/patch.js [--volume <v>]             # yamaları doğrula ve uygula
//   node scripts/patch.js [--volume <v>] --dry-run   # yalnızca regresyon ve şema kontrolü yap (yazma)
const fs = require('fs');
const path = require('path');
const { score } = require('./qc/quality');
const { VOLUME_KEYS, resolveVolume, parseVolumeArg } = require('./lib/volumes');
const { hasUnbalancedDelim, hasLiteralAsteriskProse, findEnSlangMatches } = require('./qc/verify');

const ROOT = path.join(__dirname, '..');

const EN_RESIDUE_RE = /(?<!\p{L})(?:the|and|with|that|this|from|have|would|could|should|about|there|their|which)(?!\p{L})/gui;
const FORBIDDEN_TN_RE =
  /(?:(?<!\p{L})(?:TN|T\/N|TL\s*Note)\s*:|translator[’']?s\s+note|\[[1-9]\]\s*:)/iu;
const ANY_CN_RE = /(?<!\p{L})ÇN\s*:/giu;
const STANDALONE_CN_RE = /^\s*ÇN\s*:\s*\S/u;
const CORNER_QUOTE_RE = /[『』「」]/;
const CYRILLIC_RE = /\p{Script=Cyrillic}/u;

function hasForbiddenPatchNote(text) {
  const s = String(text || '');
  if (FORBIDDEN_TN_RE.test(s)) return true;
  const cnMatches = s.match(ANY_CN_RE);
  if (!cnMatches || cnMatches.length === 0) return false;
  if (cnMatches.length > 1) return true;
  return !STANDALONE_CN_RE.test(s);
}

function resolvePatchFile(volCfg) {
  const patchFileName = volCfg.key === '4' ? 'patches.json' : `patches${volCfg.slug}.json`;
  return path.join(__dirname, patchFileName);
}

function validatePatchParagraphText(label, text, errors) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    errors.push(`Yama metni boş olmayan bir dize olmalıdır: "${label}"`);
    return;
  }

  if (/["']/.test(text)) {
    errors.push(`Yama metninde düz tırnak/kesme bulundu: "${label}" -> lütfen kıvrık tırnak (“ ” ’) kullanın.`);
  }

  if (hasUnbalancedDelim(text, '{', '}')) {
    errors.push(`Yama metninde dengesiz süslü parantez ({…}) bulundu: "${label}"`);
  }

  if (hasUnbalancedDelim(text, '[', ']')) {
    errors.push(`Yama metninde dengesiz köşeli parantez ([…]) bulundu: "${label}"`);
  }

  if (CORNER_QUOTE_RE.test(text)) {
    errors.push(`Yama metninde Japonca köşe tırnağı (『』「」) bulundu: "${label}"`);
  }

  if (CYRILLIC_RE.test(text)) {
    errors.push(`Yama metninde Kiril karakteri bulundu: "${label}"`);
  }

  if (hasForbiddenPatchNote(text)) {
    errors.push(`Yama metninde çevirmen notu bulundu: "${label}"`);
  }

  if (hasLiteralAsteriskProse(text)) {
    errors.push(`Yama metninde ham yıldız imi (*) bulundu: "${label}"`);
  }

  const slangMatches = findEnSlangMatches(text);
  if (slangMatches.length > 0) {
    errors.push(`Yama metninde İngilizce ünlem/argo kalıntısı bulundu: "${label}" -> ${slangMatches.join(', ')}`);
  }

  const cleanEn = text.replace(/https?:\s*\/\/[^\n]+/gi, '');
  const enMatches = cleanEn.match(EN_RESIDUE_RE);
  if (enMatches && enMatches.length > 0) {
    errors.push(`Yama metninde İngilizce kalıntı kelime bulundu: "${label}" -> ${enMatches.join(', ')}`);
  }
}

function validatePatches(patches, data) {
  const errors = [];
  const warnings = [];
  const applied = [];
  let scoreDiffSum = 0;

  if (typeof patches !== 'object' || patches === null || Array.isArray(patches)) {
    return {
      ok: false,
      errors: ['patches.json kök düğümü geçerli bir JSON nesnesi olmalıdır.'],
      applied: [],
      scoreDiffSum: 0,
    };
  }

  const byPage = new Map();

  for (const [key, val] of Object.entries(patches)) {
    // 1. Şema kontrolü: key ^\d+\.\d+$ formatında olmalı
    if (!/^\d+\.\d+$/.test(key)) {
      errors.push(`Geçersiz yama anahtarı: "${key}" (beklenen biçim: ^\\d+\\.\\d+$)`);
      continue;
    }

    const isSplit = Array.isArray(val);
    if (!isSplit && typeof val !== 'string') {
      errors.push(`Yama metni dize veya dize dizisi olmalıdır: "${key}"`);
      continue;
    }
    if (isSplit && val.length === 0) {
      errors.push(`Bölme yaması en az bir paragraf içermelidir: "${key}"`);
      continue;
    }

    const [pg, idxStr] = key.split('.');
    const idx = Number(idxStr);
    if (!byPage.has(pg)) byPage.set(pg, []);
    byPage.get(pg).push({ key, pg, idx, val, isSplit, parts: isSplit ? val : [val] });
  }

  for (const [pg, entries] of byPage.entries()) {
    entries.sort((a, b) => a.idx - b.idx);
    const pageArr = data && Array.isArray(data[pg]) ? data[pg].slice() : null;
    let minNextIdx = 0;

    for (const entry of entries) {
      const { key, idx, val, isSplit, parts } = entry;

      // 2. Paragraf varlık ve çakışma kontrolü
      if (!pageArr || pageArr[idx] === undefined) {
        errors.push(`Hedef paragraf mevcut değil: sayfa ${pg}, indeks ${idx} (anahtar: ${key})`);
        continue;
      }

      if (idx < minNextIdx) {
        errors.push(`Çakışan bölme yaması aralığı: "${key}" (önceki bölme indeksi ${minNextIdx} sınırına ulaşıyor)`);
        continue;
      }

      // 3. Sıfır tolerans format kontrolleri (her çıktı paragrafı için)
      const beforeErrCount = errors.length;
      parts.forEach((part, partIdx) => {
        const label = isSplit ? `${key}[${partIdx}]` : key;
        validatePatchParagraphText(label, part, errors);
      });
      if (errors.length > beforeErrCount) {
        minNextIdx = idx + parts.length;
        continue;
      }

      // 4. Uygulanmışlık ve regresyon kontrolü
      const orig = pageArr[idx];
      const alreadyApplied = isSplit
        ? pageArr.length >= idx + parts.length && parts.every((p, off) => pageArr[idx + off] === p)
        : orig === val;

      let beforeScore;
      let afterScore;
      let notes = [];

      if (alreadyApplied) {
        beforeScore = parts.reduce((sum, p, off) => sum + score(pg, idx + off, pageArr[idx + off]).score, 0);
        afterScore = beforeScore;
      } else if (isSplit) {
        const sBefore = score(pg, idx, orig);
        const sAfterParts = parts.map((p, off) => score(pg, idx + off, p));
        beforeScore = sBefore.score;
        afterScore = sAfterParts.reduce((sum, s) => sum + s.score, 0);
        notes = sAfterParts.flatMap((s) => s.notes);
      } else {
        const sBefore = score(pg, idx, orig);
        const sAfter = score(pg, idx, val);
        beforeScore = sBefore.score;
        afterScore = sAfter.score;
        notes = sAfter.notes;
      }

      const diff = afterScore - beforeScore;
      scoreDiffSum += diff;

      if (afterScore > beforeScore) {
        errors.push(
          `Regresyon hatası: "${key}" yaması kusur puanını artırıyor: ${beforeScore} -> ${afterScore} (+${diff}) [notlar: ${notes.join(', ')}]`
        );
      } else {
        if (!alreadyApplied) {
          if (isSplit) {
            pageArr.splice(idx, 1, ...parts);
          } else {
            pageArr[idx] = val;
          }
        }
        applied.push({
          key,
          pg,
          idx,
          orig,
          text: val,
          parts,
          isSplit,
          alreadyApplied,
          before: beforeScore,
          after: afterScore,
          diff,
        });
      }

      minNextIdx = idx + parts.length;
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    applied,
    count: Object.keys(patches).length,
    scoreDiffSum,
  };
}

function applyVolumePatches(volCfg, opts = {}) {
  const { dryRun = false, patchFile: customPatchFile, targetFile: customTargetFile } = opts;
  const targetFile = customTargetFile || volCfg.finalFile;
  const patchFile = customPatchFile || resolvePatchFile(volCfg);
  const patchFileName = path.basename(patchFile);

  if (!fs.existsSync(targetFile)) {
    throw new Error(`Hedef çeviri dosyası bulunamadı: ${volCfg.finalRel || targetFile}`);
  }

  if (!fs.existsSync(patchFile)) {
    if (volCfg.key === '4' && !opts.allowMissingVol4) {
      throw new Error(`Yama dosyası bulunamadı: ${patchFile}`);
    }
    return { skipped: true, ok: true, count: 0, applied: [], scoreDiffSum: 0, patchFileName };
  }

  const fin = JSON.parse(fs.readFileSync(targetFile, 'utf8'));
  const patches = JSON.parse(fs.readFileSync(patchFile, 'utf8'));
  const result = validatePatches(patches, fin, { dryRun });

  if (!result.ok || dryRun) {
    return { ...result, skipped: false, patchFileName };
  }

  const touchedPages = new Set();
  for (const item of result.applied) {
    if (!item.alreadyApplied) {
      touchedPages.add(String(item.pg));
      if (item.isSplit) {
        fin[item.pg].splice(item.idx, 1, ...item.parts);
      } else {
        fin[item.pg][item.idx] = item.text;
      }
    }
  }

  fs.writeFileSync(targetFile, JSON.stringify(fin, null, 2) + '\n');

  if (volCfg.bilingualFile && fs.existsSync(volCfg.bilingualFile) && touchedPages.size > 0) {
    const { syncVolumePersistence } = require('./translate_llm');
    syncVolumePersistence(volCfg, fin, touchedPages);
  }

  return { ...result, skipped: false, patchFileName, touchedPages: [...touchedPages] };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const checkMode = args.includes('--check');
  const dryRun = checkMode || args.includes('--dry-run') || args.includes('--dry');
  const hasExplicitVol = args.includes('--volume') || args.includes('--vol');
  const runAll = args.includes('--all') || (checkMode && !hasExplicitVol);
  const keys = runAll ? VOLUME_KEYS : [parseVolumeArg(args, '4')];

  for (const volKey of keys) {
    const volCfg = resolveVolume(volKey);
    if (!volCfg) {
      console.error(`Hata: Bilinmeyen cilt "${volKey}"`);
      process.exit(1);
    }

    let result;
    try {
      result = applyVolumePatches(volCfg, { dryRun, allowMissingVol4: runAll });
    } catch (err) {
      console.error(`Hata: ${err.message}`);
      process.exit(1);
    }

    if (result.skipped) {
      console.log(`✓ Cilt ${volCfg.key}: ${result.patchFileName} bulunmuyor (uygulanacak el yaması yok).`);
      continue;
    }

    if (!result.ok) {
      console.error(`\n✗ Yama doğrulama başarısız oldu (Cilt ${volCfg.key}, ${result.errors.length} hata):`);
      result.errors.forEach((err) => console.error('  - ' + err));
      process.exit(1);
    }

    if (checkMode) {
      const unapplied = result.applied.filter((item) => !item.alreadyApplied);
      if (unapplied.length > 0) {
        console.error(
          `\n✗ Yama eşitleme hatası (Cilt ${volCfg.key}): ${unapplied.length} yama ${volCfg.finalRel} dosyasına uygulanmamış (${unapplied.slice(0, 5).map((u) => u.key).join(', ')})`
        );
        process.exit(1);
      }
    }

    if (dryRun) {
      console.log(`✓ Önizleme başarılı (Cilt ${volCfg.key}): ${result.count} yama doğrulandı.`);
      console.log(`  Sıfır regresyon, tüm yama anahtarları geçerli. Toplam puan değişimi: ${result.scoreDiffSum}`);
    } else {
      console.log(`✓ Cilt ${volCfg.key}: ${result.applied.length} yama başarıyla uygulandı.`);
    }
  }
}

module.exports = {
  validatePatches,
  hasForbiddenPatchNote,
  resolvePatchFile,
  applyVolumePatches,
};
