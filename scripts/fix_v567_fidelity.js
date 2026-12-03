#!/usr/bin/env node
// Cilt 5 (Bölüm 8'den itibaren, s.171+), Cilt 6 ve Cilt 7 için metne sadık
// çeviri kalitesi, terminoloji, akıcılık ve dilbilgisi iyileştirmeleri.
// İdempotenttir; tekrar çalıştırıldığında değişiklik yapmaz.

const fs = require('fs');
const path = require('path');
const { ROOT, VOLUMES } = require('./lib/volumes');

const SCOPE = [
  { vol: '5', minPage: 171 },
  { vol: '6', minPage: 1 },
  { vol: '7', minPage: 1 },
];

function matchCase(rep, orig) {
  if (!orig || !rep) return rep;
  const f = orig.charAt(0);
  if (f === f.toLocaleUpperCase('tr') && f !== f.toLocaleLowerCase('tr')) {
    return rep.charAt(0).toLocaleUpperCase('tr') + rep.slice(1);
  }
  return rep;
}

const EXACT_FIXES = {
  '5': {
    // 3+ puanlı paragraflar & cümle kırılmaları & MT hataları (Bölüm 8+, s.171+)
    '175.7': (t) => t
      .replace('sınıf arkadaşlarının uhrevi fantastik kıyafetler giymesini ve fantastik dünyalarda standart içecekler olan iksir ve iksir gibi içecekler servis etmesini sağlamaktı.',
        'sınıf arkadaşlarının fantastik dünyalardan fırlamış kıyafetler giyip o evrenlerin vazgeçilmezi olan iksir ve eliksir benzeri içecekler servis etmesiydi.')
      .replace('Orada sınıf başkanı ve yönetim kurulu üyesi', 'Orada sınıf başkanı ile organizasyon sorumlusu')
      .replace('Etkinliğin adı “Isekai Cafe” idi ve eğer merak ediyorsanız, böyle bir fikrin arkasındaki kurucu da Masachika idi.',
        'Etkinliğin adı “Isekai Cafe” idi; merak ediyorsanız bu fikrin arkasındaki kişi de Masachika’ydı.'),
    '175.9': () =>
      'Okul üniformasının üzerine büyücü cübbesine benzer bir kıyafet ile üç köşeli şapka giyip iksir satan bir büyü akademisi öğrencisi rolü yapıldığı sürece bu cosplay genel olarak kabul görüyordu.',
    '184.10': (t) => t
      .replace('Durum eskisinden daha iyi duruyordu ama Maria’yla yalnız kalmanın da kendine has sorunları varmış gibi duruyordu.',
        'Durum eskisinden daha iyiydi ama Maria’yla yalnız kalmanın da kendine has dertleri vardı.'),
    '192.2': (t) => t.replace('Sayaka rahatsız duruyordu.', 'Sayaka huzursuz görünüyordu.'),
    '205.0': (t) => t.replace(
      'Etkinliğin ilk günü bir tek aile bireyleri ve dışarıdan misafir gelmeyen yakınların katılımıyla olduğu için komite üyeleri bu kadar kaotik bir durumla karşılaşmak zorunda kalmadı…Ama eğer birileri buna hiç gerek olmadığını düşünüyorsa, o zaman hâlâ çok saflardı.',
      'Etkinliğin ilk günü dışarıdan misafir alınmadan yalnızca aile bireyleri ve yakınların katılımıyla yapıldığı için komite üyeleri o kadar kaotik bir ortamla karşılaşmadı… Ama biri bunun hiç yaşanmayacağını sanıyorsa hâlâ fazla saftı.'
    ),
    '217.1': (t) => t.replace('nasıl aktaracağım? dürüst olmak gerekirse', 'nasıl aktaracağım? Dürüst olmak gerekirse'),
    '218.3': (t) => t.replace(
      'Masachika “Oh!” diye bir ünlem çıkardı. ev sahibinin orada duyulan sözlerine.',
      'Masachika, sunucunun o an duyulan sözlerine “Oh!” diye bir ünlemle karşılık verdi.'
    ),
    '228.0': (t) => t.replace(
      'Burada bulunan çoğu öğrencinin aksine Ayano daha önce hiç yarışma programı izlememişti, dolayısıyla “doğru cevapların genel yüzdesi = ilk önce hesaplanması gereken bir şey” olduğunu varsaymamıştı ve en önemlisi…Ayano, hem Yuki’nin hem de Masachika’nın hizmetkarı olarak efendisi Masachika’nın hareketlerini tahmin etme konusunda çok yetenekliydi.',
      'Buradaki çoğu öğrencinin aksine Ayano daha önce hiç yarışma programı izlememişti; bu yüzden “genel doğru cevap yüzdesi = ilk hesaplanacak şey” gibi bir ön yargıya kapılmamıştı. En önemlisi de hem Yuki’nin hem Masachika’nın hizmetkârı olan Ayano, efendisi Masachika’nın hamlelerini tahmin etmekte son derece yetenekliydi.'
    ),
    '237.5': (t) => t.replace('şaşkın ve heyecanlı duruyordu.', 'şaşkın ve heyecanlıydı.'),
    '252.3': (t) => t.replace('editör-san’ın', 'editörümün'),
    '252.4': (t) => t.replace('Görünüşe göre editör-san çok meşgul.', 'Görünüşe göre editörüm çok meşgul.'),
    '254.0': (t) => t
      .replace('moda bir aktivite olarak yazmaya başladım ve yazmaya devam ettikçe yazılarım bir hikâye oluşturmaya başladı ve bunu ilk olarak laboratuvar son sınıf öğrencisi M-san’a gösterdim.',
        'hevesle yazmaya başladım; devam ettikçe metinlerim bir öyküye dönüştü. Bunu ilk defa laboratuvardaki kıdemli öğrenci M-san’a gösterdim.')
      .replace('yazar olarak ilk romanımı', 'ilk romanımı')
      .replace('dünyada roman olarak varlığını sürdürmesini', 'dünyada bir roman biçiminde varlığını sürdürmesini')
      .replace('Buna dair bir özlem var.', 'Böyle bir özlemim vardı.'),
    '254.2': (t) => t.replace('kısa öykü yazma hakkında doğuştan yetenekliydim.', 'kısa öykü yazmakta doğuştan yetenekliydim.'),
    '256.3': (t) => t.replace(
      'Karşımda geçip geçmeyeceğini bilmediğim yüz bin kelime yerine, altı bin kelimeyi önümde tutup yanıt almak daha iyiymiş gibi hissettim ve basitçe söylemek gerekirse, ben yeni şeyler deneme hakkında çok isteksiz olan bir insanım.',
      'Önümde tutup geçip geçmeyeceğini bilmediğim yüz bin kelime yerine, altı bin kelimeyle hemen yanıt almak daha mantıklı gelmişti. Açıkçası yeni şeyler denemekten pek hoşlanmayan biriyim.'
    ),
    '257.1': (t) => t
      .replace('yazar olarak hayatımın', 'yazarlık hayatımın')
      .replace('çift kariyerli bir yazar olarak beni tam olarak destekleyen aileme.', 'çift kariyerli bir yazar hâlimle beni tümüyle destekleyen aileme de minnettarım.')
      .replace('Roshidere’nin çalışması birçok kişinin desteği sayesinde mümkün oldu ve güzel bir şey söyleyerek bazı güzel duyguları yeniden kazanmaya çalışıyorum.',
        'Roshidere birçok kişinin desteği sayesinde mümkün oldu; böyle güzel sözlerle biraz olsun sempati toplamaya çalışıyorum.')
      .replace('sonra karakterine aykırı olarak çok az içeriği olan bir şeyden bahsettim. Peki~, ne halt. Bunu “Herhangi bir özel avantajı olmayan bir dizi hikâye” olarak yeniden yazacağım.',
        'ardından alışkanlığımın dışına çıkıp yine pek de içi dolu olmayan şeylerden söz ettim. Neyse, boş ver. Bunu “Özel bir çıkarı olmayan bir dizi hikâye” diye yeniden adlandıracağım.')
      .replace('Buna ön gölge denir. Komplikasyonlar olarak da bilinir.', 'Buna ön belirti denir; bir nevi hazırlık.')
      .replace('Konuk illüstratör olarak Alya’yı güzel ve havalı biçimde çizdiği için Kinta-sensei’ye teşekkür ederiz. Benzer şekilde Ogata Tei-sensei de konuk illüstratör olarak tüm insanların gözüne ziyafet veren Masha’yı çizdiği için.',
        'Konuk illüstratör sıfatıyla Alya’yı hem güzel hem havalı çizdiği için Kinta-sensei’ye teşekkür ederim. Aynı şekilde, herkesin gözüne ziyafet veren Masha çizimi için konuk illüstratör Ogata Tei-sensei’ye de.'),
  },
  '6': {
    '8.6': (t) => t.replace('kendi yaşam tarzım hakkında şüphelerim ve tereddütlerim oluştu.', 'kendi yaşam tarzımdan şüphe edip tereddüde düştüm.'),
    '14.4': (t) => t.replace('bu ödülleri kazanma hakkında ciddiydi', 'bu ödülleri kazanmakta ciddiydi'),
    '17.10': (t) => t.replace('fiyonk hakkında iyiler', 'yay kullanmakta iyidirler'),
    '33.7': (t) => t.replace(
      'Bazı kraliçelerin bencilliklerinin bir sonucu olarak, “Eğer bir hizmetçi kafesi istiyorsanız, Sayachii’yi dinlemelisiniz~” demelerinin bir sonucu olarak, E Sınıfının okulun kraliçesi ve tartışan kraliçenin baskısına boyun eğip okuldan atıldığına dair bir söylenti yayıldı~.',
      'Bazı kraliçelerin bencilliği yüzünden “Hizmetçi kafesi istiyorsanız Sayachii’yi dinlemelisiniz~” dedikleri, E Sınıfının da okulun kraliçesi ile münazara kraliçesinin baskısına boyun eğip sınıflarından kovulduğu yönünde bir söylenti yayıldı~.'
    ),
    '36.10': (t) => t
      .replace('eteğinin etek kısmından', 'eteğinin altından')
      .replace('Tamamen rahat duruyordu ve görülmekten endişe duymuyordu.', 'Son derece rahattı; izlenmekten hiç rahatsızlık duymuyordu.')
      .replace('“Mou~, Usta?', '“Mou~, Efendim?')
      .replace('başka bir masaya çağrıldılar ve Nonoa o tarafa yöneldi.', 'Nonoa başka bir masaya çağrıldı, o tarafa yöneldi.')
      .replace('azınlıktaydı ve sınıftaki diğer tüm erkek müşteriler', 'azınlıktaydı; sınıftaki diğer tüm erkek müşteriler'),
    '40.8': (t) => t.replace('bunu nasıl haklı çıkaracağı hakkında endişelendiğinde', 'bunu nasıl açıklayacağını düşünüp endişelenirken'),
    '40.11': (t) => t.replace(
      'yalnızca “Ne kadar güzel bir kız!” diye düşünmüştü. ve onunla geçinmeyi gerçekten planlamıyordu.',
      'yalnızca “Ne kadar güzel bir kız!” diye düşünmüş, onunla yakınlaşmayı pek planlamamıştı.'
    ),
    '51.14': (t) => t.replace('her zamanki gibi yumuşak duruyordu.', 'her zamanki gibi yumuşacıktı.'),
    '63.3': (t) => t
      .replace('Bunun üzerine memnun bir gülümseme bırakan Violet, kız öğrencilere baktı ve “Bir kadına yaklaşırken zorla değil, centilmen bir biçimde teklif yapmalısınız. Evet, böyle” dedi. Bunun üzerine Violet zarif bir biçimde pelerinini çıkardı ve tek dizinin üstüne çöktü, sağ elini kendi göğsüne koydu ve sol elini Alisa’ya doğru uzattı.',
        'Memnun bir gülümsemeyle kız öğrencilere dönen Violet, “Bir hanımefendiye yaklaşırken zorla değil, centilmence teklif etmelisiniz. İşte böyle,” dedi. Ardından zarifçe pelerinini savurup tek dizinin üstüne çöktü; sağ elini göğsüne koyarken sol elini Alisa’ya uzattı.'),
    '75.2': (t) => t.replace('Alisa hâlâ biraz isteksiz duruyordu', 'Alisa hâlâ biraz isteksizdi'),
    '89.2': (t) => t.replace('umurumda değil! umurumda değil!', 'umurumda değil! Umurumda değil!'),
    '96.3': (t) => t
      .replace('ona “usta” demesi', 'ona “efendim” demesi')
      .replace('onun hakkında şüpheli fantezileri vardı…', 'onunla ilgili tuhaf fantezilere kapılmıştı…'),
    '107.14': (t) => t.replace(
      'Seirei Akademisi’nin eski bir öğrencisiydi ve ikinci dönemden önce başka bir okula transfer oldu ve bir aydan biraz daha uzun bir süre öncesine kadar Takeshi ve Hikaru’nun aslen bir parçası olduğu Luminaz grubunun vokalistiydi. Aynı zamanda ayrıldığında korkunç bir sahneye neden olan ve grubun çökmesine neden olan da oydu.',
      'Seirei Akademisi’nin eski bir öğrencisiydi; ikinci dönemden önce başka bir okula nakil olmuştu. Bir aydan biraz daha uzun bir süre öncesine kadar Takeshi ile Hikaru’nun yer aldığı Luminaz grubunun vokalistiydi. Ayrılırken büyük bir kavga çıkarıp grubun dağılmasına yol açan kişi de oydu.'
    ),
    '108.3': (t) => t
      .replace(
        'Masachika daha sonra Nao’yla iletişime geçebilecek tek kişi olan Nao’nun eski sınıf öğretmeniyle iletişime geçme planı yaptı. Masachika tutkuyla şöyle diyerek öğretmeni ikna etti: “Birdenbire başka bir okula transfer olan Nao’ya gerçekten bir mektup göndermek istiyorum.” Ancak zarfın içinde ne bir aşk mektubu ne de bir ayrılık mektubu vardı, Seirei Akademisi Akademi Festivali daveti ve tek cümlelik bir mesaj vardı.',
        'Masachika, Nao’ya ulaşabilecek tek kişi olan eski sınıf öğretmenine gitmeye karar verdi. “Ansızın başka bir okula nakil olan Nao’ya mutlaka bir mektup ulaştırmak istiyorum,” diyerek öğretmeni içtenlikle ikna etti. Oysa zarfın içinde ne bir aşk mektubu ne de bir veda mektubu vardı; yalnızca Seirei Akademisi Okul Festivali davetiyesi ve tek cümlelik bir not bulunuyordu.'
      )
      .replace('Seirei Akademisi Kültür Festivali davetiyesi', 'Seirei Akademisi Okul Festivali davetiyesi'),
    '125.2': (t) => t.replace('durumdan memnun duruyordu.', 'durumdan gayet memnundu.'),
    '136.3': (t) => t.replace('Touya Kenzaki-san’ım.', 'Touya Kenzaki.'),
    '140.3': (t) => t.replace(
      'Şiddetli bir rüzgar gibi, Chisaki’nin sol bacağı hızla havada süzüldü, silahın namlusunu isabetli biçimde yakaladı ve adamın elinden düşürdü ve sonra hiç tereddüt etmeden sağ bacağı da aynı şeyi yaptı ve acımasızca adamın kasıklarına güçlü bir tekme attı.',
      'Şiddetli bir rüzgâr gibi havada savrulan Chisaki’nin sol bacağı, silahın namlusuna tam isabetle vurup adamın elinden düşürdü. Hiç tereddüt etmeden sağ bacağını da savurarak adamın kasıklarına acımasızca güçlü bir tekme indirdi.'
    ),
    '168.11': (t) => t.replace('midesi hakkında endişeleniyorum', 'midesi için endişeleniyorum'),
    '180.7': (t) => t.replace('son derece zayıf duruyordu.', 'son derece sönük kalıyordu.'),
    '193.5': (t) => t
      .replace('Bu o kadar yersiz ve saçma bir soruydu ki Yusho bir anlığına şaşkınlıkla donup kaldı ve konsantrasyonunun kaybolduğu o an, Masachika fırsatı değerlendirdi ve hamlesini yaptı.',
        'Bu öylesine yersiz, saçma bir soruydu ki Yusho bir anlığına şaşkınlıkla donup kaldı. Dikkatinin dağıldığı o anı yakalayan Masachika hemen hamlesini yaptı.')
      .replace('Karatede siyah kuşak sahibiydi ve hem kendo hem de judoda önemli bir yeterlilik sergileyerek üçüncü derece siyah kuşak seviyesine ulaştı.',
        'Karatede siyah kuşak sahibiydi; kendo ile judoda da üçüncü derece siyah kuşak düzeyine ulaşmıştı.')
      .replace('Akıl hocası iki boyutlu karakterler alanındandı ve ders kitabı da mangaydı.',
        'Akıl hocası iki boyutlu karakterler, ders kitabı ise mangalardı.'),
    '195.2': (t) => t.replace(
      '“Eğer sen ve ben birlikte atılırsak, geriye kalan tek şey Yuki ve Alya’yı eşleştirmek olur ve onlar kolaylıkla kazanırlar. Alya Öğrenci Konseyi Başkanı olur ve o mutlu olur. Yuki Raikokai’ye katılabilir ve o da mutlu olur. Alya’yı Öğrenci Konseyi Başkanı yapabilirim ve Yuki de fırsatı kaçırmaz, yani bu bir kazan-kazan. Ah, ne muhteşem bir mutlu son.”',
      '“Seninle ben birlikte okuldan atılırsak geriye Yuki ile Alya’nın eşleşmesi kalır, onlar da kolayca kazanır. Alya Öğrenci Konseyi Başkanı olup mutlu olur. Yuki Raikokai’ye katılıp mutlu olur. Ben Alya’yı başkan yapmış olurum, Yuki de fırsatı kaçırmaz; yani herkes kazanır. Ah, ne muhteşem bir mutlu son.”'
    ),
    '205.1': (t) => t.replace(
      'odak noktası “Kim, hangi konuda yarışacak?” sorularına kaydı. ve “Özel format neleri içeriyor?”',
      'odak noktası “Kim hangi dalda yarışacak?” ve “Özel format neleri içeriyor?” sorularına kaydı.'
    ),
  },
  '7': {
    '15.0': (t) => t
      .replace('Birkaç kadın kendo kulübü üyesi onu durdurmak için sahneye hücum etti ve son zamanlardaki kılıç gösterisini anımsatan bir savaş yaşandı.',
        'Kadınlar kendo kulübünden birkaç üye onu durdurmak için sahneye atıldı; son kılıç gösterisini aratmayan bir arbede koptu.')
      .replace('Her şey, Chisaki’nin şiddetli emrinin ardından herkesin oturmasıyla doruğa ulaştı; tam bir komedi skeçinden fırlamış mutlak bir sahne ve böylece, tüm öğrencilerin gülse mi yoksa kızsa mı kararsız kaldığı bu kafa karıştırıcı durumda, müdür Yusho’nun cezasını açıkladı: bir ay uzaklaştırma.',
        'Her şey Chisaki’nin gürleyen emriyle herkesin yerine oturmasıyla son buldu; tam bir komedi skecini andıran bu sahnenin ardından öğrenciler gülse mi kızsa mı bilemezken müdür Yusho’nun cezasını açıkladı: bir ay uzaklaştırma.')
      .replace('Böylece okul çapındaki sabah toplantısı sona erdi ve şimdi tüm öğrenci grubu bu olayla ilgili konuşmaya dalmıştı.',
        'Böylece sabah toplantısı sona erdi; tüm okul bu olayı konuşmaya daldı.'),
    '15.5': (t) => t
      .replace('mevcut Öğrenci Konseyini çökertmeye dair bir girişim', 'mevcut Öğrenci Konseyini yıkmaya yönelik bir girişim')
      .replace('gözümü açık tutuyordum. oturuyorlardı… İşin özü bu.', 'gözümü açık tutuyordum… İşin özü bu.'),
    '16.11': (t) => t.replace(
      'Özellikle dikkat çekmedi ve büyük ölçüde göz ardı edildi. izinsiz girişe hızla müdahale edilmiş gibiydi… Raikokai’yi bilen Seirei Akademisi öğrencileri için tepkileri bir tek ciddi bir “Ee? Bu korkutucu.”',
      'Özellikle dikkat çekmedi, büyük ölçüde geçiştirildi; izinsiz girişe hızla müdahale edilmiş gibiydi. Raikokai’yi bilen Seirei Akademisi öğrencilerinin tepkisi ise yalnızca ciddi bir “Ee? Bu korkutucu.” oldu.'
    ),
    '25.3': (t) => t
      .replace('Bir tek konuşamıyor, aynı zamanda nefes bile alamıyordu. Tabii fiziksel olarak nefes alamadığından değil. Daha çok psikolojik anlamdaydı. Çünkü böyle bir durumda burnundan nefes alsaydı sanki bir çeşit sapık gibi kasıtlı olarak bir şeyin kokusunu alıyormuş gibi olurdu. Eğer nefes verirse durum daha da kötü olacaktı, çünkü yakın mesafeden bir kadına sert bir nefes üflemiş olacaktı, bu tam bir sapkın hareketti. Peki ağzından nefes alsaydı…? Eh, bu sanki bir şeyi solumaya çalışıyormuş gibi duruyordu ve bu yine de biraz sapkınlıktı… Başka bir deyişle… Bu durumda nasıl nefes alacağım…? Deri solunumu yoluyla mı? Deri solunumu mümkün mü?',
        'Yalnızca konuşamamakla kalmıyor, soluk bile alamıyordu. Tabii fiziksel bir engel yüzünden değil, tamamen psikolojikti. Böyle bir durumda burnundan nefes çekse, sapık gibi kasten koku alıyormuş izlenimi verecekti. Soluğunu verse daha da beterdi; bir kadına bu kadar yakından sıcak hava üflemek tam bir sapıklık olurdu. Peki ağzından soluk alsa…? Bu da bir şeyi yutmaya çalışıyormuş gibi kaçacaktı, yine sapıkçaydı… Kısacası bu hâlde nasıl nefes alacağım…? Deri solunumuyla mı? Öyle bir şey mümkün mü ki?'),
    '30.9': (t) => t.replace('biraz utangaç duruyordu.', 'biraz mahcup görünüyordu.'),
    '34.10': (t) => t.replace('“Yine mi saflık mı yapıyor?” diye düşündü. gerçekten kaba bir biçimde.', '“Yine mi saf ayağına yatıyor?” diye düşündü, gerçekten kaba bir biçimde.'),
    '38.11': (t) => t.replace(
      'Yanlış yöne bakıp aynı şeyi iki kez tekrarlayan Maria, koridora açılan kapıya doğru yöneldi ve bazı nedenlerden dolayı, kapı tokmağını çevirmeden kapıyı iterek açmaya çalıştı ama doğal olarak bir tıkırtı sesiyle geri döndü.',
      'Yanlış yöne bakıp aynı sözü iki kez tekrarlayan Maria koridora açılan kapıya yöneldi. Nedense tokmağı çevirmeden kapıyı iterek açmaya kalkıştı; doğal olarak tık diye geri sekti.'
    ),
    '51.3': (t) => t.replace(
      'Her ne kadar seçim kampanyasında rakibiyle açıkça yapılması gereken bir tartışma olmasa da gerçek şu ki, eğer Masachika bunu yapmayı seçmiş olsaydı, özellikle de piyano karşılaşmasındaki bahisi koz olarak kullanarak, Kaji, Yusho’nun katılımına ilişkin bir tanık olarak kullanılabilirdi.',
      'Seçim kampanyasında rakibiyle açık bir tartışmaya girmesi gerekmese de Masachika isteseydi bunu yapabilirdi. Özellikle piyano karşılaşmasındaki bahsi koz olarak kullanıp Kaji’yi, Yusho’nun bu işe karıştığına dair tanık gösterebilirdi.'
    ),
    '52.11': (t) => t.replace('biraz rahatsız duruyordu.', 'biraz huzursuz görünüyordu.'),
    '61.2': (t) => t.replace(
      'Bu yüzden, isim tanınırlığı daha fazla olan insanlara sahip olmak daha iyi. ve etki Ama tabii ki bu, at yarışının sonucundan ayrı.',
      'Bu yüzden tanınırlığı ve etkisi daha yüksek isimlere sahip olmak daha avantajlı. Tabii bu, süvari yarışının sonucundan ayrı bir mesele.'
    ),
    '65.6': (t) => t.replace(
      'Bir süre sessizce kaldılar ve orada, odada, duyguları aniden açığa çıktıktan sonra ne söyleyeceğini bilemeyen Takeshi, en yakın arkadaşlarının beklenmedik aşkını öğrendikten sonra sakinleşemeyen Masachika ve Hikaru, bir erkek arkadaşının aşk hayatını tartışmanın alışılmadık deneyimi içinde donmuş Alisa ve ballı tostu çiğneyen suçlu Nonoa vardı.',
      'Bir süre sessizlik çöktü. Odada duyguları ansızın ortaya çıkınca ne diyeceğini bilemeyen Takeshi, yakın arkadaşlarının beklenmedik aşkını duyunca sakinleşemeyen Masachika ile Hikaru, bir erkek arkadaşının aşk hayatını konuşmanın yabancılığıyla donup kalan Alisa ve ballı tostu çiğneyen asıl suçlu Nonoa vardı.'
    ),
    '73.4': (t) => t.replace('endişelerin hakkında konuşmaktan çekinme.', 'endişelerini konuşmaktan çekinme.'),
    '90.3': (t) => t.replace('zihinsel durumun hakkında endişeleniyorum.', 'akıl sağlığın için endişeleniyorum.'),
    '100.0': (t) => t.replace(
      'Bunun nedeni Sayaka’ya, Hikaru’ya dair romantik arayışında Rea’ya kurnazca işbirliği yapması ve yardım etmesi hakkında bilgi verilmiş olmasıydı. Kız kardeşi olan Nonoa elbette Rea’yı destekleyecekti ve sonuç olarak Hikaru, Nonoa ve Rea doğal olarak bir grup oluşturacak ve Masachika ile Alisa’nın bir çift olarak hareket etmesiyle… Takeshi ve Sayaka’nın büyük olasılıkla bir çift olması bekleniyordu.',
      'Çünkü Sayaka’ya, Hikaru’nun kalbini kazanma çabasında Rea’ya usulca destek olup iş birliği yapması söylenmişti. Ablası Nonoa elbette Rea’nın yanında duracaktı; böylece Hikaru, Nonoa ile Rea doğal olarak bir grup oluşturacaktı. Masachika ile Alisa’nın da ikili hareket etmesiyle Takeshi ve Sayaka’nın baş başa kalması bekleniyordu.'
    ),
    '107.14': (t) => t.replace('Masachika yardım edemedi ama olduğu yere çömeldi.', 'Masachika kendini tutamayıp olduğu yere çömeldi.'),
    '118.1': (t) => t.replace('Utancını gizleme hakkında kötü bir iş yaptığını düşünerek', 'Utancını gizlemekte pek başarılı olamadığını düşünerek'),
    '156.7': (t) => t.replace(
      '(Neden bir tek “O halde hoşlanmadığın şey nedir?” diye sormuyorum? veya “Neden gruba katılmak istemedin?”)',
      '(Neden sadece “O hâlde hoşlanmadığın şey nedir?” ya da “Neden gruba katılmak istemedin?” diye sormuyorum?)'
    ),
    '167.10': (t) => t.replace('bu düşüncelerin kendisine dair olduğunu fark etti', 'bu düşüncelerin kendisine yönelik olduğunu fark etti'),
    '185.6': (t) => t.replace(
      'Masachika, çok fazla eğlendiği belli olan o Yayın Kulübü üyesine yanıt olarak keskin bir tsukkomi verirken, aniden yanında oturan Alisa’nın şüpheli bir bakışını fark etti ve bu onu aceleyle kendisini açıklamaya sevk etti.',
      'Masachika, halinden epey eğlendiği belli olan Yayın Kulübü üyesine keskin bir karşılık verirken yanında oturan Alisa’nın kuşkulu bakışını fark etti. Bu bakış onu aceleyle açıklama yapmaya zorladı.'
    ),
    '192.4': (t) => t.replace(
      'Her sınıftan bir erkek ve bir kız katılacaktı ama dürüst olmak gerekirse bu aslında yalnızca bir cosplay yarışmasıydı ve bu tür rekabetin doğası gereği, çoğu sınıf doğal olarak kendilerini temsil etmeleri için yakışıklı sınıf arkadaşlarını aday göstermişti…',
      'Her sınıftan bir erkek bir kız katılacaktı; dürüst olmak gerekirse işin özü bir cosplay yarışmasıydı. Bu tür etkinliklerin doğası gereği çoğu sınıf kendini temsil etmesi için en yakışıklı ve güzel sınıf arkadaşlarını aday göstermişti…'
    ),
    '227.1': (t) => t.replace(
      'Sanki geçen yılki okul festivalinde Masachika’yla dans ettiği, yaz festivali gecesinde tapınak alanında onunla birlikte koştuğu anılar ve diğer anılar Maria’nın onları lekelemesiyle kirlenmiş gibiydi. Daha önce hissettiği hiçbir şeye benzemeyen, mantıksız ve zifiri bir öfke duygusu göğsünde kabardı ve şimdi tek hissedebildiği, geçici de olsa kendi kız kardeşine karşı bu tür duygular beslediği için kendinden nefret etme duygusuydu.',
      'Geçen yılki okul festivalinde Masachika’yla dans ettiği, yaz festivali gecesinde tapınak avlusunda onunla el ele koştuğu bütün o anılar Maria’nın dokunuşuyla kirlenmişti sanki. Göğsünde daha önce hiç tanımadığı, mantıksız ve kapkara bir öfke kabardı; hemen ardından da geçici bile olsa öz ablasına karşı böyle duygular beslediği için kendinden tiksindi.'
    ),
    '260.1': (t) => t.replace(
      'Ancak kazanmaya çok hevesliydi, kendi yeteneklerine aşırı güveniyordu ve sonunda oyuna sığ bir stratejiyle meydan okumak zorunda kalmıştı ve daha da utanç verici olan şey, kazanmak için acele etmesinin sebebinin bir tek kişisel bir arzu olmasıydı.',
      'Oysa kazanmaya fazlaca kapılıp kendi yeteneklerine aşırı güvenmiş, sonunda maça sığ bir stratejiyle çıkmıştı. Daha da utanç verici olanı, bu kadar acele etmesinin tek sebebinin kişisel bir hırs olmasıydı.'
    ),
    '275.3': (t) => t
      .replace('Çok fazla hafif roman okumamanın dezavantajı şimdi başıma dert oldu. Evet, bu doğru. Hafif roman yazarıyım ama çok fazla hafif roman okumuyorum.',
        'Pek fazla light novel okumamanın eksisi şimdi başıma dert oldu. Evet, doğru: bir light novel yazarıyım ama bu türde çok fazla kitap okumuyorum.')
      .replace('ister hafif romanlarda, ister mangada, ister animede olsun, yeni çalışmalara dalmayı çok göz korkutucu buluyorum ve bir dizi ne kadar çok bilinirse, o kadar tereddüt ediyorum.',
        'ister romanlarda ister mangada ister animede olsun yeni bir seriye başlamak gözümü korkutuyor; bir seri ne kadar ünlüyse o kadar çekiniyorum.')
      .replace('ilk çıkışımdan önce satın aldığım ve okuduğum hafif romanların sayısı… yaklaşık on mu?',
        'ilk kitabımdan önce satın alıp okuduğum light novel sayısı… topu topu on kadar mıdır?')
      .replace('web romanlarına ve hafif romanlara daha çok ilgi duymaya başladım. Sonuç olarak geleneksel hafif romanlardan daha da uzaklaştım…',
        'web romanlarına yöneldim. Sonuçta geleneksel basılı serilerden iyice uzaklaştım…'),
    '276.2': (t) => t
      .replace('“Bu mükemmel” diye düşündüm ve manga uyarlama sanatçısı Saho Tenamachi-sensei’ye “Neden bu karakteri Slit-Paisen yapmıyoruz?” diye önerdim. Saho Tenamachi-sensei çok hevesliydi ve bu fikri kabul etti ve öyle de oldu.',
        '“Bu harika,” diye düşünüp manga çizeri Saho Tenamachi-sensei’ye “Bu karakteri Slit-Paisen yapmaya ne dersiniz?” diye önerdim. Tenamachi-sensei de hevesle kabul edince fikir hayata geçti.')
      .replace('Slit-Paisen manga uyarlamasında orijinal çalışmadan önce ortaya çıktı… ve bu bir tuzak yarattı; manga uyarlama güncellemelerini özenle takip eden bazı okuyucular Slit-Paisen’ı gözden kaçırdı. Peki, o bölümü içeren cilt, manga uyarlaması Cilt 2, orijinal 6. ciltten sonra yayınlandı ve Saho Tenamachi-sensei manga uyarlaması Cilt 2’nin sonsözünde tüm bu Slit-Paisen durumundan bile bahsetti. Yani, güncellemeleri takip eden okuyucular büyük olasılıkla tankobonu (toplanan ciltler) de satın alıyorlar ve bunu orada fark etmiş olmalılar, değil mi? Sağ?!',
        'Slit-Paisen, mangada romandan önce boy göstermiş oldu… Bu da ufak bir tuzak yarattı; güncellemeleri düzenli takip eden bazı okurlar Slit-Paisen’ı gözden kaçırdı. Gerçi o bölümü içeren 2. cilt, romanın 6. cildinden sonra çıktı; Tenamachi-sensei de 2. cildin sonsözünde bu olaydan özellikle söz etti. Yani güncellemeleri takip eden okurlar büyük olasılıkla tankobonu (basılı cildi) da alıp bunu fark etmiştir, değil mi?!'),
    '277.2': (t) => t
      .replace('Alman suplex yapmayın.', 'German suplex yapmayın.')
      .replace('Ama, kendimi çoğu zaman, yaz tatili ödevi üzerinde çalışan bir lise öğrencisi gibi, son teslim tarihi yaklaştıkça panik içinde taslağı bitirmek için acele ederken buluyorum ve kendimi zorlamanın dört aylık tempoyu korumama izin vermeyeceğini kesinlikle söyleyemem.',
        'Yine de çoğu zaman yaz tatili ödevini son güne bırakan bir lise öğrencisi gibi, teslim tarihi yaklaştıkça panik içinde taslağı yetiştirmeye çalışırken buluyorum kendimi. Kendimi zorlasam dört aylık tempoyu tutturamaz mıyım, ondan da emin değilim.'),
  },
};

