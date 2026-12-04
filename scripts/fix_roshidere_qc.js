#!/usr/bin/env node
// Roshidere terminolojisi, karakter hitap/ses tutarlılığı, İngilizce argo/kekeleme kalıntıları,
// bölüm başlıkları ve paragraf düzeltmeleri (Cilt 5–12).
// İdempotenttir; tekrar çalıştırıldığında değişiklik yapmaz.

const fs = require('fs');
const path = require('path');
const { ROOT, VOLUMES } = require('./lib/volumes');

const TARGET_VOLS = ['5', '6', '7', '8', '9', '9.5', '10', '11', '12'];

function matchCase(rep, orig) {
  if (!orig || !rep) return rep;
  const f = orig.charAt(0);
  if (f === f.toLocaleUpperCase('tr') && f !== f.toLocaleLowerCase('tr')) {
    return rep.charAt(0).toLocaleUpperCase('tr') + rep.slice(1);
  }
  return rep;
}

// 1. Bölüm başlıkları düzeltmeleri (Cilt 5–12 kanonik etiket + MT/terminoloji onarımı)
const CHAPTER_FIXES = {
  '5': {
    '31': { title: 'Rüya Olması Gerçek Olduğu Anlamına Gelmez…' },
    '53': { title: 'Bir Yandan Ne Yapacaktı?' },
    '100': { title: 'Rusça Cilve ya da Kısaca Açığa Çıkan Aşk' },
  },
  '7': {
    '7': { label: 'Önsöz', title: 'Bu…' },
    '242': { title: 'Süvari Yarışı' },
    '259': { label: 'Sonsöz', title: 'Bu…' },
  },
  '8': {
    '8': { label: 'Önsöz', title: 'Sır' },
    '86': { title: 'İfşa' },
    '230': { title: 'Lütuf' },
    '262': { label: 'Sonsöz' },
    '265': { label: 'Yazarın Notu', title: 'Yazarın Notu' },
  },
  '9': {
    '9': { label: 'Önsöz', title: 'Yine de Yuki Hâlâ Bir Çocuktu' },
    '13': { title: 'Ve Her Şey Üst Bacak Oldu' },
    '33': { title: 'Ve Böylece Çocuk ile Annesi Göz Göze Geldi' },
    '53': { title: 'Ve Her Şey Hiçe Dönüştü' },
    '89': { title: 'Ve Sonra Rol Gerçeğe Dönüştü' },
    '118': { title: 'Ve Alisa Sağ Salim İlerledi' },
    '149': { title: 'Ve Suçlu Ortaya Çıktı' },
    '196': { title: 'Ve Böylece İkisi Karşı Karşıya Geldi' },
    '221': { label: 'Sonsöz' },
    '246': { label: 'Yazarın Notu', title: 'Yazarın Notu' },
  },
  '9.5': {
    '31': { title: 'Peki, Hadi Havuza Gidelim' },
    '79': { title: 'Yeterli Değilse Kendimi Daha Sarılabilir Hâle Getireceğim' },
    '87': { title: 'Animate Mağazası Çalışanı Sosyal Bir Otaku Olmanın Hayalini Kuruyor' },
    '96': { title: 'Alya’nın İlk Kelime Casusu Oyunu' },
    '101': { title: 'Bir Erkeğin Hayali' },
    '117': { title: 'Patron Yarışmayı Ezip Geçiyor' },
    '133': { title: 'Dostça (?) Üçlü Uyumluluk Falı' },
    '141': { title: 'Sensei~, Başkan ve Başkan Yardımcısı Her Fırsatta Romantik Komedideymiş Gibi Davranmaya Devam Ediyorlar~!' },
    '154': { title: 'Not: Masachika Değer Biçmede Pek İyi Değil' },
    '160': { title: 'Görünüşe Göre Yuki-chan ve Ayano-chan Çocuksu Masumiyetlerine Dönmüşler' },
    '173': { title: 'Kulüp Faaliyetleri Kabile Ayini Olmamalı' },
  },
  '10': {
    '12': { label: 'Önsöz', title: 'Küçük Kız Kardeş Modu, Etkinleştir' },
    '38': { title: 'Ayano Ortama Karışıyor' },
    '52': { title: 'Sadece Yatakta Sarılıp Aşktan Konuşuyoruz; Bir Sorun mu Var?' },
    '71': { title: 'Alisa’nın Aklını Defalarca Başından Almak' },
    '129': { title: 'Perde Arkasındaki Patronlar Sahneye Çıkıyor' },
    '150': { title: 'Kötülük Ders Veriyor' },
    '172': { title: 'Meryem Ana, Hizmetçi ve Slit-Paisen' },
    '234': { label: 'Sonsöz' },
  },
  '11': {
    '7': { label: 'Önsöz' },
    '27': { title: 'Tüm Planlayıcılar Toplanıyor' },
    '61': { title: 'Asıl Planlayıcıyı Bulmak' },
    '96': { title: 'Bundan da Ötesi, Karşı Cins Kılığına Girmek!' },
    '124': { title: 'Görünüşe Göre Efendi-Hizmetkâr Rol Değişimi Bir Yanlış Anlamaydı' },
    '150': { title: 'Görünüşe Göre Abi-Kardeş Rol Değişimi Bir Yanlış Anlamaydı' },
    '189': { title: 'Bundan da Ötesi, Bu Onii-chan!' },
    '281': { label: 'Sonsöz' },
    '303': { label: 'Yazarın Notu', title: 'Yazarın Notu' },
  },
  '12': {
    '26': { label: 'Önsöz' },
  },
};

