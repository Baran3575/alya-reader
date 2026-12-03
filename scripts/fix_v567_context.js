#!/usr/bin/env node
// Cilt 5 (Bölüm 8+, s.171+), Cilt 6 ve Cilt 7 için kelime kelime çeviri kalıplarını
// bağlam temelli, doğal edebî Türkçeye dönüştüren idempotent iyileştirme betiği.

const fs = require('fs');
const path = require('path');
const { ROOT, VOLUMES } = require('./lib/volumes');

const SCOPE = [
  { vol: '5', minPage: 171 },
  { vol: '6', minPage: 1 },
  { vol: '7', minPage: 1 },
];

const CONTEXT_REWRITES = {
  '5': {
    '171.5': (t) => t.replace(
      'Takeshi sık sık hata yaptı ve bu da performansın defalarca durdurulup yeniden başlatılmasına neden oldu.',
      'Takeshi sık sık hata yapınca prova defalarca yarıda kesilip baştan alındı.'
    ),
    '171.10': (t) => t.replace('Bu bir tek onun pratik eksikliğine', 'Bu yalnızca onun pratik eksikliğine'),
    '172.6': (t) => t.replace('Masachika’nın gözleri genişledi.', 'Masachika’nın gözleri kocaman açıldı.'),
    '182.11': (t) => t.replace(
      'neden bu öğrenci konseyinde bu kadar güzel yüze sahip bu kadar çok kız var?!',
      'neden bu öğrenci konseyinde bu kadar çok güzel kız var?!'
    ),
    '199.2': (t) => t.replace('“Huh… Peki, biliyor musun, ne halt.', '“Hıh… Neyse, boş ver.'),
    '207.5': (t) => t.replace('“Ev sahibi de oldukça iyi çıktı.”', '“Sunucu da epey iyi çıktı.”'),
    '218.2': (t) => t.replace(
      'Bu sonuç Katılımcı Kujou’nun liderliğini daha da genişletmesine neden oldu!”',
      'Bu sonuçla Katılımcı Kujou aradaki farkı daha da açtı!”'
    ),
    '218.7': () => 'Ancak tam o anda sunucunun kurduğu bir cümle Alisa’nın moralini altüst etti.',
    '219.8': (t) => t.replace(
      'Bu gerçek Alisa’nın midesinin bulanmasına neden oldu.',
      'Bu gerçek Alisa’nın midesini bulandırdı.'
    ),
    '223.9': (t) => t
      .replace('her zaman önümde yürüyorsun Masachika bir parça üzüntüyle', 'her zaman önümde yürüyorsun. Masachika içini saran hafif bir hüzünle')
      .replace('o bir tek izleyebilen bir seyirciydi.', 'kendisi ise yalnızca izlemekle yetinen bir seyirciydi.'),
    '225.0': (t) => t.replace(
      'Masachika’nın omurgasından aşağı bir ürperti indi. Kulaklarına çınlayan tuhaf bilgiler, şaşkın kafasının son hızla hızlanmasına neden oldu.',
      'Masachika’nın sırtından aşağı soğuk bir ürperti indi. Kulaklarında çınlayan o tuhaf bilgiyle şaşkın zihni son sürat çalışmaya başladı.'
    ),
    '232.7': (t) => t.replace('ev sahibinin sesini duydu', 'sunucunun sesini duydu'),
    '234.11': (t) => t.replace('Bir tek ayakta duran öğrenciler değil,', 'Yalnızca ayakta duran öğrenciler değil,'),
    '235.0': (t) => t.replace('kural ev sahibi tarafından da', 'kural sunucu tarafından da'),
    '235.2': (t) => t
      .replace(/sunucuine/g, 'sunucuya')
      .replace(/sunucui\b/g, 'sunucu')
      .replace(/ev sahibine/gi, 'sunucuya')
      .replace(/ev sahibi/gi, 'sunucu'),
    '238.6': (t) => t.replace('Öte yandan ev sahibi yalnızca', 'Öte yandan sunucu yalnızca'),
    '241.11': (t) => t.replace('n’evet’', 'n ‘evet’'),
    '255.3': (t) => t.replace('k’kitap anlaşması’', 'k ‘kitap anlaşması’'),
  },
  '6': {
    '12.10': (t) => t.replace('i’kahve dükkanı unsurlarının’', 'i ‘kahve dükkânı unsurlarının’'),
    '42.10': (t) => t.replace(',’El yapımı, Lucky Curry.’', ', ‘El yapımı, Lucky Curry.’'),
    '45.14': (t) => t
      .replace('Ancak bununla da yetinmedi ve ekledi: “Bir sonraki öğrenci konseyini hedefliyoruz!” isimleri altında. Nonoa bir anlığına ciddileşti ama sonra neşeli bir gülümseme takındı.',
        'Ancak bununla da yetinmeyip isimlerinin altına “Bir sonraki öğrenci konseyini hedefliyoruz!” diye ekledi. Nonoa bir anlığına ciddileşti, ardından neşeyle gülümsedi.'),
    '46.3': (t) => t.replace('.’Bir, iki~, üç, Love Kyuu ~’', '. ‘Bir, iki~, üç, Love Kyuu~’'),
    '51.7': (t) => t
      .replace('Masachika omzunun üzerinden yo-yo balık tutan Alisa’ya yüzünde ciddi bir ifadeyle baktı',
        'Masachika omzunun üzerinden su yo-yosu yakalamaya çalışan Alisa’ya ciddi bir ifadeyle baktı')
      .replace('su balonu yakalamaya çalışan Alisa’ya', 'su yo-yosu yakalamaya çalışan Alisa’ya'),
    '60.14': (t) => t.replace('.’Beni okul festivalinde eğlendir’', '. ‘Beni okul festivalinde eğlendir’'),
    '67.11': (t) => t.replace('e’dur’', 'e ‘dur’'),
    '68.1': (t) => t.replace('Gerçek şu ki, Maria’nın', 'Aslında Maria’nın'),
    '72.6': (t) => t.replace('“Bunu gördükten sonra,’Bunun bedelini hislerinle ödeyebilirsin’', '“Bunu gördükten sonra ‘Bunun bedelini duygularınla ödeyebilirsin’'),
    '84.9': (t) => t.replace('gözbebekleri büyümüş halde’anlıyorum’', 'gözbebekleri büyümüş hâlde ‘anlıyorum’'),
    '87.7': (t) => t.replace(
      'Oyuncak bebek gibi ifadesiz bir yüze sahip, genişlemiş gözbebeklerine sahip, ağzında bir şeyler mırıldanan güzel bir kızın görüntüsü dehşet vericiydi. Neresinden bakarsanız bakın, sanki bir küfür söylüyormuş gibi duruyordu ve Masachika sessizce öne doğru döndü.',
      'Oyuncak bebek gibi ifadesiz yüzü ve irileşmiş gözbebekleriyle kendi kendine bir şeyler mırıldanan güzel bir kızın görüntüsü tüyler ürperticiydi. Neresinden bakarsanız bakın lanet okuyormuş gibi görünüyordu; Masachika sessizce önüne döndü.'
    ),
    '87.11': (t) => t.replace(
      'Tam arkasından gelen bir ses, Masachika’nın beceriksizce irkilip o yöne bakmasına neden oldu.',
      'Tam arkasından yükselen sesle Masachika irkilip beceriksizce arkasına döndü.'
    ),
    '103.8': (t) => t.replace(
      'Parlak renge boyanmış kısa saçları vardı ve oldukça sevimli bir görünüme sahipti.',
      'Açık renge boyanmış kısa saçlarıyla oldukça sevimli görünüyordu.'
    ),
    '108.4': (t) => t.replace('?’Gelin yoksa gerçeği Luminaz üyelerine açıklarım’', '? ‘Gelin, yoksa gerçeği Luminaz üyelerine açıklarım’'),
    '117.9': (t) => t.replace('Masachika’ya yüzünde ciddi bir ifadeyle baktı.', 'Masachika’ya ciddi bir ifadeyle baktı.'),
    '126.10': (t) => t.replace('Alisa’nın gözleri genişledi.', 'Alisa’nın gözleri kocaman açıldı.'),
    '130.6': (t) => t.replace('n’sen’', 'n ‘sen’'),
    '130.9': (t) => t.replace('tuhaf bir ifade takındı…', 'tuhaf bir ifadeye büründü…'),
    '168.10': (t) => t.replace('e’hiçbir şey olmadı’', 'e ‘hiçbir şey olmadı’'),
    '175.2': (t) => t.replace(
      'Kadın hizmetçiler rahatlamış bir ifadeye sahipken ve Gonda ile diğerleri onun görünüşü karşısında şaşırırken Sumire, Gonda ve diğerlerine vakarla baktı ve gururla şunları söyledi',
      'Hizmetçiler rahat bir nefes alırken Gonda ve yanındakiler onun ortaya çıkışıyla afalladı. Sumire onlara vakarla bakıp gururla konuştu:'
    ),
    '179.5': (t) => t.replace('Yuki kendi kendine söyledi', 'Yuki kendi kendine mırıldandı'),
    '183.3': (t) => t.replace('hafif, alaycı bir gülümseme bıraktı.', 'hafif, alaycı bir gülümsemeyle baktı.'),
    '188.7': (t) => t.replace('.’Zekalı prens özentisi’', '. ‘Akıllı prens özentisi’'),
    '190.5': (t) => t
      .replace('öylece’affetyeceğini’', 'öylece ‘affetmeyeceğini’')
      .replace('affedse', 'affetse'),
    '191.4': (t) => t.replace('biraz farklı bir gülümseme takındı.', 'az öncekinden farklı bir biçimde gülümsedi.'),
    '193.1': (t) => t.replace(
      'İkisi arasındaki gerilim hızla tırmanırken Yusho, Masachika’nın sessiz ama kaynayan öfkesine yanıt olarak tükürüğünü yuttu. Şok tabancasını tutan elinin terden ıslandığını hissetti ve bir adım geri çekilerek savunma pozisyonunu benimsedi.',
      'İkisi arasındaki gerilim hızla tırmanırken Yusho, Masachika’nın sessiz ama için için kaynayan öfkesi karşısında yutkundu. Şok tabancasını tutan avucunun terlediğini hissederek bir adım geri çekildi ve savunma duruşuna geçti.'
    ),
    '195.1': (t) => t.replace('alaycı bir gülümseme takındı.', 'alaycı bir biçimde gülümsedi.'),
    '196.11': (t) => t.replace('Yusho’nun gözleri genişledi', 'Yusho’nun gözleri fal taşı gibi açıldı'),
    '199.8': (t) => t.replace(',’Cesaret’', ', ‘Cesaret’'),
    '202.1': (t) => t.replace('ben de ev sahibi miyim?', 'ben de sunucu muyum?'),
    '204.8': (t) => t.replace('bu sürpriz etkinliğin ev sahibi olacağım.', 'bu sürpriz etkinliğin sunucusu olacağım.'),
    '217.6': (t) => t.replace('?’Devrimci Etüd’', '? ‘Devrimci Etüt’'),
    '217.7': (t) => t.replace('?’Devrimci Etüd’', '? ‘Devrimci Etüt’'),
    '219.9': (t) => t.replace(
      'Sahneden iner inmez Takeishi’nin vücudu titreyerek parlak bir gülümseme takındı ve heyecanını gizleyemediğini fark etti.',
      'Sahneden iner inmez Takeshi’nin bedeni heyecandan titredi; yüzünde ışıl ışıl bir gülümsemeyle coşkusunu gizleyemiyordu.'
    ),
  },
  '7': {
    '29.3': (t) => t.replace('i’ahh’', 'i ‘ahh’'),
    '37.9': (t) => t.replace('Masachika konuşurken ciddi bir ifade takındı.', 'Masachika konuşurken yüzüne ciddi bir ifade yerleştirdi.'),
    '44.12': (t) => t.replace('bir tek Takeshi’', 'yalnızca Takeshi’'),
    '63.3': (t) => t.replace('a’faydaları sunmak’', 'a ‘faydaları sunmak’'),
    '71.13': (t) => t.replace(',’İkincisine bağımlı oldum’', ', ‘İkincisine bağımlı oldum’'),
    '116.12': (t) => t.replace('Masachika’nın gözleri genişledi.', 'Masachika’nın gözleri kocaman açıldı.'),
    '119.5': (t) => t.replace(
      'Alisa’nın sesinin kulaklarına ulaştığını duyan Masachika’nın buruşmuş kalbi yerinden fırladı.',
      'Alisa’nın sesini duyunca Masachika’nın yüreği ağzına geldi.'
    ),
    '130.8': (t) => t.replace(',’Sumo’', ', ‘Sumo’'),
    '130.11': (t) => t.replace('a’yakın dövüş’', 'a ‘yakın dövüş’'),
    '132.7': (t) => t.replace(',’Sonun Fatihi Efsanesi’', ', ‘Sonun Fatihi Efsanesi’'),
    '139.15': (t) => t.replace(
      'Masachika neredeyse hiç kelime bilgisi olmadan içten çığlık atarken dişlerini olabildiğince sert bir biçimde gıcırdattı. Sonra bir biçimde şaşkın bir ifade takınmayı başarırken Alisa’ya sordu.',
      'Masachika aklındaki bütün kelimeler tükenmiş gibi içinden çığlık atarak dişlerini olanca gücüyle sıktı. Ardından bir şekilde yüzüne şaşkın bir ifade yerleştirip Alisa’ya sordu.'
    ),
    '151.12': (t) => t.replace('Elena şaşkın bir ifade takındı.', 'Elena şaşkınlıkla baktı.'),
    '152.6': (t) => t.replace('e’ne diyor?’', 'e ‘ne diyor?’'),
    '180.6': (t) => t.replace(',’Bedenimi bana geri ver!’', ', ‘Bedenimi bana geri ver!’'),
    '199.9': (t) => t.replace('e’dinozor’', 'e ‘dinozor’'),
    '210.7': (t) => t.replace(',’Elinden gelenin en iyisini yap’', ', ‘Elinden gelenin en iyisini yap’'),
    '239.11': (t) => t.replace('n’yardım edeceğim’', 'n ‘yardım edeceğim’'),
    '269.15': (t) => t.replace(',’Bunu takdir ediyorum’', ', ‘Bunu takdir ediyorum’'),
  },
};

