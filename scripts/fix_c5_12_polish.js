#!/usr/bin/env node
// Cilt 5–12 için deterministik, Unicode sınırlı ((?<!\p{L})...(?!\p{L})) yazım,
// çevirmen notu temizliği, yapışık tek tırnak ve çift tırnak boşluğu onarım betiği.
// İdempotenttir; bağlamdan bağımsız kelime/eş anlamlı değişimi yapmaz.

const fs = require('fs');
const path = require('path');
const { ROOT, VOLUMES } = require('./lib/volumes');
const { notes } = require('./naturalize');

const TARGET_VOLS = ['5', '6', '7', '8', '9', '9.5', '10', '11', '12'];

function matchCase(rep, orig) {
  if (!orig || !rep) return rep;
  const f = orig.charAt(0);
  if (f === f.toLocaleUpperCase('tr') && f !== f.toLocaleLowerCase('tr')) {
    return rep.charAt(0).toLocaleUpperCase('tr') + rep.slice(1);
  }
  return rep;
}

// Yapışık açılış tek tırnakları (word’quote’ / punct’quote’) — yalnızca gerçek tırnaklar, asla Türkçe kesme eki değil
const TR_SUFFIX_START =
  /^(?:nın|nin|nun|nün|ın|in|un|ün|ya|ye|yı|yi|yu|yü|da|de|ta|te|dan|den|tan|ten|la|le|yla|yle|a|e|ı|i|u|ü|m|n|s|k|ne|na|nı|ni|nu|nü|ım|im|um|üm|ımız|imiz|umuz|ümüz|lar|ler|ları|leri|lık|lik|luk|lük|cı|ci|cu|cü|çı|çi|çu|çü|lı|li|lu|lü|sız|siz|suz|süz|ca|ce|ça|çe|ydı|ydi|ydu|ydü|ymış|ymiş|ymuş|ymüş|ysa|yse|ken|dır|dir|dur|dür|tır|tir|tur|tür)(?!\p{L})/iu;

function fixGluedSingleQuotes(text) {
  let s = text;
  // Noktalama sonrası yapışık açılış tek tırnağı: ,’Ben’ -> , ‘Ben’
  s = s.replace(/([,.;:!?])’([A-ZÇĞİÖŞÜa-zçğıöşü])/gu, '$1 ‘$2');
  // Noktalama sonrası boşluksuz ‘ -> , ‘
  s = s.replace(/([,;:])‘([A-ZÇĞİÖŞÜa-zçğıöşü])/gu, '$1 ‘$2');

  // Harfe yapışık açılış tek tırnağı (k’hediye’ -> k ‘hediye’, p’tıs’ -> p ‘tıs’)
  // Yalnızca içeride başka tırnak (‘ ’ “ ”) yoksa ve Türkçe ek değilse uygula
  s = s.replace(/([\p{L}])’([A-ZÇĞİÖŞÜa-zçğıöşü][^’‘“”\n]{0,65})’(?![\p{L}])/gu, (full, pre, inner) => {
    if (/^(?:l|ve|aber|fu+|ahh?~?n?)$/iu.test(inner)) return full;
    if (TR_SUFFIX_START.test(inner)) return full;
    return `${pre} ‘${inner}’`;
  });

  return s;
}

// Çift tırnak içi kaçak boşlukları temizle (derinlik takibiyle, asla ” “ birleşmez)
function cleanQuoteSpaces(text) {
  let out = '';
  let depth = 0;
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '“') {
      depth++;
      out += ch;
      // Açılış tırnağından hemen sonraki boşluğu atla
      while (i + 1 < chars.length && chars[i + 1] === ' ') {
        i++;
      }
    } else if (ch === '”') {
      // Kapanış tırnağından hemen önceki boşluğu sil
      if (depth > 0) {
        out = out.replace(/ +$/u, '');
        depth--;
      }
      out += ch;
    } else {
      out += ch;
    }
  }
  return out;
}

function fixGeneric(text) {
  let s = notes(String(text || ''));

  // Raikoukai -> Raikokai (C5-C10 ile kanonik uyum, Unicode kelime sınırı)
  s = s.replace(/(?<!\p{L})Raikoukai(?!\p{L})/gu, 'Raikokai');

  // Türkçe imla düzeltmeleri (Unicode kelime sınırları + büyük/küçük harf uyumu)
  s = s.replace(/(?<!\p{L})imkansız(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('imkânsız' + suf, m));
  s = s.replace(/(?<!\p{L})rüzgar(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('rüzgâr' + suf, m));
  s = s.replace(/(?<!\p{L})işbirliği(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('iş birliği' + suf, m));
  s = s.replace(/(?<!\p{L})hizmetkar(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('hizmetkâr' + suf, m));
  s = s.replace(/(?<!\p{L})dükkan(\p{L}*)(?!\p{L})/gui, (m, suf) => matchCase('dükkân' + suf, m));

  // Yapışık tek tırnaklar ve çift tırnak içi boşluklar
  s = fixGluedSingleQuotes(s);
  s = cleanQuoteSpaces(s);
  s = s.replace(/ {2,}/gu, ' ');
  return s;
}

function main() {
  let totalChanged = 0;

  for (const vol of TARGET_VOLS) {
    const file = VOLUMES[vol].finalFile;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    let changed = 0;

    for (const [, arr] of Object.entries(data)) {
      for (let i = 0; i < arr.length; i++) {
        const next = fixGeneric(arr[i]);
        if (next !== arr[i]) {
          arr[i] = next;
          changed++;
        }
      }
    }

    if (changed > 0) {
      fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
      console.log(`Cilt ${vol}: ${changed} paragraf iyileştirildi`);
      totalChanged += changed;
    }

    // data/quality/v{vol}.json senkronizasyonu
    const qFile = path.join(ROOT, 'data', 'quality', `v${vol}.json`);
    if (fs.existsSync(qFile)) {
      const qData = JSON.parse(fs.readFileSync(qFile, 'utf8'));
      const pagesObj = qData.pages || qData;
      let qChanged = 0;
      for (const [pg, val] of Object.entries(pagesObj)) {
        if (!/^\d+$/.test(pg)) continue;
        const arr = Array.isArray(val) ? val : val && Array.isArray(val.paragraphs) ? val.paragraphs : null;
        if (!arr || !data[pg]) continue;
        for (let i = 0; i < arr.length; i++) {
          const next = fixGeneric(arr[i]);
          if (next !== arr[i]) {
            arr[i] = next;
            qChanged++;
          }
        }
      }
      if (qChanged > 0) {
        fs.writeFileSync(qFile, JSON.stringify(qData, null, 2) + '\n');
        console.log(`  -> data/quality/v${vol}.json senkronize edildi (${qChanged} paragraf)`);
      }
    }
  }

  console.log(`\nToplam: ${totalChanged} paragraf iyileştirildi.`);
}

if (require.main === module) {
  main();
}

module.exports = { fixGeneric, fixGluedSingleQuotes, cleanQuoteSpaces };