// 2. Paragraf düzeyinde hassas, bağlam kontrollü düzeltmeler
const EXACT_PARAGRAPH_FIXES = {
  '5': {
    '38.5': (t) => t.replace(/E-kupaları/g, 'E beden göğüsleri'),
  },
  '6': {
    '35.6': (t) => t.replace('Usta♡ Bayan♡', 'Efendim♡ Hanımefendi♡'),
    '38.6': (t) => t.replace('“Usta,', '“Efendim,'),
    '39.9': (t) => t.replace('“Usta,', '“Efendim,'),
    '43.2': (t) => t.replace('“Usta,', '“Efendim,'),
    '44.11': (t) => t.replace('Usta♡', 'Efendim♡'),
    '44.14': (t) => t.replace('O halde Usta,', 'O hâlde Efendim,'),
    '96.6': (t) => t.replace('“Usta,', '“Efendim,'),
    '253.1': (t) => t.replace('Özellikle yarık.', 'Özellikle yırtmaç.'),
    '255.11': (t) => t.replace('yarık ne kadar büyük olursa', 'yırtmaç ne kadar derin olursa'),
  },
  '7': {
    '51.7': (t) => t.replace('kötüye kullanma hakkında ciddi anlamda', 'kötüye kullanmakta ciddi anlamda'),
    '121.12': (t) => t.replace('heyecanlı yolculuklar hakkında iyi değilseniz', 'adrenalinli oyuncaklarda pek iyi değilseniz'),
    '206.6': (t) => t.replace('“Yarık…', '“Yırtmaç…'),
    '207.6': (t) => t.replace('bu yarık çok derin', 'bu yırtmaç çok derin'),
    '216.9': (t) => t.replace('Ah! Neyse, buna yardım edilemez!', 'Ah! Neyse, yapacak bir şey yok!'),
    '219.13': (t) => t.replace('B-Senin halkın önünde böyle ne yapıyorsun…?', 'H-Halkın önünde böyle ne yapıyorsun…?'),
    '275.3': (t) => t.replace('beni burada ısırmaya başladı', 'şimdi başıma dert oldu'),
  },
  '8': {
    // Register & Ayano -sama/siz düzeltmeleri (KNOWN_REGISTER_EXCEPTIONS'tan kaldırılacak)
    '10.9': (t) => t.replace('“Usta,', '“Efendim,'),
    '38.0': (t) => t.replace('cüzdanını aramayın!', 'cüzdanını arama!'),
    '81.3': (t) => t.replace('“Seni çağırdığım için özür dilerim, Masachika-sama.”', '“Sizi çağırdığım için özür dilerim, Masachika-sama.”'),
    '88.1': (t) => t.replace('Senin sayende Masachika-sama’dan', 'Sizin sayenizde Masachika-sama’dan'),
    '101.1': (t) => t.replace('nasıl tepki vereceği hakkında kararsız kalmasına', 'nasıl tepki vereceğini bilememesine'),
    '140.9': (t) => t.replace('nereye bakacağı hakkında kararsız bıraktı', 'nereye bakacağını bilemez hâle getirdi'),
    '222.9': (t) => t.replace('Detayları seninle bile paylaşamam Masachika-sama.', 'Detayları sizinle bile paylaşamam, Masachika-sama.'),
    '251.4': (t) => t.replace('uzak durduğunu anlıyorum. Ama… lütfen Yuki-sama’yı ziyaret edebilir misin?', 'uzak durduğunuzu anlıyorum. Ama… lütfen Yuki-sama’yı ziyaret edebilir misiniz?'),
    '268.0': (t) => t
      .replace(/^Düşünce\.\s*/, 'Gerçi. ')
      .replace('“Ha?’Nikk(e)ru’ mu yoksa ‘Nikker(u)?”', '“Ha? ‘Nikk(e)ru’ mu yoksa ‘Nikker(u)’ mu?”'),
  },
  '9': {
    // Register & Ayano -sama/siz düzeltmeleri
    '11.8': (t) => t.replace('“İyi misin Yuki-sama? Sana getirmem gereken bir şey var mı!?”', '“İyi misiniz Yuki-sama? Size getirmem gereken bir şey var mı!?”'),
    '21.4': (t) => t.replace('Yardım edilemez.', 'Yapacak bir şey yok.'),
    '59.2': (t) => t.replace('Ama Gensei-sama, sen hâlâ gençsin. Yumi-san’ın hâlâ bir anneye ihtiyacı var, değil mi? İkinci bir evliliği düşünmeye ne dersin?', 'Ama Gensei-sama, siz hâlâ gençsiniz. Yumi-san’ın hâlâ bir anneye ihtiyacı var, değil mi? İkinci bir evliliği düşünmeye ne dersiniz?'),
    '89.8': (t) => t.replace('bir dilim ekmek daha ister misin?', 'bir dilim ekmek daha ister misiniz?'),
    '117.0': (t) => t.replace('“Yuki-sama? Uyanık mısın?”', '“Yuki-sama? Uyanık mısınız?”'),
    '171.0': (t) => t.replace('devasa bir yarık vardı', 'devasa bir yırtmaç vardı'),
    '172.7': (t) => t.replace('“Yarık-paisen”', '“Slit-Paisen”'),
    '189.6': (t) => t.replace('“…Masachika-sama bunu sana söyledi mi?”', '“…Masachika-sama bunu size söyledi mi?”'),
    '216.13': (t) => t.replace('“Yuki-sama iyi misin? Alisa-san seni ziyarete geldi.”', '“Yuki-sama, iyi misiniz? Alisa-san sizi ziyarete geldi.”'),
  },
  '9.5': {
    '67.0': (t) => t.replace(
      'şöyle bir şey söylersek,’Hey, hadi sizinle de fotoğraf çekelim~, yasal olarak Sayaka’nın mayosuyla birkaç fotoğrafını çekebilirsiniz, anlıyor musunuz?’',
      'şöyle bir şey söylersek: ‘Hey, hadi sizinle de fotoğraf çekelim~’, böylece Sayaka’nın mayolu birkaç fotoğrafını meşru yoldan çekebilirsin, anlıyor musun?'
    ),
    '88.1': (t) => t.replace('Yardım edilemez sanırım.', 'Yapacak bir şey yok sanırım.'),
    '95.0': (t) => t.replace('Kendini değiştir. Kendini bilmez', 'Kendinizi değiştirin. Kendini bilmez'),
    '114.6': (t) => t.replace('“Sen aradın—Yuki-sama!? Neler oluyor!?”', '“Siz aradınız—Yuki-sama!? Neler oluyor!?”'),
  },
  '10': {
    '32.7': (t) => t.replace(/F-bardaklarınla/g, 'F beden göğüslerinle'),
    '50.7': (t) => t.replace('kaçtığını anlıyorum. Ama… lütfen Yuki-sama’yı ziyaret edebilir misin?', 'kaçtığınızı anlıyorum. Ama… lütfen Yuki-sama’yı ziyaret edebilir misiniz?'),
    '175.5': (t) => t.replace('“…Yarık?”', '“…Yırtmaç?”'),
    '177.6': (t) => t.replace('şefkat istedikleri hakkında dürüst olmayı başaramayan', 'şefkat istediklerini dürüstçe dile getiremeyen'),
    '182.5': (t) => t
      .replace('“Yapmamalısın, Maria-senpai!', '“Yapmamalısınız, Maria-senpai!')
      .replace('seni değil!”', 'sizi değil!”'),
    '183.2': (t) => t.replace('Yarık mı?', 'Yırtmaç mı?'),
    '183.3': (t) => t.replace('“Yarık!”', '“Yırtmaç!”'),
    '207.1': (t) => t
      .replace('Aslında’teslim edin’', 'Aslında ‘teslim edin’')
      .replace('Kulüp odamız', 'kulüp odamız')
      .replace('saklama hakkında ciddi sıkıntı yaşıyoruz', 'saklamakta ciddi sıkıntı yaşıyoruz'),
    '209.6': (t) => t.replace('onların kalplerine göre giyinmekti', 'onların kalplerine seslenmekti'),
    '217.3': (t) => t.replace('hissedebiliyordu. onları elinde tutuyormuş gibiydi.', 'hissedebiliyordu; onları elinde tutuyormuş gibiydi.'),
  },
  '11': {
    '31.2': (t) => t
      .replace('“Bakın, bir sürü tanıdığım var, değil mi? Kiiinda onlardan bazı dedikodular duymuş, sanki Alisa’yı hedef alacak sahte şeyler varmış gibi~. Aslında aslında Kuzecchi’yi ve onu bu konuda uyarmayı planlıyordum, biliyor musunuz~?…Ama görüyorsunuz, zaten Ayanono’nun yanında olacağımı söylemiştim, değil mi~? Welp… onun tüm bu bilgiyi sana ve Alisa’ya iletmesini asla beklemiyordum.”',
        '“Bak, bir sürü tanıdığım var, değil mi? Onlardan Alisa’yı hedef alacak sahte bir şeyler döndüğüne dair birtakım dedikodular duymuştum~. Aslında Kuzecchi’yi ve onu uyarmayı planlıyordum, biliyor musun~? …Ama görüyorsun işte, zaten Ayanono’nun yanında olacağımı söylemiştim, değil mi~? Neyse… onun tüm bu bilgiyi sana ve Alisa’ya iletmesini hiç beklemiyordum.”'),
    '34.3': (t) => t
      .replace('senin etrafında dikkatli olmam hakkında zaten uyarılar almıştım, Nonoa-san, ”', 'etrafınızda dikkatli olmam için zaten uyarılar almıştım, Nonoa-san,”'),
    '44.8': (t) => t
      .replace('“B-ben-ben olursam sorun değil. Ama Alisa ve… Masachika-sama… onlar-onlar, sana göre, Nonoa-san, s-arkadaşlar, değil mi!?”',
        '“B-ben olursam sorun değil. Ama Alisa ve… Masachika-sama… onlar, sizin için de, Nonoa-san, a-arkadaşlar, değil mi!?”'),
    '69.0': (t) => t.replace('makyaj hakkında yetenekli olduğu', 'makyajda yetenekli olduğu'),
    '70.10': (t) => t.replace('Makyaj hakkında iyi olduğunu', 'Makyajda iyi olduğunu'),
    '103.7': (t) => t
      .replace('makyaj hakkında yetenekli insanlardan', 'makyajda yetenekli insanlardan')
      .replace('o zaman o olan çok umut verici başka bir kulüp daha var', 'o zaman çok umut verici başka bir kulüp daha var'),
    '121.1': (t) => t.replace('H-bardaklar!', 'H bedenler!'),
    '128.7': (t) => t.replace('yorulduğun için Ayano… hayır leydim Ayano-sama, sana masaj yapacağız.', 'yorulduğunuz için Ayano… hayır, Leydim Ayano-sama, size masaj yapacağız.'),
    '129.24': (t) => t.replace('nasıl tepki vermesi gerektiği hakkında kararsız kalmasına', 'nasıl tepki vermesi gerektiğini bilememesine'),
  },
  '12': {
    '68.2': (t) => t.replace('şüphelerini belli etme hakkında dikkatli olmazsa', 'şüphelerini belli etmemeye dikkat etmezse'),
  },
};

