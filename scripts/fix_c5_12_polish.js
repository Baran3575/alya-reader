#!/usr/bin/env node
// Cilt 5–12 için kapsamlı, %99 kaynak metne sadık (EN source.json) kalite,
// tipografi, tırnak boşluğu, kırık cümle bölünmesi, imla ve akıcılık iyileştirme betiği.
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

// 1. Kesin nokta/ünlem/soru işareti sonrası kırık cümle, literal MT ve 3+ puanlı paragraf düzeltmeleri
const EXACT_FIXES = {
  '5': {
    '9.5': (t) => t.replace(
      'Buna karşılık, kız sözlerini kekeleyerek daha da panikledi, ancak dördü muhtemelen onun neden bahsettiğini zaten biliyor olsa da, “Ne dediğini bilmiyorum” veya “Japonca’n çok kötü” gibi şeyler söyleyerek onunla dalga geçmeye devam ettiler.',
      'Bunun üzerine kız daha da panikleyip kekelemeye başladı; oysa diğer dördü muhtemelen ne dediğini anladığı hâlde “Ne dediğini anlamıyorum” ya da “Japoncan çok kötü” diyerek onunla dalga geçmeyi sürdürdü.'
    ),
    '17.13': (t) => t.replace('“diye düşündüm. ve şüphelerimi', '“diye düşündüm ve şüphelerimi'),
    '68.5': (t) => t
      .replace('işaret, orta, yüzük ve küçük parmakla yapılmasıdır.', 'işaret, orta, yüzük ve serçe parmakla yapılmasıdır.')
      .replace('küçük parmakta birer dokunuş vardır.', 'serçe parmakta birer dokunuş yapılır.'),
    '84.12': (t) => t
      .replace('Böyle bir yorumla odaya giren kişi oldukça seksi görünüme sahip güzel bir çocuktu. Biraz melankolik ve zarif bir görünüme sahip, ince, iyi şekillendirilmiş bir vücudu vardı. Uzun boylu ve inceydi. Biraz teatral havası olan güzel bir çocuktu ve davranışları bir asilzadeye benziyordu, bu da onu çok güzel kılıyordu.',
        'Böyle bir yorumla odaya giren kişi, çekici bir havası olan yakışıklı bir gençti. İnce, biçimli ve uzun bir fiziğe sahipti; duruşunda hafif melankolik ama zarif bir asilzade edası vardı. Biraz teatral tavırları onu daha da göz alıcı kılıyordu.')
      .replace('Okulun en güzel üç çocuğundan biri olduğu', 'Okulun en yakışıklı üç erkeğinden biri olduğu'),
    '96.2': (t) => t.replace('“Sağ?”', '“Değil mi?”'),
    '106.8': (t) => t.replace(
      'Keifuyu (resmi adı: “Hafif Müzik Kulübü için Kış Asla Gelmeyecek”), üye eksikliği ve üyelerinin başka okullara aktarılması nedeniyle kapanma tehlikesiyle karşı karşıya kalan bir hafif müzik kulübünün bunu önlemek için okul festivalinde başarılı bir canlı performans sergilemeyi amaçlamasını konu alan bir animeydi.',
      'Keifuyu (resmî adı: “Hafif Müzik Kulübü İçin Kış Hiç Gelmeyecek”), üye azlığı ve üyelerin başka okullara nakli yüzünden kapanma tehlikesiyle karşı karşıya kalan bir hafif müzik kulübünün, okul festivalinde başarılı bir konser vererek bunu önlemeye çalışmasını anlatan bir animeydi.'
    ),
    '116.4': (t) => t.replace('muhtemelen biraz utanç söz konusuydu.', 'muhtemelen biraz mahcubiyet de vardı.'),
    '124.10': (t) => t.replace('geçmiş öğrenci topluluğu başkanları', 'eski öğrenci konseyi başkanları'),
    '125.4': (t) => t.replace('“Sağ?”', '“Değil mi?”'),
    '128.5': (t) => t.replace('diye sordu. onu kuvvetli biçimde elini kaldıran Takeshi takip etti.', 'diye sordu; hemen ardından Takeshi hevesle elini kaldırdı.'),
    '135.4': (t) => t.replace('Hikaru’nun gözleri genişledi.', 'Hikaru’nun gözleri kocaman açıldı.'),
    '138.0': (t) => t
      .replace('etrafında kısa kollu öğrenciler vardı. Öte yandan gömlek, kazak etek ve blazer giyiyordu', 'Etrafındaki öğrenciler kısa kolluyken kendisi gömlek, jile etek ve ceket giyiyordu')
      .replace('umrumda', 'umurumda'),
    '141.8': (t) => t.replace('yanağından? sonra beklenmedik', 'yanağından? Sonra beklenmedik'),
    '144.6': (t) => t
      .replace('Daha sonra ceketini çıkardı ve ceketini çıkaran Maria’nın biraz ürkütücü bir bakışıyla karşılaştı ve Alisa’nın ifadesi sertleşti. Sonra sert bir biçimde Maria’ya baktı ve daha fazla bir şey söyleyemeden hızla kıyafetlerini değiştirmeye başladı. Ses çıkarmamaya dikkat ederek hızla üniformasını çıkardı. Daha sonra kurdelesini ve gömleğini çıkarıp yeni üniformasını aldı.',
        'Ceketini çıkarırken Maria’nın biraz ürkütücü bakışıyla karşılaşınca Alisa’nın yüzü gerildi. Ablasına sertçe baktıktan sonra tek kelime etmeden hızlıca üstünü değiştirmeye koyuldu. Ses çıkarmamaya özen göstererek üniformasını çıkardı; ardından kurdelesini ve gömleğini çıkarıp yenisini eline aldı.'),
    '147.1': (t) => t
      .replace('Mevcut üyeler, öğrenci konseyi görevlileri, eski başkan ve başkan yardımcısı, her sınıftan iki temsilci ve her etkinliğin başkanıydı.',
        'Toplantıya öğrenci konseyi görevlileri, eski başkan ile başkan yardımcısı, her sınıftan ikişer temsilci ve etkinlik sorumluları katılmıştı.')
      .replace('Güzelleştirme Komitesi', 'Güzelleştirme Komisyonu')
      .replace('Sağlık Komitesi', 'Sağlık Komisyonu'),
    '151.14': (t) => t.replace('eski ortaokul öğrenci topluluğu başkanı ve başkan yardımcısı', 'eski ortaokul öğrenci konseyi başkanı ve başkan yardımcısı'),
    '153.0': (t) => t.replace('davranabilirdin! randevuya çıktık. Ben…Ben…hatta seni öptüm! sen bana', 'davranabilirdin! Randevuya çıktık. Ben… ben… hatta seni öptüm! Sen bana'),
    '217.6': (t) => t.replace('kendi kendine söyledi.', 'kendi kendine mırıldandı.'),
    '257.1': (t) => t
      .replace('bir nevi hazırlık.', 'bir hazırlık.')
      .replace('Konuk illüstratör sıfatıyla Alya’yı hem güzel hem havalı çizdiği için Kinta-sensei’ye teşekkür ederim. Aynı şekilde, herkesin gözüne ziyafet veren Masha çizimi için konuk illüstratör Ogata Tei-sensei’ye de.',
        'Konuk illüstratör olarak Alya’yı hem güzel hem havalı çizdiği için Kinta-sensei’ye, herkesin gözüne ziyafet veren Masha çizimi için de konuk illüstratör Ogata Tei-sensei’ye teşekkür ederim.'),
  },
  '7': {
    '65.6': (t) => t.replace(
      'Odada duyguları ansızın ortaya çıkınca ne diyeceğini bilemeyen Takeshi, yakın arkadaşlarının beklenmedik aşkını duyunca sakinleşemeyen Masachika ile Hikaru, bir erkek arkadaşının aşk hayatını konuşmanın yabancılığıyla donup kalan Alisa ve ballı tostu çiğneyen asıl suçlu Nonoa vardı.',
      'Odada duyguları ansızın açığa çıkınca ne diyeceğini bilemeyen Takeshi, yakın dostlarının beklenmedik aşkını duyunca afallayan Masachika ile Hikaru vardı. Bir erkeğin aşk hayatını konuşmanın yabancılığıyla donup kalan Alisa ve ballı tostu çiğneyen asıl suçlu Nonoa da oradaydı.'
    ),
    '274.0': (t) => t.replace('4. ve 5. ciltleri', '4. ve 5. ciltleri'),
  },
  '8': {
    '11.4': (t) => t.replace('ilerleme konusundaki kararlılığını', 'ilerleme kararlılığını'),
    '23.6': (t) => t
      .replace('Bir insan olarak ve bir kadın olarak.', 'Bir insan ve bir kadın olarak.')
      .replace('birbirlerinin eşsiz ve yeri doldurulamaz yoldaşları olarak hayatta yürümek', 'birbirlerinin eşsiz, yeri doldurulamaz yoldaşı biçiminde hayatta yürümek')
      .replace('Güzel. Herkes tarafından güzel kabul edilen bir hayat olarak nitelendirilebilir.', 'Güzel. Herkesin imreneceği güzel bir hayat denebilir.'),
    '26.8': (t) => t.replace('şakacı ve şakacı tavırlarıyla,', 'şakacı tavırlarıyla,'),
    '27.2': (t) => t.replace(
      'Dürüst olamazdı, duygularını çaresizce inkar ediyordu, kendine Masachika’nın ideal bir ortak olmadığını söylüyordu, sonra Masachika’nın ideal bir ortak olmadığı yönündeki fikri kabul etmeyi reddediyordu ve sonra kendisi de bunu bir kez daha inkar ediyordu.',
      'Dürüst olamıyor, duygularını çaresizce inkâr ediyordu. Kendi kendine Masachika’nın ideal bir ortak olmadığını söylüyor, ardından bu fikri kabullenmeyi reddedip tekrar inkâra sığınıyordu.'
    ),
    '97.12': (t) => t.replace('perdeyi açtı. göz ardı ederek', 'perdeyi çekip açtı.'),
    '112.11': (t) => t.replace('çıkardı. yeni uyanmış birine benzeyen bir sesle.', 'çıkardı, yeni uyanmış biri gibi.'),
    '117.13': (t) => t
      .replace('Tehlikeli, tehlikeli, tehlikeli! Bu gerçekten tehlikeli!', 'Tehlikeli, tehlikeli, tehlikeli! Bu durum gerçekten çok tehlikeli!')
      .replace('Elena’nın Maria’nın sözde erkek arkadaşının', 'Elena’nın, Maria’nın sözde erkek arkadaşının'),
    '131.5': (t) => t.replace('uzaklaştı. kasıtsız bir yanlış anlaşılmaya', 'uzaklaştı. Kasıtsız bir yanlış anlaşılmaya'),
    '132.10': (t) => t.replace('tükürüğünü yuttu.', 'yutkundu.'),
    '148.2': (t) => t.replace('Masachika yardım edemedi ama sordu.', 'Masachika kendini tutamayıp sordu.'),
    '149.10': (t) => t.replace(
      'Hile kartını başarıyla kullanan kişi kazanır, değil mi? Ve Hile kartına karşı savunmak için bir atıştırmalık sunabilirsin, ancak onun yerine bir Ödül kartı olsaydı, atıştırmalıklarını kaybedersin, bu yüzden yalnızca saldıran oyuncunun bir Hile kartı sunduğunu düşündüğünde bir atıştırmalık sunmalısın. Öte yandan, saldıran oyuncu, rakibinin sunmayacağını düşündüğünde Hile kartını oynamalıdır. atıştırmalıklar…',
      'Hile kartını başarıyla geçiren kişi kazanır, değil mi? Hile kartına karşı savunmak için atıştırmalık koyabilirsin; ama kart Ödül kartı çıkarsa atıştırmalıkların gider. Bu yüzden yalnızca saldıranın Hile kartı oynadığını düşündüğünde atıştırmalık koymalısın. Öte yandan saldıran oyuncu da rakibinin atıştırmalık koymayacağını düşündüğünde Hile kartını oynamalı…'
    ),
    '209.13': (t) => t.replace('Masachika’nın gözleri genişledi.', 'Masachika’nın gözleri kocaman açıldı.'),
    '218.13': (t) => t.replace(
      'Bir tek böylesine yumuşak huylu bir eş ile soğukkanlı bir koca arasındaki zıtlıktan şaşkına dönen Masachika değil, aynı zamanda herkes Mikhail’in selamlarına “Ah, teşekkür ederim…” veya “Affedersiniz…” gibi sözlerle tereddütle yanıt veriyor gibiydi.',
      'Bu denli yumuşak huylu bir eş ile sert görünüşlü bir koca arasındaki tezada yalnızca Masachika şaşırmamıştı; diğerleri de Mikhail’in selamına “Ah, teşekkür ederim…” ya da “Affedersiniz…” diyerek çekingen yanıtlar veriyordu.'
    ),
    '221.11': (t) => t.replace('Masachika yardım edemedi ama istemeden Yuki’nin', 'Masachika kendini tutamayıp Yuki’nin'),
    '233.11': (t) => t.replace('gibi sorular vardı. ve “Diğerleri ne tür bir hediye getirdi?” ileri geri fırlamak. ortasında', 've “Diğerleri nasıl hediyeler getirdi?” gibi sorular gidip geliyordu. Tam o sırada'),
    '263.0': (t) => t.replace(
      'Yatağında aynı ışıltılı gözlerle kitaplar okuyor, çöl ve buzdağlarının resimlerine bakıyor, kendini yabancı topraklarda hayal ediyor, gelecekte havalı uçaklara hayran kalarak pilot olacağını söylüyor, ertesi gün güzel çiçek resimlerine hayran olduktan sonra çiçekçi olacağımı söylüyordu.',
      'Yatağında aynı ışıl ışıl gözlerle kitaplar okuyor, çöllerin ve buz dağlarının resimlerine bakıp kendini yabancı diyarlarda hayal ediyordu. Bir gün havalı uçaklara özenip pilot olacağını söylüyor, ertesi gün güzel çiçek resimlerine hayran kalıp çiçekçi olacağını ilan ediyordu.'
    ),
    '265.3': (t) => t.replace('Hmm, sanki biraz sapmış gibiyim ama hadi sonsöz konusuna dönelim.', 'Hmm, konudan biraz saptım ama hadi sonsöze dönelim.'),
    '266.0': (t) => t.replace('yalnızca şok… Eh, öyle söylesem bile', 'kötü niyet olmadan, yalnızca şaşkınlıkla… Eh, öyle söylesem de'),
    '269.1': (t) => t
      .replace('sanat kitabının kapağı da canlandırıcı… Ah! Sanat kitabından bahsetmeyi unuttum! Roshidere için ilk sanat kitabının,',
        'artbook’un kapağı da iç açıcı… Ah! Artbook’tan söz etmeyi unuttum! Roshidere’nin ilk artbook’unun,')
      .replace('sanat kitabından sorumlu editör Iwata-san’a,', 'artbook’tan sorumlu editör Iwata-san’a,')
      .replace('Sanat kitabının sonsözünde', 'Artbook’un sonsözünde'),
  },
  '9': {
    '31.3': (t) => t.replace(
      'Alisa, ifadesiz suratını korumak için elinden geleni yaparken ve şu anda gözyaşlarının eşiğinde olsa da sessizce dua etti.',
      'Gözyaşlarının eşiğinde olsa da ifadesiz yüzünü korumaya çalışan Alisa içinden sessizce dua etti.'
    ),
    '33.6': (t) => t.replace(
      'Sonuçta onu Suou malikânesine davet eden oydu, yani bu büyük bir istek olmazdı ve daha da önemlisi, bunu yapmak Yuki’yi görmeden önce yanlışlıkla büyükbabasına veya annesine rastlama şansını en azından önemli ölçüde azaltacaktır.',
      'Sonuçta onu Suou malikânesine davet eden oydu, yani bu büyük bir rica sayılmazdı. Daha da önemlisi, Yuki’yi görmeden önce yanlışlıkla büyükbabasıyla ya da annesiyle karşılaşma ihtimalini epey azaltacaktı.'
    ),
    '64.6': (t) => t.replace('diye azarlamıştı. ya da daha önce buna benzer bir şey.', 'ya da buna benzer bir şeyle azarlamıştı.'),
    '80.12': (t) => t.replace(
      'Alisa’nın doğum günü partisine katıldı, anne ve babasını selamladı, beklenmedik bir biçimde ona geçmişini anlattı ve ardından Suou malikânesini birlikte ziyaret ettikten sonra yıllar sonra ilk kez annesiyle konuştu ve şimdi burada kalıyordu.',
      'Alisa’nın doğum günü partisine katılmış, anne babasını selamlamış, beklenmedik bir anda ona geçmişini anlatmıştı. Ardından birlikte Suou malikânesini ziyaret edip yıllar sonra ilk kez annesiyle konuşmuş, şimdi de burada kalıyordu.'
    ),
    '84.6': (t) => t.replace(
      'Ailesinin ismine yakışan zarif ve incelikli bir tavırları vardı ve kültürlü zarafeti yaptığı her şeyde açıkça görülüyordu. Kadınsı vücut hatları ve melankolik güzelliği karşı konulamaz derecede çekiciydi ve onu gören birçok erkek çocukta yoğun koruyuculuk ve sahiplenme duyguları uyandırdı ve bunlar arasında Kyotarou’nun açık ara en az sunabileceği şey vardı.',
      'Ailesinin adına yakışan ince ve zarif bir duruşu vardı; görgülü asaleti yaptığı her işte kendini gösteriyordu. Kadınsı hatları ile hüzünlü güzelliği karşı konulamaz derecede çekiciydi. Onu gören pek çok erkek çocukta güçlü bir koruma ve sahiplenme isteği uyandırıyordu; Kyotarou ise bunlar arasında en az imkâna sahip olanıydı.'
    ),
    '91.0': (t) => t.replace(
      'Beklenmedik soru karşısında hazırlıksız yakalanan Masachika gözlerini genişletti ve arkasına döndü ve o tek değildi; hem Gensei hem de Kyotarou bir anlığına konuşmayı bıraktılar. Kısa bir süre sonra sanki kayda değer hiçbir şey olmamış gibi devam etmelerine rağmen Yumi’nin sözlerinin onları şaşırttığı açıktı.',
      'Beklenmedik soru karşısında hazırlıksız yakalanan Masachika gözlerini kocaman açıp arkasına döndü; üstelik yalnız değildi. Hem Gensei hem de Kyotarou bir anlığına konuşmayı kesti. Çok geçmeden hiçbir şey olmamış gibi sürdürseler de Yumi’nin sözlerinin onları şaşırttığı belliydi.'
    ),
    '125.5': (t) => t.replace(
      'Konu karşı cinsle etkileşime geldiğinde aşırı mükemmeliyetçi olan Alisa için, Masachika’nın onu sık sık aşırı titiz olarak adlandırdığı noktaya kadar, hoşlandığı kişinin babasının onun iffetinden şüphe etmesi fikri o kadar üzücüydü ki neredeyse yüksek sesle çığlık atmasına neden oluyordu.',
      'Karşı cinsle ilişkiler söz konusu olduğunda —Masachika’nın sık sık aşırı titiz diye takıldığı ölçüde— mükemmeliyetçi olan Alisa için, hoşlandığı çocuğun babasının namusundan şüphe etmesi o kadar ağır bir düşünceydi ki neredeyse çığlık atacaktı.'
    ),
    '144.3': (t) => t.replace('açıkça yapan birine iteceğimi mi düşünüyorsun? istemiyor mu?’”', 'açıkça istemeyen birine yıkacağımı mı sanıyorsun?’”'),
    '164.5': (t) => t.replace('diye fısıldadığını hayal etti. gözlerinde yaşlarla.', 'diye fısıldadığını hayal etti, gözlerinde yaşlarla.'),
    '223.8': (t) => t.replace('diye bağırmak istiyordum. tüm gücümle.', 'diye haykırmak istiyordum, tüm gücümle.'),
    '226.6': (t) => t.replace('“Elimde değil, ha~?” deyin. tıpkı eskiden olduğu gibi.', '“Elimde değil, ha~?” deyin, tıpkı eskiden olduğu gibi.'),
    '240.12': (t) => t.replace('inkar edilemezdi. içimde yeni yeşermeye', 'inkâr edilemezdi. İçimde yeni yeşermeye'),
    '249.2': (t) => t.replace('gibi bir soru ise. o zaman uygun', 'gibi bir soruysa, o zaman uygun'),
  },
  '9.5': {
    '40.1': (t) => t.replace('“Sağ?”', '“Değil mi?”'),
    '132.3': (t) => t.replace('wariza pozunda oturan Elena vardı! gözyaşlarının arasından burnunu çekerken.', 'wariza pozunda oturan Elena vardı; gözyaşları içinde burnunu çekiyordu!'),
    '162.11': (t) => t.replace('Yuki’nin gözleri genişledi.', 'Yuki’nin gözleri kocaman açıldı.'),
  },
  '10': {
    '18.0': (t) => t.replace('Hayır, bu olamaz. Sağ?', 'Hayır, bu olamaz. Değil mi?'),
    '18.5': (t) => t.replace(
      '“Pekâlâ… Görmek inanmaktır, ” diye mırıldandı ve bir anda sağ kolunu hareket ettirdi, sol gözün üstündeki siyah göz bandını indirdi ve bu şekilde poz verdi, başparmağı ve işaret parmağı sağ gözünün önünde bir L harfi oluştururken, iki bacağını da omuz genişliğinde açarak kendini sağlamlaştırdı.',
      '“Pekâlâ… Görmek inanmaktır,” diye mırıldanıp sağ kolunu hızla kaldırdı; sol gözünün üstündeki siyah göz bandını indirdi. Başparmağı ve işaret parmağıyla sağ gözünün önünde L şekli yaparken bacaklarını omuz genişliğinde açıp poz verdi.'
    ),
    '19.12': (t) => t.replace('ortaya çıktı. ile.”', 'ortaya çıktı.”'),
    '21.4': (t) => t.replace('sevimli li’l onii-chan’ım,', 'sevimli küçük onii-chan’ım,'),
    '41.18': (t) => t.replace('diye merak etmeden duramadı. kendi sözleriyle gömüldü.', 'kendi sözlerinin içinde saklı olup olmadığını merak etmeden duramadı.'),
    '56.7': (t) => t.replace(
      'Yakın zamana kadar Suou malikanesinin eşiğinden adım atmayacağına yemin etmişti ama o yemin artık hiçbir anlam ifade etmiyordu ve kısa bir süre öncesine kadar Yuki ile yalnızca sıradan bir abi-kardeş ilişkisine geri dönebilecekmiş gibi görünüyordu, ancak şimdi bu yalnızca bir yanılsamadan başka bir şey değildi ve bunların hepsi yalnızca kısa bir anlıktı.',
      'Yakın zamana kadar Suou malikânesinin eşiğinden adım atmayacağına yemin etmişti; o yemin artık anlamını yitirmişti. Çok değil, az önceye dek Yuki ile sıradan bir abi-kardeş ilişkisine dönebileceklerini sanıyordu ama bu da bir yanılsamadan ibaretti; hepsi bir anlık bir hayaldi.'
    ),
    '66.4': (t) => t.replace('sallanma biçimleri. li’l hareketi,', 'sallanışları; her ufak hareketi,'),
    '104.3': (t) => t
      .replace('her zamanki yerinde', 'alışıldık yerinde')
      .replace('onun zamanki yerinde', 'kendi yerinde')
      .replace('her zamanki', 'bildik')
      .replace('uzun masanın diğer ucunda', 'masanın diğer ucunda'),
    '111.7': (t) => t.replace('“Hardcore fanatiği…?” ile başlarını eğmelerine neden oldu. bakışlarını geriye çevirmeden önce.', 'bakışlarını geri çevirmeden önce “Sıkı hayran…?” diyerek şaşkınlıkla başlarını eğmelerine yol açtı.'),
    '135.3': (t) => t.replace(
      'Küçük kız kardeşinin davranışlarından açıkça bıkmış olmasına ve ona sürekli soğuk davranmasına rağmen, onun gözlerine sonsuz derecede nazik bir bakış attığına, derin bir sevgi ve şefkat duygusundan başka hiçbir şeyle dolup taşmadığına dair aklında tek bir şüphe yoktu.',
      'Kız kardeşinin davranışlarından açıkça bıkmış ve ona hep mesafeli duruyor olsa da, ona baktığında gözlerinin sonsuz bir şefkatle dolduğundan Alisa’nın en ufak bir şüphesi yoktu.'
    ),
    '135.8': (t) => t.replace(
      'Doğru, Alisa her ne kadar sakin olsa da zaten kendisinin çok ilerisindeydi ve doğal olarak tüm “ebeveynlerle konuşma” aşamasını atlıyordu ve ciddiyetle evlenme hedefi olmadan kimseyle çıkmaya niyeti olmadığı göz önüne alındığında, bu onun için inanılmaz derecede gerçek bir sorundu.',
      'Gerçi Alisa ne kadar soğukkanlı görünse de zihninde çoktan “ebeveynlerle tanışma” aşamasına atlamıştı. Evlilik niyeti olmadan kimseyle çıkmayacağı düşünüldüğünde bu onun için son derece gerçek bir meseleydi.'
    ),
    '136.3': (t) => t.replace('yabancı kan sokmayacağız!” gibi. düşünce tarzı mı', 'yabancı kan sokmayacağız!” gibi bir düşünce tarzı mı'),
    '138.6': (t) => t.replace(
      'O zamanlar Nonoa’nın ne kadar ciddi olduğundan emin olmadığı, Masachika’nın o zamanlar da onu açıkça reddettiği ve o zamandan beri Nonoa’nın ona karşı herhangi bir hamle yaptığına dair herhangi bir işaret olmadığı gerçeği göz önüne alındığında, Alisa bunu neredeyse tamamen unutmuştu.',
      'O zamanlar Nonoa’nın ne kadar ciddi olduğundan emin olmadığı, Masachika da onu açıkça reddettiği için Alisa bunu neredeyse unutmuştu; zaten o günden beri Nonoa’nın da hiçbir hamlesi olmamıştı.'
    ),
    '147.2': (t) => t.replace(
      'En küçük erkek kardeş bariz bir şüpheyle gözlerini kıstı, ikinci büyük erkek kardeş biraz korkutucu, soğuk bir alaycı tavır takınırken, en büyük erkek kardeş şiddetli biçimde titreyen parmaklarına rağmen gözlüğünü yukarı iterek sakin bir tavır sergilemeye çalıştı.',
      'En küçük ağabeyi açık bir kuşkuyla gözlerini kıstı; ortanca ağabeyi soğuk ve ürkütücü bir alayla gülümsedi. En büyük ağabeyi ise şiddetle titreyen parmaklarına rağmen gözlüğünü düzeltip sakin görünmeye çalıştı.'
    ),
    '152.11': (t) => t.replace('Masachika yardım edemedi ama işaret ederek', 'Masachika kendini tutamayıp işaret ederek'),
    '167.0': (t) => t.replace(
      'Bir yıl sonra kulüp üyelerinin yarısı, birçok yönden kulübü yok eden Yuusho’nun katılması nedeniyle ayrılsa bile, o katılmadı ve piyano çalmayı umursamak yerine sırf Yuusho’nun yanında takılmak için katılan tüm kızlardan bıkmış olsa da yine de pes etmedi.',
      'Bir yıl sonra kulüp üyelerinin yarısı —pek çok açıdan kulübü dağıtan— Yuusho yüzünden ayrılsa bile o ayrılmadı. Piyano çalmayı umursamayıp sırf Yuusho’nun etrafında dolanmak için gelen kızlardan bıktığı hâlde yine de pes etmedi.'
    ),
    '177.6': (t) => t.replace(
      'Bunlar şımartmayı sevdiği türden insanlardı, özellikle de normalde şefkat istediklerini dürüstçe dile getiremeyen kişilerdi ve nihayet kendilerini ona güvenmeye bıraktıklarında -tam da onun rahatına güvenmek için ellerine uzandıkları anda- kalbi sonunda atmayı bırakacaktı.',
      'Şımartmayı en çok sevdiği insanlar bunlardı; özellikle de şefkat istediğini açıkça söyleyemeyenler. Sonunda ona güvenip kollarına sığındıkları o an, Maria’nın kalbi mutluluktan duracak gibi olurdu.'
    ),
    '181.0': (t) => t.replace('okuldan sonra mıydı…? diye düşündü,', 'okuldan sonra mıydı…? diye düşündü,'),
    '183.1': (t) => t.replace('değil mi!? aniden fark etti,', 'değil mi!? diye irkildi ansızın,'),
    '188.8': (t) => t.replace('kesinlikle azarlanırım! diye düşündü,', 'kesinlikle azarlanırım! diye geçirdi içinden,'),
    '190.11': (t) => t.replace('sadece omuzunu sıvazlayarak, baş parmağını kaldırarak ve “Fena bir avantaj değil, değil mi oğlum?”', 'omzunu sıvazlayıp başparmağını kaldırarak “Fena bir avantaj sayılmaz, değil mi delikanlı?” diye ekledi.'),
    '203.10': (t) => t.replace('uyarıda bulunmalı mıyım? diye düşündü,', 'uyarıda bulunmalı mıyım? diye düşündü,'),
    '206.3': (t) => t.replace(
      'Ancak bu durumda, bu “şaka” aslında Alisa’nın hayallerini ayaklar altına alacak ve onu umutsuzluğun derinliklerine atacak kötü niyetli bir plandı ve yine de, bunu tamamen anlamış olsa da, Nonoa’nın yüzünde hâlâ parlak bir beklenti ifadesi vardı, başka hiçbir şey yoktu.',
      'Oysa bu “şaka”, Alisa’nın hayallerini ayaklar altına alıp onu umutsuzluğa sürükleyecek kötücül bir tezgahtı. Nonoa bunu tüm açıklığıyla bildiği hâlde yüzünde saf bir beklenti dışında hiçbir şey yoktu.'
    ),
    '206.12': (t) => t.replace('Ayrıca, bunun bir kavgaya dönüşmesini istemiyorum. büyük, hararetli bir tartışma', 'Ayrıca bunun büyük, hararetli bir tartışmaya'),
    '213.1': (t) => t.replace(
      'Belki de kendilerini kötü adamlar gibi hissetmeye başlayan hafif müzik kulübü üyeleri, piyanonun götürülmesinin piyano kulübünün kendi sorumluluğunda olduğu, son darbeyi vurmanın kendileri olmadığı mantığıyla kendilerini haklı çıkarmaya başladılar - her ne kadar harekete özel olarak liderlik eden kimse olmasa da.',
      'Belki de kendilerini kötü adam gibi görmeye başladıkları için hafif müzik kulübü üyeleri, piyanonun alınmasının piyano kulübünün kendi suçu olduğunu ve son darbeyi kendilerinin vurmadığını öne sürerek vicdanlarını rahatlatmaya başladı —her ne kadar kimse başı çekmese de.'
    ),
    '225.17': (t) => t.replace('Aman tanrım, aman tanrım. Aman tanrım, aman tanrım, aman tanrım?', 'Allah Allah, Allah Allah. Ne büyük olay ama?'),
    '235.7': (t) => t.replace(
      'Aksine, tüm bunların arkasında onun olduğunu ima etmek olur ve bu onun için kötü olur~, ” diye savundu Nonoa, devam etmeden önce düşünceli biçimde elini çenesine koyarak.',
      'Aksine, her şeyin arkasında onun olduğunu düşündürür ve işleri onun aleyhine çevirir~,” diye sürdürdü Nonoa, düşünceli bir tavırla elini çenesine koyarak.'
    ),
    '239.1': (t) => t.replace('diye düşünerek orada kaldım. cevaplarını verdiklerinde.', 'diye düşünerek kalakaldım cevaplarını duyduğumda.'),
    '241.0': (t) => t
      .replace('içeri daldı. ve pıtırtı adımları.', 'içeri daldı, pıtı pıtı adımlarla.')
      .replace('O anda Yuki’ye o kadar mükemmel duruyordu ki manga uyarlamasının mangakası Tenamachi-sensei ve ben yardım edemedim ama “Bu Yuki…!” birlikte yüksek sesle.',
        'O an Yuki’ye o kadar benziyordu ki manga çizeri Tenamachi-sensei ile ikimiz kendimizi tutamayıp aynı anda “Bu tam Yuki…!” diye bağırdık.'),
    '241.4': (t) => t.replace('demesine neden oldu. ve sonunda o ramen setinin kazananı ilan edildim.', 'demesine yol açtı; sonunda o ramen setinin kazananı ilan edildim.'),
    '243.7': (t) => t.replace('benden daha mı iyi? diye düşündü.', 'benden daha mı iyi? diye düşündü.'),
    '245.15': (t) => t.replace(
      'Sesi kurudan başka bir şey değildi, ancak annesi ve ablasının yanında böylesine açık ve dürüst bir gözlemin hiçbir anlamı yoktu ve böylece, aklında belirsiz bir fikir olan bir nedenden dolayı Alisa kendini bento yaparken buldu.',
      'Sesi son derece kupkuruydu ama annesiyle ablasının yanında böyle açık sözlü bir tepkinin hiçbir anlamı kalmadı; böylece Alisa, aklında belli belirsiz bir düşünceyle kendini bento hazırlarken buldu.'
    ),
    '248.12': (t) => t.replace('Bu kadarı yeterli, değil mi Masha-san? gözleriyle aktardı.', 'Bu kadarı yeterli, değil mi Masha-san? diye bakışlarıyla sordu.'),
  },
  '11': {
    '15.1': (t) => t.replace(
      'Masachika, Yuusho’yu az önce suçladığı şeyle aynı türden suçlu olduğunu fark ederek, yani “adamın doğal olarak Nonoa’dan yana olduğunu ve objektif bir görüş almalarının hiçbir yolu olmadığını” fark ederek derin bir iç çekerek kendi üzerine düşündü.',
      'Az önce Yuusho’yu “doğal olarak Nonoa’dan yana olduğu için tarafsız kalamamakla” suçladığı hâlde kendisinin de aynı hataya düştüğünü fark eden Masachika, derin bir iç çekip kendini sorguladı.'
    ),
    '21.8': (t) => t.replace(
      '“Heh… Eğer bir gün öğrenci konseyi başkanı olmayı planlıyorsan bu tür tehditleri kullanmayı öğrensen iyi olur~, ” sonra Alisa’nın bakışlarını sıkıntı içinde başka yöne çevirdiğini ve uzattığı elini sessizce düşüren Masachika’yı görüş alanına soktuğunu görünce gülümsemesinin doğasını değiştirdi.',
      '“Heh… Bir gün öğrenci konseyi başkanı olmayı planlıyorsan bu tür tehditleri kullanmayı öğrensen iyi olur~,” dedi; ardından Alisa’nın sıkıntıyla bakışlarını kaçırdığını ve Masachika’nın uzattığı elini sessizce indirdiğini görünce gülümsemesinin tonu değişti.'
    ),
    '22.4': (t) => t.replace(
      'Yuusho’nun, kampüsteki hangi öğrencilerin Nonoa’nın etkisi altında olabileceğinden asla emin olamayacakları yönündeki ısrarının ardından, beşi (Masachika, Alisa, Yuki, Ayano ve Yuusho) okuldan iki istasyon uzaktaki bir karaoke salonunda toplanmış ve bir strateji toplantısı düzenlerken her birinin sahip olduğu bilgileri paylaşmışlardı.',
      'Yuusho’nun okulda hangi öğrencilerin Nonoa’nın etkisinde olduğundan asla emin olamayacakları yönündeki ısrarı üzerine beşli —Masachika, Alisa, Yuki, Ayano ve Yuusho— okuldan iki durak ötedeki bir karaoke salonunda toplandı. Strateji toplantısı yaparken ellerindeki tüm bilgileri paylaştılar.'
    ),
    '27.5': (t) => t.replace(
      'Doğru, canlı biçimde hayatla parlıyorlardı ve yine de bu yüzden gözbebekleri sanki içi oyulmuş ve düz, tekdüze bir siyahla doldurulmuş gibi daha da belirgin biçimde öne çıkıyordu ve bu da durumu daha da ürkütücü hale getiriyordu.',
      'Evet, yaşam dolu bir parıltıları vardı; ama tam da bu yüzden içleri oyulup tekdüze bir siyahla doldurulmuş gibi duran gözbebekleri daha da göze çarpıyor, manzarayı büsbütün ürkütücü kılıyordu.'
    ),
    '31.3': (t) => t.replace(
      've kulağa o kadar doğal geliyordu ki, onun gerçek doğasını bilmeyen herkesin içgüdüsel olarak “Ah, ben-nasıl olduğunu anlıyorum” düşüncesi aklına gelirdi ve kendilerini bunu doğrudan kabul ederken bulurlardı.',
      've kulağa öylesine doğal geliyordu ki, gerçek yüzünü bilmeyen herkes içgüdüsel olarak “Ah, şimdi anladım” deyip bunu hiç sorgulamadan kabullenirdi.'
    ),
    '34.6': (t) => t.replace('Başkalarını manipüle etme hakkında olağanüstüsün, kalpleri kontrol etme hakkında bir dahisin…', 'Başkalarını manipüle etmekte olağanüstüsün, kalpleri yönlendirmekte bir dahisin…'),
    '35.1': (t) => t.replace('yakalandım, ha…? diye yakındı.', 'yakalandım, ha…? diye hayıflandı.'),
    '39.1': (t) => t.replace(
      'Varsayımsal olarak, ihanetimin tüm delilleri ortaya çıksa ve şüpheye yer bırakmayacak şekilde tamamen hatalı olduğumu kanıtlasa bile, yine de “Görünüşe göre kendileriyle kavga ediyorlar, o yüzden hadi güvenli davranalım ve Suou-san’a oy verelim” tipi bir durumla karşı karşıya kalırdık.',
      'Diyelim ki ihanetimin tüm kanıtları ortaya çıktı ve suçum şüpheye yer bırakmayacak biçimde ispatlandı; yine de “Görünüşe göre kendi içlerinde kavga ediyorlar, iyisi mi riske girmeyip Suou-san’a oy verelim” havası oluşurdu.'
    ),
    '41.3': (t) => t.replace('yapamazsın, değil mi? diye düşündü', 'yapamazsın, değil mi? diye düşündü'),
    '80.11': (t) => t.replace('“Sağ?”', '“Değil mi?”'),
    '151.19': (t) => t.replace('“…Sağ?”', '“…Değil mi?”'),
    '99.4': (t) => t.replace('“Sen işin beynisin, değil mi~?” diye alay ederek şakalaşmalarından başka bir şey değildi. ve “Ehhh~? Olamaz~” gibi yanıtlar, şu andaki seviyeden yukarı çıkmayacağının garantisi yoktu.', '“Asıl planlayıcı sensin, değil mi~?” diye takılıp “Ehhh~? Olamaz~” diye şakalaşmalarından ibaretti ama işin bu seviyede kalacağının hiçbir garantisi yoktu.'),
    '105.1': (t) => t.replace('niyetinge', 'niyetinge').replace('hiç niyetin yok, ha!? gözlerinde açıkça bir mutluluk ifadesi bulunan küçük kız kardeşine içinden çığlık attı.', 'hiç niyetin yokmuş, ha!? diye içinden bağırdı gözlerinin içi gülen küçük kız kardeşine.'),
    '113.2': (t) => t.replace('El sanatları kulübü üyeleri bile yardım edemedi ama…', 'El sanatları kulübü üyeleri bile kendilerini tutamadı ama…'),
    '114.0': (t) => t.replace('sonuç elde etmişlerdi. ile.', 'sonuç elde etmişlerdi.'),
    '140.15': (t) => t.replace('olduğu anlamına mı geliyor? düşündü.', 'olduğu anlamına mı geliyor? diye düşündü.'),
    '141.12': (t) => t.replace('daha güçlü, değil mi? kendi kendine düşündü.', 'daha güçlü, öyle değil mi? diye geçirdi içinden.'),
    '151.16': (t) => t.replace('onay arayarak tartıştı. kendi somurtkan tarzıyla.', 'onay arayarak itiraz etti.'),
    '158.9': (t) => t.replace(
      '“Bir kaplumbağa kabuğunun içini görmeyi tercih ederim, ” diye çıkıştı Masachika, ağzının köşesi seğirirken Elena onun sürekli sert vuruşlarını zarafetle görmezden geldi ve sanki “Seni anlıyorum, seni anlıyorum” diyormuş gibi nazik, her şeyi bilen bir bakışla başını salladı.',
      '“Bir kaplumbağa kabuğunun içini görmeyi yeğlerim,” diye çıkıştı Masachika ağzının kenarı seğirerek; Elena ise onun bu sert tepkilerini zarafetle geçiştirip her şeyi biliyormuş gibi anlayışlı bir bakışla başını salladı.'
    ),
    '165.6': (t) => t.replace(
      '“Grgh, gah…!” şeytani bir ifadeyle inledi, gözlerini kıstı ve dişlerini o kadar sert gıcırdattı ki her an çatlayacakmış gibi hissettiler, bu da orada bulunan ve ilişkilerinin tüm içeriğini bilmeyen tek kişi olan Elena’nın hafifçe geri çekilmesine neden oldu.',
      '“Grgh, gah…!” diye şeytani bir ifadeyle inledi; gözlerini kısıp dişlerini kırılacakmış gibi sıktı. Odada aralarındaki ilişkinin iç yüzünü bilmeyen tek kişi olan Elena ister istemez hafifçe geri çekildi.'
    ),
    '176.0': (t) => t.replace('kağıt parçasını masaya koydu. ifadeler.', 'kâğıt parçasını masaya koydu.'),
    '176.7': (t) => t.replace('bunun olacağını düşündüm. en mantıklısı ben, Alya, sonra Ayano,', 'en mantıklı sıranın ben, Alya ve Ayano olacağını düşündüm'),
    '177.16': (t) => t.replace(
      'Elena’nın başını sertçe eğdiğini, mağlup beyanını o kadar yüksek bir hızla söylediğini ve ardından yalnızca üç saniyeden kısa bir süre içinde başını tekrar kaldırdığını gördü.',
      'Elena’nın başını hızla eğip yenilgisini bir çırpıda kabul ettikten sonra üç saniye bile geçmeden başını yeniden kaldırdığını görünce.'
    ),
    '178.11': (t) => t.replace(
      'Sözlerini sindirmek için birkaç dakika harcayan Elena, ardından panik içinde vücudunu örtmek için aceleyle iki kolunu da çaprazladı ve yine de, Masachika ve Alisa onun yanında Yuki’ye şaşkın bakışlar atarken bile Yuki’nin yaptığı tek şey sakince arkaik gülümsemesini sürdürmekti.',
      'Sözleri idrak etmesi birkaç saniye süren Elena, ardından panikle iki kolunu göğsünde çaprazlayıp kendini kapattı. Yanı başında Masachika ile Alisa şaşkın bakışlarla Yuki’ye bakarken, Yuki yalnızca o eski, vakur gülümsemesini korudu.'
    ),
    '183.0': (t) => t.replace('gibi hissettiriyor. mangada gördüğünüz türden sahneler…', 'gibi hissettiriyor; mangalarda gördüğünüz o sahneler gibi…'),
    '193.4': (t) => t.replace(
      'Yuki zarif bir gülümsemeyle sağ eliyle bir daire oluşturdu ve sol parmağını yavaş, kasıtlı bir hareketle dairenin içine ve dışına kaydırdı ve yine de, böylesine açıkça müstehcen bir gösteriye tanık olduktan sonra bile Alisa’nın neye varmak istediği hakkında hâlâ en ufak bir fikri yoktu.',
      'Yuki zarif bir gülümsemeyle sağ eliyle bir halka yapıp sol parmağını ağır, imalı bir hareketle içine sokup çıkardı. Böylesine açık bir imaya tanık olduktan sonra bile Alisa’nın onun neyi kastettiğine dair en ufak bir fikri yoktu.'
    ),
    '200.8': (t) => t.replace('bağırmak üzereymiş gibi duruyordu. her an.', 'her an bağırmak üzereymiş gibi duruyordu.'),
    '204.9': (t) => t.replace('ne yapacağım? daha sonra olasılık aklından geçerken düşündü.', 'ne yapacağım? diye geçirdi içinden bu ihtimal aklına düşerken.'),
    '209.7': (t) => t.replace('değil mi? yine de içten içe kendini beğenmiş bir biçimde sırıttı.', 'değil mi? diye düşündü içten içe gururlanarak.'),
    '211.5': (t) => t.replace('değil mi? ailesiyle yaptığı yanak öpücüklerini hatırlayarak düşündü.', 'değil mi? diye düşündü ailesiyle yaptığı yanak öpücüklerini hatırlayarak.'),
    '213.11': (t) => t.replace('Ah! farkına varınca nefesi kesildi.', 'Ah! Gerçeği fark edince nefesi kesildi.'),
    '219.8': (t) => t.replace('boşver.', 'boş ver.'),
    '226.6': (t) => t.replace(
      'Takeshi’nin hem merak hem de muazzam bir tatminsizlikle kaşınarak kalbini bariz bir biçimde koluna taktığını gören Masachika ve Alisa, Hikaru her şeyi boş bir şaşkınlık duygusuyla izlerken yalnızca bakışıp biraz acı-tatlı gülümsemeler bırakabildiler…',
      'Merak ve büyük bir tatminsizlik içinde kıvranan Takeshi’nin duygularını bu kadar açıkça belli etmesi karşısında Masachika ile Alisa bakışıp burukça gülümsemekle yetindi; Hikaru ise her şeyi boş bakışlarla izliyordu…'
    ),
    '229.0': (t) => t.replace('hem li’l sis Kujou’yu hem de Kimishima’yı', 'hem küçük Kujou’yu hem de Kimishima’yı'),
    '231.9': (t) => t.replace('bu nedir…? sorusunu kendi kendine sordu.', 'bu da ne böyle…? diye sordu kendi kendine.'),
    '235.0': (t) => t.replace(
      '“Evet. Dürüst olmak gerekirse… Sanırım böyle bir şeye karşı, eğer sadece öğrenci kitlesinin ilgisini çekmekten bahsediyorsak sıradan kampanya vaatleri işe yaramaz, ha? Ama, etki yaratmaya çalışmak ve büyük bir söz vermek, bu projeyle karşılaştırıldığında bunun gerçekten mümkün olup olmadığı hakkında insanları şüpheye düşürecektir.',
      '“Evet. Açıkçası böyle bir proje karşısında, sırf öğrencilerin ilgisini çekmekten söz ediyorsak sıradan vaatler işe yaramayacaktır. Öte yandan dikkat çekmek için büyük bir vaat vermek de bu projenin yanında insanlara yapılıp yapılamayacağı konusunda kuşku duyurur.'
    ),
    '239.10': (t) => t.replace(
      'Bir yandan Masachika’nın kendisini ona bu kadar adamaya istekli olmasından gerçekten mutluydu, diğer yandan da Masachika’nın onu kendi hedeflerine ters düşen bir dilek dilemeye zorladığını bilmenin getirdiği katıksız suçluluk duygusu, omurgasından aşağıya ıstırap gönderiyordu.',
      'Bir yandan Masachika’nın kendini ona böylesine adamaya hazır olmasından yürekten mutluydu; öte yandan onu kendi hedeflerine ters bir dileği üstlenmeye zorladığını bilmenin verdiği suçluluk sırtından aşağı yakıcı bir sızı gönderiyordu.'
    ),
    '250.13': (t) => t.replace('Oha? kendi kendine mırıldandı.', 'Oha? diye mırıldandı kendi kendine.'),
    '275.6': (t) => t.replace(
      'Masachika ve Yuki: birbirlerini seven ama kimin Raikoukai’ye katılıp Suou ailesini miras alacağı hakkında çatışan bir erkek ve kız kardeş ve Ayano da ikisinin arasında kalmıştı ve her iki kardeşe de eşit derecede bağlıydı.',
      'Masachika ve Yuki: birbirlerini seven ama kimin Raikokai’ye katılıp Suou ailesinin mirasını devralacağı konusunda çatışan bir abiyle kız kardeş; Ayano ise ikisinin arasında kalmış, her ikisine de eşit derecede bağlıydı.'
    ),
    '278.0': (t) => t.replace('durduğu sahne. ve Masachika’nın', 'durduğu sahne ve Masachika’nın'),
    '278.5': (t) => t.replace('olmak için koşan tek kişi benim. öğrenci konseyi başkanı!”', 'olmak için aday olan tek kişi benim!”'),
    '282.6': (t) => t.replace(
      'Ancak şimdi, asıl önemli olan güne gelindiğinde, onu hareket ettiren -ileriye doğru attığı her adımı tökezleyemeyeceğinin yadsınamaz bir kanıtı gibi hissettiren- o tünel görüşü nihayet muhteşem bir biçimde geri gelip onu ısırmaya başlamıştı.',
      'Ne var ki asıl önemli güne gelindiğinde, ileriye attığı her adımda tökezlemeyeceğine duyduğu o körü körüne güven —tünel görüşü— nihayet başını fena hâlde ağrıtmaya başlamıştı.'
    ),
    '296.8': (t) => t.replace(
      'Alisa’nın kapanış töreni sırasında omuzlarını tutma şekli zaten bir öğrenci konseyi başkanının tavrını akla getiriyordu ve birkaç dakika önce onun önünde duruşu vardı; o kadar nefes kesici derecede güzeldi ki, saf bir zarafetle giyinmişti, çekiciliğini yalnızca kelimelerle anlatmak aşağılayıcı geliyordu. Ona her iki şekilde de tanık olmak, Masachika’nın sanki bir biçimde onun ulaşamayacağı bir yere taşınmış gibi hissetmesine neden olmuştu…',
      'Kapanış töreninde Alisa’nın duruşu zaten bir öğrenci konseyi başkanının vakarına sahipti; az önce karşısındaki hâli ise kelimelere sığmayacak kadar nefes kesici bir zarafet taşıyordu. Onu her iki hâliyle de görmek, Masachika’ya Alisa’nın artık kendi erişemeyeceği bir yere yükseldiğini hissettirmişti…'
    ),
    '303.1': (t) => t.replace('yetineceksin, değil mi? 1. ve 2. ciltlerin', 'yetineceksin, değil mi? 1. ve 2. ciltlerin'),
    '304.0': (t) => t
      .replace('geçimimi sağlayacağım!” bir tür kararlılık,', 'geçimimi sağlayacağım!” türünde bir kararlılığım yoktu,')
      .replace('söylememe neden olmadı. ya da herhangi bir şey…', 'söylememe de yol açmadı…'),
    '308.2': (t) => t.replace('Ancak yine de günün sonunda, her şeyden önce', 'Yine de günün sonunda, her şeyden önce'),
  },
  '12': {
    '46.8': (t) => t.replace(
      'Sayaka hemen yukarı baktı, gereğinden çok daha güçlü bir tepki verdi ve Masachika sakinleştirici biçimde güldü ve kendi içinde gülümsedi, (Yani, gerçekten de biraz gergin görünüyor, değil mi? Eh, sanırım bugün biraz farklı bir ortam var.)',
      'Sayaka gereğinden fazla sert bir tepkiyle başını hızla kaldırdı. Masachika onu yatıştırmak için gülüp içinden gülümsedi: (Gerçekten de biraz gergin görünüyor, değil mi? Eh, bugün ortam normalden farklı tabii.)'
    ),
  },
};