function fixGeneric(text) {
  let s = text;
  s = s.replace(/\bBoşver\b/g, 'Boş ver');
  s = s.replace(/\bboşver\b/g, 'boş ver');
  s = s.replace(/ {2,}/g, ' ');
  return s;
}

function main() {
  let totalChanged = 0;

  for (const { vol, minPage } of SCOPE) {
    const file = VOLUMES[vol].finalFile;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const exact = CONTEXT_REWRITES[vol] || {};
    let changed = 0;

    for (const [pg, arr] of Object.entries(data)) {
      if (Number(pg) < minPage) continue;
      for (let i = 0; i < arr.length; i++) {
        const key = `${pg}.${i}`;
        let next = arr[i];
        if (exact[key]) next = exact[key](next);
        next = fixGeneric(next);
        if (next !== arr[i]) {
          arr[i] = next;
          changed++;
        }
      }
    }

    if (changed > 0) {
      fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
      console.log(`Cilt ${vol} (s.${minPage}+): ${changed} paragraf bağlam temelli iyileştirildi`);
      totalChanged += changed;
    }

    // data/quality/v{vol}.json senkronizasyonu
    const qFile = path.join(ROOT, 'data', 'quality', `v${vol}.json`);
    if (fs.existsSync(qFile)) {
      const qData = JSON.parse(fs.readFileSync(qFile, 'utf8'));
      const pagesObj = qData.pages || qData;
      let qChanged = 0;
      for (const [pg, val] of Object.entries(pagesObj)) {
        if (!/^\d+$/.test(pg) || Number(pg) < minPage) continue;
        const arr = Array.isArray(val) ? val : (val && Array.isArray(val.paragraphs) ? val.paragraphs : null);
        if (!arr || !data[pg]) continue;
        for (let i = 0; i < arr.length; i++) {
          const key = `${pg}.${i}`;
          let next = arr[i];
          if (exact[key]) next = exact[key](next);
          next = fixGeneric(next);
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

  console.log(`\nToplam: ${totalChanged} paragraf bağlam temelli iyileştirildi.`);
}

if (require.main === module) {
  main();
}