// 3. Genel terminoloji, imla, İngilizce argo kalıntısı ve kekeleme temizliği (Cilt 5–12)
function fixText(text) {
  let s = text;

  // Görünmez sıfır genişlikli karakterleri temizle
  s = s.replace(/[\u200b-\u200d\ufeff\u00ad]/g, '');

  // Roshidere öğrenci konseyi & okul terminolojisi
  s = s.replace(/(?<!\p{L})Öğrenci\s+[Mm]eclisi(?=[’'\s.,!?;:…“”]|$)/gu, 'Öğrenci Konseyi');
  s = s.replace(/(?<!\p{L})öğrenci\s+meclisi(?=[’'\s.,!?;:…“”]|$)/gu, 'öğrenci konseyi');
  s = s.replace(/(?<!\p{L})Disiplin\s+[Kk]omitesi(?=[’'\s.,!?;:…“”]|$)/gu, 'Disiplin Kurulu');
  s = s.replace(/(?<!\p{L})disiplin\s+komitesi(?=[’'\s.,!?;:…“”]|$)/gu, 'disiplin kurulu');
  s = s.replace(/\bBaşkan\s+Vekili\b/g, 'Başkan Yardımcısı');
  s = s.replace(/\bVice-Başkan-san\b/g, 'Başkan Yardımcısı');
  s = s.replace(/\bVice-Başkan\b/g, 'Başkan Yardımcısı');
  s = s.replace(/\bBaşkan\s+Yardımcısı\s+Başkan-san’a\b/g, 'Başkan Yardımcısı’na');
  s = s.replace(/\bBaşkan\s+Yardımcısı\s+Başkan-san’ı(?![\p{L}])/gu, 'Başkan Yardımcısı’nı');
  s = s.replace(/\bYardımcısı\s+Başkan-san’ı(?![\p{L}])/gu, 'Başkan Yardımcısı’nı');
  s = s.replace(/\bBaşkan\s+Yardımcısı-san’a\b/g, 'Başkan Yardımcısı’na');
  s = s.replace(/\bBaşkan\s+Yardımcısı-san’ı(?![\p{L}])/gu, 'Başkan Yardımcısı’nı');
  s = s.replace(/\bBaşkan\s+Yardımcısı’a(?![\p{L}])/gu, 'Başkan Yardımcısı’na');
  s = s.replace(/\bBaşkan\s+Yardımcısı’ı(?![\p{L}])/gu, 'Başkan Yardımcısı’nı');
  s = s.replace(/\bBaşkan\s+Yardımcısı\s+Başkan-san\b/g, 'Başkan Yardımcısı');
  s = s.replace(/\bYardımcısı\s+Başkan-san\b/g, 'Başkan Yardımcısı');
  s = s.replace(/\bBaşkan\s+Yardımcısı-san\b/g, 'Başkan Yardımcısı');
  s = s.replace(/\bBaşkan-san\b/g, 'Başkan');

  // Kanonik karakter adı romanizasyonu (Kyoutarou)
  s = s.replace(/\bKyotaro\b/g, 'Kyoutarou');

  // İngilizce argo kalıntıları (amirite, N-whoa, Welp)
  s = s.replace(/,\s*amirite(?=[,~?!.…\s”]|$)/gi, ', değil mi');
  s = s.replace(/\bamirite(?=[,~?!.…\s”]|$)/gi, 'değil mi');
  s = s.replace(/\bN-whoa\b/g, 'V-vay');
  s = s.replace(/\bn-whoa\b/g, 'v-vay');
  s = s.replace(/\bWelp(?=[,.\s…!?]|$)/g, 'Eh');

  // İngilizce baş harfi kalmış uyumsuz kekelemeleri Türkçe ilk harfle eşle
  const STUTTER_MAP = [
    [/\bH-Nasıl\b/g, 'N-Nasıl'],
    [/\bH-nasıl\b/g, 'N-nasıl'],
    [/\bH-Doğru\b/g, 'D-Doğru'],
    [/\bH-doğru\b/g, 'D-doğru'],
    [/\bH-Şey\b/g, 'Ş-Şey'],
    [/\bH-olmaz\b/g, 'O-olmaz'],
    [/\bH-yine\b/g, 'Y-yine'],
    [/\bH-şimdi\b/g, 'Ş-şimdi'],
    [/\bH-kulüp\b/g, 'K-kulüp'],
    [/\bH-öh\b/g, 'Ö-öh'],
    [/\bB-çok\b/g, 'Ç-çok'],
    [/\bB-ama\b/g, 'A-ama'],
    [/\bB-Ama\b/g, 'A-Ama'],
    [/\bB-dur\b/g, 'D-dur'],
    [/\bB-peki\b/g, 'P-peki'],
    [/\bB-öyle\b/g, 'Ö-öyle'],
    [/\bB-teşekkür\b/g, 'T-teşekkür'],
    [/\bA-İnanılmaz\b/g, 'İ-İnanılmaz'],
    [/\bA-birkaç\b/g, 'B-birkaç'],
    [/\bA-bu\b/g, 'B-bu'],
    [/\bA-düşündüğüm\b/g, 'D-düşündüğüm'],
    [/\bA-ve\b/g, 'V-ve'],
    [/\bA-sen\b/g, 'S-sen'],
    [/\bA-senden\b/g, 'S-senden'],
    [/\bA-pekala\b/gi, 'P-pekâlâ'],
    [/\bP-Belki\b/g, 'B-Belki'],
    [/\bP-lütfen\b/g, 'L-lütfen'],
    [/\bE-Şey\b/g, 'Ş-Şey'],
    [/\bE-şey\b/g, 'Ş-şey'],
    [/\bE-Sen\b/g, 'S-Sen'],
    [/\bE-sen\b/g, 'S-sen'],
    [/\bE-Yani\b/g, 'Y-Yani'],
    [/\bE-yani\b/g, 'Y-yani'],
    [/\bE-başka\b/g, 'B-başka'],
    [/\bE-haklısın\b/g, 'H-haklısın'],
    [/\bE-beklediğimden\b/g, 'B-beklediğimden'],
    [/\bE-peki\b/g, 'P-peki'],
    [/\bE-bilirsin\b/g, 'B-bilirsin'],
    [/\bE-bak\b/g, 'B-bak'],
    [/\bE-sizler\b/g, 'S-sizler'],
    [/\bE-kesinlikle\b/g, 'K-kesinlikle'],
    [/\bE-Yuki\b/g, 'Y-Yuki'],
    [/\bE-artık\b/g, 'A-artık'],
    [/\bG-Tanrım\b/g, 'T-Tanrım'],
    [/\bG-anladım\b/g, 'A-anladım'],
    [/\bG-hayır\b/g, 'H-hayır'],
    [/\bO-Ah\b/g, 'A-Ah'],
    [/\bO-ayyy\b/g, 'A-ayyy'],
    [/\bO-bu\b/g, 'B-bu'],
    [/\bS-Yani\b/g, 'Y-Yani'],
    [/\bS-yani\b/g, 'Y-yani'],
    [/\bS-baştan\b/g, 'B-baştan'],
    [/\bS-çok\b/g, 'Ç-çok'],
    [/\bS-kapa\b/g, 'K-kapa'],
    [/\bU-Hım\b/g, 'H-Hım'],
    [/\bU-hım\b/g, 'H-hım'],
    [/\bN-kim\b/g, 'K-kim'],
    [/\bN-bu\b/g, 'B-bu'],
    [/\bN-öyle\b/g, 'Ö-öyle'],
    [/\bN-hayır\b/g, 'H-hayır'],
    [/\bN-sen\b/g, 'S-sen'],
    [/\bN-bekle\b/g, 'B-bekle'],
    [/\bT-Kişinin\b/g, 'K-Kişinin'],
    [/\bT-konuşma\b/g, 'K-konuşma'],
    [/\bT-sola\b/g, 'S-sola'],
    [/\bC-sakin\b/g, 'S-sakin'],
    [/\bC-beni\b/g, 'B-beni'],
    [/\bC-bu\b/g, 'B-bu'],
    [/\bD-Tehlikeli\b/g, 'T-Tehlikeli'],
    [/\bL-bak\b/g, 'B-bak'],
    [/\bW-böyle\b/g, 'B-böyle'],
    [/\bW-hepiniz\b/g, 'H-hepiniz'],
    [/\bÖ-gerçekten\b/g, 'G-gerçekten'],
    [/\bM-göğsüm\b/g, 'G-göğsüm'],
    [/\bM-belki\b/g, 'B-belki'],
    [/\bF-dolandırıcılık\b/g, 'D-dolandırıcılık'],
    [/\bR-binmek\b/g, 'B-binmek'],
  ];
  for (const [re, rep] of STUTTER_MAP) {
    s = s.replace(re, rep);
  }

  // Türkçe yazım / şapka (^) düzeltmeleri
  s = s.replace(/\bsahtekar(\p{L}*)/gui, (m, suf) => matchCase('sahtekâr' + suf, m));
  s = s.replace(/\bmalikane(\p{L}*)/gui, (m, suf) => matchCase('malikâne' + suf, m));
  s = s.replace(/\bpekala\b/gi, (m) => matchCase('pekâlâ', m));
  s = s.replace(/\bhikaye(\p{L}*)/gui, (m, suf) => matchCase('hikâye' + suf, m));
  s = s.replace(/\bhalâ\b/gi, (m) => matchCase('hâlâ', m));

  // Düzeltme sonrası olası çift boşluk temizliği
  s = s.replace(/ {2,}/g, ' ');

  return s;
}

function main() {
  let totalChaptersChanged = 0;
  let totalParasChanged = 0;

  // 1. chapters.json güncellemeleri (chapters[] ve titles{} tam eşitleme)
  for (const vol of TARGET_VOLS) {
    const fixes = CHAPTER_FIXES[vol] || {};
    const file = VOLUMES[vol].titlesFile;
    const chapters = JSON.parse(fs.readFileSync(file, 'utf8'));
    const list = Array.isArray(chapters) ? chapters : chapters.chapters;
    let changed = 0;
    for (const ch of list) {
      const pageKey = String(ch.startPage);
      const f = fixes[pageKey];
      if (f) {
        for (const [k, v] of Object.entries(f)) {
          if (ch[k] !== v) {
            ch[k] = v;
            changed++;
          }
        }
      }
      if (!Array.isArray(chapters)) {
        chapters.titles = chapters.titles || {};
        if (chapters.titles[pageKey] !== ch.title) {
          chapters.titles[pageKey] = ch.title;
          changed++;
        }
      }
    }
    if (!Array.isArray(chapters) && chapters.titles) {
      const syncedTitles = {};
      for (const ch of list) {
        syncedTitles[String(ch.startPage)] = ch.title;
      }
      if (JSON.stringify(chapters.titles) !== JSON.stringify(syncedTitles)) {
        chapters.titles = syncedTitles;
        changed++;
      }
    }
    if (changed > 0) {
      fs.writeFileSync(file, JSON.stringify(chapters, null, 2) + '\n');
      console.log(`Cilt ${vol} chapters.json: ${changed} alan güncellendi`);
      totalChaptersChanged += changed;
    }
  }

  // 2. paragraphs_final.json güncellemeleri
  for (const vol of TARGET_VOLS) {
    const file = VOLUMES[vol].finalFile;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const exact = EXACT_PARAGRAPH_FIXES[vol] || {};
    let changed = 0;

    for (const [pg, arr] of Object.entries(data)) {
      for (let i = 0; i < arr.length; i++) {
        const key = `${pg}.${i}`;
        let next = arr[i];
        if (exact[key]) next = exact[key](next);
        next = fixText(next);
        if (next !== arr[i]) {
          arr[i] = next;
          changed++;
        }
      }
    }

    if (changed > 0) {
      fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
      console.log(`Cilt ${vol} paragraphs_final.json: ${changed} paragraf iyileştirildi`);
      totalParasChanged += changed;
    }
  }

  console.log(`\nToplam: ${totalChaptersChanged} bölüm başlığı alanı, ${totalParasChanged} paragraf iyileştirildi.`);
}

if (require.main === module) {
  main();
}

module.exports = { fixText };