// 2. Yapışık açılış tek tırnakları (word’quote’ / punct’quote’) — yalnızca gerçek tırnaklar, asla Türkçe kesme eki değil
const TR_SUFFIX_START = /^(?:nın|nin|nun|nün|ın|in|un|ün|ya|ye|yı|yi|yu|yü|da|de|ta|te|dan|den|tan|ten|la|le|yla|yle|a|e|ı|i|u|ü|m|n|s|k|ne|na|nı|ni|nu|nü|ım|im|um|üm|ımız|imiz|umuz|ümüz|lar|ler|ları|leri|lık|lik|luk|lük|cı|ci|cu|cü|çı|çi|çu|çü|lı|li|lu|lü|sız|siz|suz|süz|ca|ce|ça|çe|ydı|ydi|ydu|ydü|ymış|ymiş|ymuş|ymüş|ysa|yse|ken|dır|dir|dur|dür|tır|tir|tur|tür)(?![\p{L}])/iu;

function fixGluedSingleQuotes(text) {
  let s = text;
  // Noktalama sonrası yapışık açılış tek tırnağı: ,’Ben’ -> , ‘Ben’
  s = s.replace(/([,.;:!?])’([A-ZÇĞİÖŞÜa-zçğıöşü])/gu, '$1 ‘$2');
  // Noktalama sonrası boşluksuz ‘ -> , ‘
  s = s.replace(/([,;:])‘([A-ZÇĞİÖŞÜa-zçğıöşü])/gu, '$1 ‘$2');

  // Harfe yapışık açılış tek tırnağı (k’hediye’ -> k ‘hediye’, p’tıs’ -> p ‘tıs’)
  // Yalnızca içeride başka tırnak (‘ ’ “ ”) yoksa ve Türkçe ek değilse uygula
  s = s.replace(/([\p{L}])’([A-ZÇĞİÖŞÜa-zçğıöşü][^’‘“”\n]{0,65})’(?![\p{L}])/gu, (full, pre, inner) => {
    if (/^(?:l|ve|aber|fu+|ahh?~?n?)$/i.test(inner)) return full;
    if (TR_SUFFIX_START.test(inner)) return full;
    return `${pre} ‘${inner}’`;
  });

  return s;
}

