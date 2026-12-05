// Metin cerrahisi: verilen sayfada bir paragrafı (veya paragraf parçasını) değiştirir.
// Girdi: data/textfix.json  -> [{ "page": 190, "find": "...", "replace": "..." }]
// Doğrudan kanonik data*/paragraphs_final.json dosyasına yazar.
// node scripts/text_patch.js [--dry] [--vol 4]
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const VOLS = {
  '4': 'data/paragraphs_final.json',
  '4.5': 'data45/paragraphs_final.json',
  '5': 'data5/paragraphs_final.json',
  '6': 'data6/paragraphs_final.json',
  '7': 'data7/paragraphs_final.json',
  '8': 'data8/paragraphs_final.json',
  '9': 'data9/paragraphs_final.json',
  '9.5': 'data95/paragraphs_final.json',
  '10': 'data10/paragraphs_final.json',
  '11': 'data11/paragraphs_final.json',
  '12': 'data12/paragraphs_final.json',
};

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const only = args.includes('--vol') ? args[args.indexOf('--vol') + 1] : '4';

const fixes = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/textfix.json'), 'utf8'));
const pf = VOLS[only];
if (!pf) {
  console.error(`✗ Bilinmeyen cilt: ${only}`);
  process.exit(1);
}
const final = JSON.parse(fs.readFileSync(path.join(ROOT, pf), 'utf8'));

let ok = 0;
let fail = 0;
for (const fix of fixes) {
  const page = String(fix.page);
  const arr = final[page];
  if (!Array.isArray(arr)) {
    console.log(`✗ s.${page}: sayfa yok`);
    fail++;
    continue;
  }
  if (Array.isArray(fix.insert)) {
    const at = typeof fix.index === 'number' ? fix.index : arr.length;
    arr.splice(at, 0, ...fix.insert);
    ok++;
    console.log(`✓ s.${page}[${at}] ${fix.insert.length} paragraf eklendi`);
    continue;
  }
  let hit = -1;
  if (typeof fix.index === 'number') {
    if (fix.index < arr.length && (!fix.find || String(arr[fix.index]).includes(fix.find))) hit = fix.index;
  } else for (let i = 0; i < arr.length; i++) {
    if (String(arr[i]).includes(fix.find) || String(arr[i]) === fix.find) {
      hit = i;
      break;
    }
  }
  if (hit < 0) {
    console.log(`✗ s.${page}: eşleşme yok -> ${fix.find.slice(0, 60)}`);
    fail++;
    continue;
  }
  const before = String(arr[hit]);
  if (fix.replace === null) {
    arr.splice(hit, 1);
    ok++;
    console.log(`✓ s.${page}[${hit}] paragraf silindi (final)`);
    continue;
  }
  if (Array.isArray(fix.replace)) {
    arr.splice(hit, 1, ...fix.replace);
    ok++;
    console.log(`✓ s.${page}[${hit}] ${fix.replace.length} paragrafa bölündü`);
    continue;
  }
  arr[hit] = before === fix.find ? fix.replace : before.replace(fix.find, fix.replace);
  ok++;
  console.log(`✓ s.${page}[${hit}] (final)`);
}

if (!dry && ok > 0) {
  fs.writeFileSync(path.join(ROOT, pf), JSON.stringify(final, null, 2) + '\n');
}
console.log(`uygulandı: ${ok}, başarısız: ${fail}${dry ? ' (deneme)' : ''}`);