function fixGeneric(text) {
  let s = text;
  // Roshidere terminolojisi: "öğrenci topluluğu" -> "öğrenci konseyi", "Rakokai" -> "Raikokai"
  s = s.replace(/(?<!\p{L})Öğrenci\s+topluluğu(?=[’'\s.,!?;:…“”]|$)/gu, 'Öğrenci konseyi');
  s = s.replace(/(?<!\p{L})öğrenci\s+topluluğu(?=[’'\s.,!?;:…“”]|$)/gu, 'öğrenci konseyi');
  s = s.replace(/(?<!\p{L})öğrenci\s+topluluğunun\b/gu, 'öğrenci konseyinin');
  s = s.replace(/(?<!\p{L})Rakokai(?=[’'\s.,!?;:…“”]|$)/gu, 'Raikokai');

  // Türkçe imla düzeltmeleri
  s = s.replace(/\bimkansız(\p{L}*)/gui, (m, suf) => matchCase('imkânsız' + suf, m));
  s = s.replace(/\brüzgar(\p{L}*)/gui, (m, suf) => matchCase('rüzgâr' + suf, m));
  s = s.replace(/\bişbirliği(\p{L}*)/gui, (m, suf) => matchCase('iş birliği' + suf, m));
  s = s.replace(/ {2,}/g, ' ');
  return s;
}

function main() {
  let totalChanged = 0;

  for (const { vol, minPage } of SCOPE) {
    const file = VOLUMES[vol].finalFile;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const exact = EXACT_FIXES[vol] || {};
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
      console.log(`Cilt ${vol} (s.${minPage}+): ${changed} paragraf iyileştirildi`);
      totalChanged += changed;
    }

    // data/quality/v{vol}.json içindeki olası çakışan sayfa kayıtlarını da senkronize et
    const qFile = path.join(ROOT, 'data', 'quality', `v${vol}.json`);
    if (fs.existsSync(qFile)) {
      const qData = JSON.parse(fs.readFileSync(qFile, 'utf8'));
      const pagesObj = qData.pages || qData;
      let qChanged = 0;
      for (const [pg, val] of Object.entries(pagesObj)) {
        if (!/^\d+$/.test(pg) || Number(pg) < minPage) continue;
        const arr = Array.isArray(val) ? val : (val && Array.isArray(val.paragraphs) ? val.paragraphs : null);
        if (!arr || !data[pg]) continue;
        // Eğer paragraphs_final.json'da bu sayfa değiştiyse v{vol}.json'ı da güncel tut
        let same = arr.length === data[pg].length && arr.every((x, idx) => x === data[pg][idx]);
        if (!same) {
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