// 3. Çift tırnak içi kaçak boşlukları temizle (derinlik takibiyle, asla ” “ birleşmez)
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
        out = out.replace(/ +$/, '');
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
  let s = text;

  // Raikoukai -> Raikokai (C5-C10 ile kanonik uyum)
  s = s.replace(/(?<!\p{L})Raikoukai(?=[’'\s.,!?;:…“”]|$)/gu, 'Raikokai');

  // Türkçe imla düzeltmeleri (tam kelime sınırı + büyük/küçük harf uyumu)
  s = s.replace(/(?<!\p{L})imkansız(\p{L}*)/gui, (m, suf) => matchCase('imkânsız' + suf, m));
  s = s.replace(/(?<!\p{L})rüzgar(\p{L}*)/gui, (m, suf) => matchCase('rüzgâr' + suf, m));
  s = s.replace(/(?<!\p{L})işbirliği(\p{L}*)/gui, (m, suf) => matchCase('iş birliği' + suf, m));
  s = s.replace(/(?<!\p{L})hizmetkar(\p{L}*)/gui, (m, suf) => matchCase('hizmetkâr' + suf, m));
  s = s.replace(/(?<!\p{L})dükkan(\p{L}*)/gui, (m, suf) => matchCase('dükkân' + suf, m));

  // Yapışık tek tırnaklar ve çift tırnak içi boşluklar
  s = fixGluedSingleQuotes(s);
  s = cleanQuoteSpaces(s);
  s = s.replace(/ {2,}/g, ' ');
  return s;
}

function main() {
  let totalChanged = 0;

  for (const vol of TARGET_VOLS) {
    const file = VOLUMES[vol].finalFile;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const exact = EXACT_FIXES[vol] || {};
    let changed = 0;

    for (const [pg, arr] of Object.entries(data)) {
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

  console.log(`\nToplam: ${totalChanged} paragraf iyileştirildi.`);
}

if (require.main === module) {
  main();
}

module.exports = { fixGeneric, fixGluedSingleQuotes, cleanQuoteSpaces };
