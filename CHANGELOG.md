# Değişiklik Günlüğü (Changelog)

Bu belge, **Alya Bazen Duygularını Rusça Saklar — Türkçe Web Okuyucu** (`Baran3575/alya-reader`) deposunda ana dala (`master`) birleştirilen tüm Pull Request’leri **V1.0.1** (`#39`–`#32`) ve **V1 (`V1.0.0`)** (`#31`–`#4`) sürümleri altında ters kronolojik sırayla (en güncelden en eskiye) listeler. Her kayıt yalnızca *nelerin değiştiğini* değil, değişikliğin **neden yapıldığını** (hangi hata, çeviri kusuru, OCR/ligatür bozulması, görsel hizalama kayması, ayrıştırıcı kısıtı veya mimari ihtiyaçtan doğduğunu) ve ardışık PR’lar arasındaki neden-sonuç zincirini açıklar.

---

## Hızlı Bakış

| Sürüm | PR Aralığı | Tarih Aralığı | Özet Odak |
|---|---|---|---|
| **[V1.0.1](#v101)** | `#39` – `#32` (8 PR) | `2026-12-05` – `2026-12-06` | Kanonik külliyat birleştirme ve salt okunur QC, 11 ciltte açılış/sahne illüstrasyonlarının kurtarılması ve piksel hizalaması, `{…}` fısıltı / birleşik tırnak ve sadakat kalibrasyonu, deterministik PDF ligatür ve kutupluluk/anlam kapıları, yerel MT trigram çözücüsü onarımı ve son OCR/dipnot/doxx/kalk temizliği |
| **[V1 (`V1.0.0`)](#v1-v100)** | `#31` – `#4` (12 PR) | `2026-11-18` – `2026-12-05` | Birleşik QC CLI ve CI matrisi, güvenli `{…}` Rusça diyalog DOM mimarisi, 11 ciltlik (`Cilt 4–12`) modüler içe aktarma ve LLM çeviri hattı, *Roshidere* terminolojisi/bölüm başlıkları, çift dilli edebî düzeltme, durumlu kaynak ayrıştırma ve önbellek/ayna altyapısı |

### V1.0.1 (`#39` – `#32`)

| Sürüm | PR | Tarih | Kapsam | Temel Sebep (Kök Neden Özeti) |
|---|---|---|---|---|
| `V1.0.1` | [#39](https://github.com/Baran3575/alya-reader/pull/39) | `2026-12-06` | Külliyat Temizliği, Kalıp Onarımları & Sıkı QC | Cilt 9.5 Tesseract OCR çöpleri/`Biz iyiyiz` sahne ayraçları/`[1]:`–`[4]:` dipnotları, `data45` NaCl fan-kredi/doxxing sayfaları, 11 ciltte İngilizce eşsesli/deyimsel kalklar ve `caps`/`verify`/`en_ads` kör noktaları |
| `V1.0.1` | [#38](https://github.com/Baran3575/alya-reader/pull/38) | `2026-12-06` | MT Trigram Çözücü, `{…}` Parantezleri & Asenkron `/api/mt` | `mt/translate.js` içinde ters `(l1, l2, w)` trigram bağlam sırası, ilk kelime unigram cezası ve kelime kekelemesi; `mt/tokenize.js`/`model.json` `{…}` kirliliği; `mt/eval.js` holdout sızıntısı ve senkron `/api/mt` yüklemesi |
| `V1.0.1` | [#37](https://github.com/Baran3575/alya-reader/pull/37) | `2026-12-06` | PDF `f`-Ligatürleri, Anlamsal/Kutupluluk Kapıları & Edebî Onarım | `data7`–`data10` `source.json` içinde kalan 54 kopuk PDF `f`-ligatür sayfası, alaycı `hell` retlerinde (`Like hell`, `No way in hell`), `quote unquote`, `barely ... when` ve `much less` kalıplarında anlam/kutupluluk tersinmeleri |
| `V1.0.1` | [#36](https://github.com/Baran3575/alya-reader/pull/36) | `2026-12-05` | `{…}` Fısıltı/Birleşik Tırnak Onarımı & Kalibre Sadakat Kapıları | `googleBatchTranslate` çok cümleli paragraf budaması, sessiz `.filter(Boolean)` boş yuva silinmesi, düşen/parantezsiz `{…}` Rusça fısıltılar, bozuk `““…””` birleşik tırnaklar ve `fidelity.js` kısa satır/oran kör noktaları |
| `V1.0.1` | [#35](https://github.com/Baran3575/alya-reader/pull/35) | `2026-12-05` | Cilt 4–12 Açılış/Sahne Görselleri Denetimi & Piksel Korelasyonu | Cilt 5’te yanlışlıkla Cilt 3 kapak/kuchi-e görsellerinin bulunması, Cilt 7 Masha iç kapağının silinmesi, Cilt 8–10 açılış/sahne kaymaları, `data11/scan_map.json` metin taraması sapması ve Cilt 4.5 metin taramalarının `Çeviri` moduna sızması |
| `V1.0.1` | [#34](https://github.com/Baran3575/alya-reader/pull/34) | `2026-12-05` | Cilt 4 & 4.5 Sığ Klon (`fetch-depth: 1`) & Yerel Görsel Kurtarma | `build_bundle.js` içinde `git log` geçmişine bağımlılık yüzünden `deploy-pages.yml` sığ klonlarında ve `server.js` üzerinde Cilt 4/4.5 görsellerinin `0` üretilmesi ve `build_site.js` içindeki `k !== '4' && k !== '4.5'` doğrulama kör noktası |
| `V1.0.1` | [#33](https://github.com/Baran3575/alya-reader/pull/33) | `2026-12-05` | Tek Kanonik Külliyat, `data/quality/` Emekliliği & Salt Okunur QC | Gölge `data/quality/v*.json` katmanının kanonik `paragraphs_final.json` düzenlemelerini ezmesi (split-brain), `pretest` kancasının `npm test` sırasında dosya değiştirmesi, `public/books/` bağımlılığı ve 41 eski tırnak istisnası |
| `V1.0.1` | [#32](https://github.com/Baran3575/alya-reader/pull/32) | `2026-12-05` | Kök Neden Odaklı Türkçe `CHANGELOG.md` Kurulumu | Başlangıç sürümünü oluşturan ilk 12 birleştirilmiş PR’ın (`#4`–`#31`) kök nedenlerini ve birbirleriyle olan neden-sonuç zincirini tek belgede izlenebilir kılma ihtiyacı |

### V1 (`V1.0.0`) (`#31` – `#4`)

| Sürüm | PR | Tarih | Kapsam | Temel Sebep (Kök Neden Özeti) |
|---|---|---|---|---|
| `V1 (V1.0.0)` | [#31](https://github.com/Baran3575/alya-reader/pull/31) | `2026-12-05` | Önbellek & Orijinal Mod Aynaları | Bayat Service Worker / paket / `server.js` önbelleklerinin güncel paragrafları gizlemesi, `build_bundle.js` içinde `sources` aynalarının düşmesi ve mükerrer `<cilt>.json` üretimi |
| `V1 (V1.0.0)` | [#30](https://github.com/Baran3575/alya-reader/pull/30) | `2026-12-05` | Komşu Sayfa Hizalama & Durumlu Ayrıştırma | PR #28’deki durumsuz satır ayrıştırması ve tek sayfalık hizalamanın karma `\n\n`+`\n` sayfalarını çökertmesi, sarmalanmış `(…)`/`“…”` bloklarını bölmesi, komşu sayfa devamlarını tekrar eklemesi ve iç tek tırnakları bozması |
| `V1 (V1.0.0)` | [#29](https://github.com/Baran3575/alya-reader/pull/29) | `2026-12-05` | Çok Satırlı `(TN:)` & Çalışma Zamanı Filtreleri | PR #28’deki tek satır filtrelerinin satır içi `(TN:)` içeren geçerli düzyazı/Kiril satırlarını, sarmalanmış kapanış parantezli düşünceleri ve `"an"` kelimesini silmesi; çok satırlı `(TN:)` kuyruklarını ise kaçırması |
| `V1 (V1.0.0)` | [#28](https://github.com/Baran3575/alya-reader/pull/28) | `2026-12-05` | Paragraf Hizalama, OCR/Filigran Temizliği & Sıkı QC | Cilt 4–12’de EN–TR paragraf/diyalog kaymaları, atlanmış replikler, sızan hayran filigranları/`[n]:` dipnotları/Tesseract OCR çöpleri ve uzatılmış İngilizce argonun QC’den kaçması |
| `V1 (V1.0.0)` | [#27](https://github.com/Baran3575/alya-reader/pull/27) | `2026-12-05` | Çift Dilli LLM Edebî Düzeltme & Genişletilmiş QC | Kör eşanlamlı/regex değiştirme tablolarının (`LITERARY_REWRITES`, `LEX`, `EXACT_FIXES`) 1.583 paragrafta mekanik yeniden yazım izleri (`bildiknden`, `bu bu`, `o olan`, `bir biçimde`) ve kalklar üretmesi |
| `V1 (V1.0.0)` | [#26](https://github.com/Baran3575/alya-reader/pull/26) | `2026-12-04` | Bölüm Başlıkları, `cleanHeading` & `chapters.json` QC | 30 bölüm başlığında MT/imla kusurları, `titles{}` ↔ `chapters[]` uyumsuzluğu, `Dere` özel teriminin yanlış yerelleştirilmesi, `cleanHeading` ASCII `\b` / tırnak kesme hatası ve `chapters.json` QC eksikliği |
| `V1 (V1.0.0)` | [#25](https://github.com/Baran3575/alya-reader/pull/25) | `2026-12-03` | Cilt 5–12 *Roshidere* Terminolojisi & Hitap Kipi | Cilt 5–12 genelinde terim tutarsızlıkları (`Öğrenci Meclisi` vb.), `-sama`+`sen` / `sen–siz` çakışmaları, İngilizce argo/kekeleme kalıntıları (`amirite`, `H-Nasıl`) ve ham bölüm etiketleri |
| `V1 (V1.0.0)` | [#21](https://github.com/Baran3575/alya-reader/pull/21) | `2026-11-21` | Cilt 5–7 Sahne İllüstrasyonu Hizalaması | `fliphtml5.js` sıralı boş sayfa atamasının boş bölüm ayırıcılarda görsel tüketerek sahne illüstrasyonlarını 1–4 bölüm kaydırması ve ön `kuchie`/karakter görsellerinin gövdeye sızması |
| `V1 (V1.0.0)` | [#20](https://github.com/Baran3575/alya-reader/pull/20) | `2026-11-21` | Cilt 5–7 Çeviri Kalitesi & Yapısal Sadakat | Künye sızıntıları, Cilt 7 kopuk PDF `ff`/`ffi` ligatürlerinden doğan yanlış çeviriler, metne yapışık sahne ayraçları/`{...}`/`(...)`, hitap tutarsızlıkları ve sayfa geçişi bölünmeleri |
| `V1 (V1.0.0)` | [#17](https://github.com/Baran3575/alya-reader/pull/17) | `2026-11-19` | Modüler İçe Aktarma CLI & Cilt 4–12 Okuyucu | Yalnızca Cilt 4/4.5 ve kopya `scripts45/` betikleriyle sınırlı yapının; 5 farklı kaynak formatındaki 11 cildi (`4`–`12`), parça bazlı LLM çevirisini ve statik GitHub Pages dağıtımını destekleyememesi |
| `V1 (V1.0.0)` | [#10](https://github.com/Baran3575/alya-reader/pull/10) | `2026-11-19` | Güvenli `{…}` Rusça Diyalog Render & Ayraç QC | Sözlü `{…}` Rusça diyalogların `innerHTML` (XSS) riski olmadan `(…)` iç monologlardan ayrı, romanize ipuçlu italik DOM olarak çizilmesi ve sızan `「…」`/Kiril/bozuk ayraçların temizlenmesi ihtiyacı |
| `V1 (V1.0.0)` | [#4](https://github.com/Baran3575/alya-reader/pull/4) | `2026-11-18` | Birleşik QC CLI, Yama Doğrulama & CI Matrisi | Elle yapılan çeviri/yama düzenlemelerinde CI regresyon kapısının bulunmaması ve ASCII `\b` sınırlarının Türkçe karakterlerde (`ı`, `ş`) yanlış pozitif hata üretmesi |

---

## V1.0.1

> **Sürüm Kapsamı:** `PR #32` – `PR #39` (8 birleştirilmiş PR · `2026-12-05` – `2026-12-06`)  
> **V1 (`V1.0.0`)** yayınının ardından kanonik külliyatı tek kaynakta birleştiren, `npm test` akışını tamamen salt okunur hale getiren, 11 cildin tamamında açılış/sahne illüstrasyonlarını kurtarıp PDF piksel korelasyonuyla hizalayan, `{…}` Rusça fısıltıları ve birleşik tırnakları onaran, deterministik ligatür ve anlamsal/kutupluluk kapılarını devreye alan, yerel MT trigram çözücüsünü düzelten ve son OCR/dipnot/doxxing/kalk kirlenmelerini temizleyen bakım ve kalite sertleştirme sürümüdür.

### [PR #39](https://github.com/Baran3575/alya-reader/pull/39) — *fix(corpus,qc): külliyat kirlenmesini temizle, kalıp hatalarını onar ve QC kapılarını sıkılaştır*
- **Sürüm:** `V1.0.1` · **Birleştirilme Tarihi:** `2026-12-06` · **Birleştirme Commit’i:** `393c10c`

#### Neden Yapıldı? (Sebep / Kök Neden)
11 cildin (`4`, `4.5`, `5`–`12`, `9.5` dahil) uçtan uca denetiminde önceki içe aktarma ve çeviri katmanlarından sızan üç külliyat ve kalite kapısı açığı saptandı:
1. **Cilt 9.5 Tesseract OCR gürültüsü, bozuk sahne ayraçları ve `[1]:`–`[4]:` dipnot sızıntıları:** İngilizce Tesseract OCR (`-l eng --psm 6`) çıktılarından kalan satır içi çizim/kenarlık gürültüleri (`MMLC SSSS~`, `HEMERE TIS SSSSS`), bozuk OCR satırları yüzünden `Biz iyiyiz` olarak yanlış çevrilmiş sahne ayraçları, rakam-harf karışmaları (`S0`, `0!`, `?2`, `£`, `|`), bozuk Rusça fısıltı ayraçları ve `[1]:`–`[4]:` çevirmen dipnot işaretleri (`Rentsuku4`, `wariza pose!`, `Shimesaba!`, `incident (4)`) `data95/source.json` ile `data95/paragraphs_final.json` içinde kalmıştı.
2. **`data45/source.json` NaCl fan-kredi / doxxing sayfaları ve eksik kaynak reklam kapısı:** Cilt 6, 7, 8, 9 ve 10’daki fan-kredi sayfaları temizlenmişken `data45/source.json` `s.7` ve `s.347` üzerinde NaCl fan-çeviri/doxxing kredi metinleri duruyordu; ayrıca `scripts/qc/en_ads.js` içinde `doxx` tespiti bulunmuyor ve `scripts/qc/cli.js` üzerinde kaynak metin fan-kredi/reklam sızıntılarını sıfır toleransla engelleyen bir kapı çalışmıyordu.
3. **11 ciltte İngilizce eşsesli/deyimsel kalıp çevirileri (calque) ve QC kör noktaları:** Külliyat genelinde bağlamdan kopuk kelime kelime çeviriler (*soft serve* → `yumuşak servis`, *wind ensemble* → `rüzgâr topluluğu` / `rüzgâr grubu`, *hit the nail on the head* → `çiviyi tam kafasına vurmak`, `Film çekmek`, `Bahşiş için teşekkürler`, `Japon savaş hayranı`, `cop`, tek kelimelik *Right.* → `Sağ.` vb.) yer alıyordu. Bunun yanında `caps.js` içindeki `ACR` beyaz listesi (`'MMLC'`, `'NM'`, `'ASK'`, `'FTL'`) OCR büyük harf çöplerini maskeliyor, `naturalize.js` (`notes()`) ile `verify.js` (`TN_RE`) yalnızca `(TN: ...)` biçimini yakalayıp `[1]:`–`[9]:` dipnotlarını kaçırıyordu. PR #33 ile gölge `data/quality/` katmanı kaldırıldığından tüm düzeltmelerin doğrudan kanonik külliyata ve `scripts/tn_notes.json` dosyasına işlenmesi gerekiyordu.

#### Neler Değişti? (Özet)
- **Cilt 9.5 OCR/dipnot temizliği ve 12 nesnel `ÇN:` notu (`data95/source.json`, `data95/paragraphs_final.json`, `scripts/tn_notes.json`):** OCR sembol/kenarlık gürültüleri (`MMLC SSSS~`, `HEMERE TIS SSSSS` vb.), rakam-harf karışmaları ve bozuk fısıltı ayraçları temizlendi; `Biz iyiyiz` sahne ayraçları `⋆⋅☆⋅⋆` ile onarıldı; sızan `[1]:`–`[4]:` dipnotları ayıklanarak Japonca kelime oyunlarını ve kültürel göndermeleri açıklayan 12 nesnel `ÇN:` notu (`s.13, 25, 27, 35, 38, 77, 89, 96, 105, 132, 134, 151`) `scripts/tn_notes.json` üzerinden eklendi.
- **6 fan-kredi cildinde tam boş künye garantisi (`data45/source.json`):** `s.7` ve `s.347` üzerindeki NaCl fan-kredi/doxxing metinleri temizlenerek fan-kredi barındıran 6 cildin tamamında (`4.5, 6, 7, 8, 9, 10`) künye sayfalarının hem `Çeviri` hem `Orijinal` görünümde boş dönmesi sağlandı.
- **11 ciltte eşsesli ve deyimsel kalıp onarımları (`data*/paragraphs_final.json`):** Sayfa ve paragraf hizalaması korunarak birebir İngilizce kalklar doğal edebî Türkçeye dönüştürüldü (`yumuşak servis` → `külah dondurma`, `rüzgâr topluluğu` → `üflemeli çalgılar topluluğu`, `çiviyi tam kafasına vurmak` → `tam üstüne basmak`, `Film çekmek` → `Hadi canım`, `Bahşiş için teşekkürler` → `Tüyo için sağ ol`, `Kedi Cafe` → `Kedi Kafe`, `Sağ.` → `Pekâlâ.` / `Doğru.` / `Tamam.` vb.; `Dere`, `Tsundere`, `Otaku`, `Senpai`, `Sensei`, `Onii-chan`, `Animate` özel terimleri ve `{…}` fısıltıları korundu).
- **Sıkılaştırılmış QC kapıları ve paket güncellemesi (`caps.js`, `naturalize.js`, `verify.js`, `en_ads.js`, `cli.js`, `public/bundle.js`, `public/sw.js`):** `caps.js` `ACR` listesinden `'MMLC'`, `'NM'`, `'ASK'` ve `'FTL'` çıkarıldı; `naturalize.notes()` ile `verify.TN_RE` `[1]:`–`[9]:` dipnotlarını yakalayacak şekilde genişletildi; `en_ads.js` içine `doxx` deseni ve `scanSourceAds()` eklenerek `cli.js` sıfır tolerans kapılarına bağlandı; `docs/quality-review.md`, `data/qc_baseline.json` ve statik okuyucu paketleri yenilendi.

---

### [PR #38](https://github.com/Baran3575/alya-reader/pull/38) — *Fix MT trigram decoder, whisper braces, holdout isolation, and async /api/mt preload*
- **Sürüm:** `V1.0.1` · **Birleştirilme Tarihi:** `2026-12-06` · **Birleştirme Commit’i:** `8a66a58`

#### Neden Yapıldı? (Sebep / Kök Neden)
Yerel ifade tabanlı makine çevirisi modülünde (`mt/`) ve `/api/mt` sunucu uç noktasında çeviri kalitesini, `{…}` Rusça fısıltı bütünlüğünü ve değerlendirme doğruluğunu bozan dört teknik hata bulunuyordu:
1. **Ters trigram bağlam sırası, ilk kelime cezası ve kekeleme tekrarı (`mt/translate.js`):** Hüzme arama (beam search) çözücüsü trigram dil modeli sorgusunda önceki iki kelimeyi kronolojik `(l2, l1, w)` (`w_{i-2}, w_{i-1}, w_i`) yerine ters `(l1, l2, w)` sırasıyla iletiyor; ilk kelimeyi (`l1 = '<s>'`, `l2 = ''`) doğrudan unigram olasılığıyla puanlamak yerine `-0.6` trigram geri çekilme (backoff) cezasına sokuyor ve sık geçen işlev kelimelerinin yan yana veya cümle içinde tekrarlanmasını bastıracak bir ceza mekanizması içermiyordu.
2. **`{…}` Rusça fısıltı süslü parantezlerinin kelimelere yapışması (`mt/tokenize.js`, `mt/model.json`):** `PUNCT` kümesinde `{` ve `}` karakterleri yer almadığından `tokenize()` süslü parantezleri ayırmıyor, `mt/model.json` içindeki unigram/trigram ve ifade tablolarına parantezli dizgeler karışıyor ve bilinmeyen Rusça/Kiril fısıltı kelimeleri (`{Spasibo}`, `{Спасибо, милая}` vb.) çözümlenirken yetim `{` veya `}` parantezleri kalabiliyordu.
3. **Holdout değerlendirme sızıntısı (`mt/eval.js`, `mt/translate.js`):** `loadModel()` aktif dosya yolunu izlemediği için `ALYA_MT_MODEL` ortam değişkeni `mt/model.holdout.json` olarak değiştirildiğinde önbellekteki tam modeli kullanmaya devam edebiliyor ve holdout değerlendirmesini sızdırıyordu.
4. **Senkron `/api/mt` model yüklemesi (`server.js`):** Büyük `mt/model.json` dosyası sunucu açılışında asenkron ısıtılmak yerine `/api/mt` isteği sırasında senkron okunuyor ve model dosyası eksik olduğunda temiz bir HTTP `500` JSON yanıtı döndürme koruması bulunmuyordu.

#### Neler Değişti? (Özet)
- **Kronolojik trigram puanlama ve tekrar cezaları (`mt/translate.js`):** Hüzme başlangıç durumu `mt/train.js` ile uyumlu `{ pos: 0, out: [], score: 0, l1: '<s>', l2: '' }` olarak düzeltildi; ilk kelime geri çekilme cezası olmadan doğrudan `Math.log10(lm.uni[w])` ile puanlandı, trigram sorgusu kronolojik `(l2, l1, w)` sırasına çevrildi ve bitişik kekeleme (`w === l1`) ile cümle içi önceki geçiş (`b.out`) cezaları eklendi.
- **İzole `{` / `}` ayrıştırması ve yeniden eğitilmiş `mt/model.json` (`mt/tokenize.js`, `mt/translate.js`, `mt/model.json`):** `{` ve `}` ayraçları `PUNCT` içine eklenip `mt/model.json` yeniden eğitilerek modeldeki süslü parantez kirliliği tamamen sıfırlandı; dengeli `{…}` Rusça fısıltılarını ve bilinmeyen parantez içi kelimeleri yetim parantez bırakmadan koruyan `keepBalancedBraces` mantığı eklendi.
- **Yol duyarlı `ALYA_MT_MODEL` izolasyonu, asenkron `warmModel()` ve test paketi (`mt/eval.js`, `server.js`, `test/mt-decoder.test.js`, `package.json`):** `ALYA_MT_MODEL` değiştiğinde modeli yeniden yükleyen yol izlemesiyle `mt/eval.js` holdout izolasyonu sağlandı; paylaşımlı uçuş içi söz (`WARM_PROMISE`) kullanan asenkron `warmModel()` ile `server.js` açılışında ön yükleme ve eksik modelde HTTP `500` JSON yanıtı eklendi; `test/mt-decoder.test.js` yazılıp `npm test` ve `npm run test:suite` kapsamına alındı.

---

### [PR #37](https://github.com/Baran3575/alya-reader/pull/37) — *Enforce deterministic semantic gates with curated corpus repairs*
- **Sürüm:** `V1.0.1` · **Birleştirilme Tarihi:** `2026-12-06` · **Birleştirme Commit’i:** `429a40b`

#### Neden Yapıldı? (Sebep / Kök Neden)
Cilt 4–12 kaynak ve çeviri metinlerinin anlamsal doğrulamasında üç sistematik hata kaynağı tespit edildi:
1. **Cilt 7–10 `source.json` dosyalarında kalan 54 kopuk PDF `f`-ligatür sayfası:** PR #20 yalnızca Cilt 7’deki 8 `ff`/`ffi` ligatür sayfasını düzeltmişti; ancak `data7`–`data10` kaynak metinlerinde düşmüş `f` ve bölünmüş kök ligatürleri (`Take of .` → `Take off.`, `falling of` → `falling off`, `*Snif *` → `*Sniff*`, `Pf t!?` → `Pfft!?`, `stuf .` → `stuff.` vb.) barındıran 54 sayfa daha vardı ve `fliphtml5.js` içe aktarma sırasında ligatür onarımını otomatik uygulamıyordu.
2. **Alaycı ret kalıplarında kutupluluk tersinmesi ve birebir kalklar:** İngilizcedeki alaycı ret ifadeleri (`Like hell`, `No way in hell`, `my ass`, tek başına `As if`), `quote unquote` (`sözüm ona`), `barely ... when` ve `much less` yapıları bazı paragraflarda olumlu yargıya dönüşerek veya kelime kelime (`Cehennem gibi`, `Cehennemde olamaz`, `alıntı`, sızan `*nif*`) çevrilerek cümlenin anlamını tersine çevirmişti; üstelik `scripts/qc/argo.js` içindeki `TR_STRONG` listesi `'cehennem'` kelimesini geçerli sertlik karşılığı saydığı için bu hatalı kalkları yakalayamıyordu.
3. **Deterministik anlamsal QC kapısı ve LLM istem kurallarının eksikliği:** `scripts/qc/audit_meaning.js` 11 cildin tamamını salt okunur denetleyen bir CI kapısı olarak bağlı değildi ve `scripts/translate_llm.js` istemlerinde gizli özne (pro-drop) netliği, `-an/-en` sıfat-fiil bağlanması, `the former / the latter` çözümü ve iki karakterli paragraflarda `kendi` dönüşlülük zamiri için açık kurallar yer almıyordu.

#### Neler Değişti? (Özet)
- **54 sayfalık PDF `f`-ligatür onarımı ve FlipHTML5 entegrasyonu (`scripts/fix_en_ocr.js`, `scripts/ingest/adapters/fliphtml5.js`, `data7`–`data10` `source.json`):** Geçerli tek `f` kelimelerine (`of`, `if`, `brief`, `relief`, `of ...`) ve salt okunur `data` / `data45` dosyalarına dokunulmadan `data7` (6), `data8` (19), `data9` (12) ve `data10` (17) içindeki 54 kopuk ligatür sayfası onarıldı; `fixLigatures` doğrudan `cleanFlipPageText` içine bağlandı.
- **Salt okunur ligatür ve anlamsal/kutupluluk QC kapıları (`en_quality.js`, `audit_meaning.js`, `argo.js`, `cli.js`, `package.json`):** `en_quality.js` içine salt okunur kopuk ligatür tespiti (`hasBrokenLigature`, `findSourceLigatureViolations`) eklenerek `cli.js --strict` kapısına bağlandı; `audit_meaning.js --check` 11 ciltlik salt okunur anlamsal/kutupluluk kapısına dönüştürülüp (`Like hell`, `No way in hell`, `quote unquote`, `barely ... when`, `much less`, `*nif*`) `npm test` ve `cli.js` içine entegre edildi; `argo.js` içinden `'cehennem'` çıkarılarak alaycı `hell` retlerindeki birebir `cehennem` kalkları reddedildi.
- **Güçlendirilmiş LLM istemleri ve 59 seçilmiş edebî onarım (`scripts/translate_llm.js`, `data5`–`data12` `paragraphs_final.json`):** `buildLlmMessages` ve `buildLlmEditMessages` istemlerine kutupluluk, `sözüm ona`, özne netliği ve `kendi` dönüşlülük kuralları eklendi; Cilt 5–12 genelinde 59 paragraf kaynak doğrulamalı edebî Türkçeyle (`quality.js` ceza puanı `0`) yeniden yazılıp `data/qc_baseline.json` ve statik paketler yenilendi.

---

### [PR #36](https://github.com/Baran3575/alya-reader/pull/36) — *fix: targeted corpus repair and calibrated fidelity gates*
- **Sürüm:** `V1.0.1` · **Birleştirilme Tarihi:** `2026-12-05` · **Birleştirme Commit’i:** `e5a9e82`

#### Neden Yapıldı? (Sebep / Kök Neden)
Cilt 4–12 külliyatında ve çeviri/sadakat boru hattında diyalog ile `{…}` Rusça fısıltı bütünlüğünü etkileyen üç kök neden belirlendi:
1. **Çok cümleli paragraf budanması ve sessiz boş yuva silinmesi (`scripts/translate_llm.js`):** `googleBatchTranslate` çok cümleli paragraflarda dönen cümle dizisinin yalnızca ilk elemanını (`d[0]`) birleştirip sonraki cümleleri düşürebiliyor (`data6 s.102`, `s.104`); `translateVolume` içindeki `.filter(Boolean)` adımı ise boş dönen çeviri yuvalarını hata fırlatmak yerine sessizce silerek sayfa içi paragraf hizasını kaydırabiliyordu.
2. **Düşen/parantezsiz `{…}` Rusça fısıltılar ve bozuk birleşik (unison) tırnaklar:** `naturalize.js` içindeki `notes()` temizliği ile `fix_delim_junk.js` gürültü kontrolü `{…}` Rusça fısıltılarını korumasız işleyebiliyor; külliyatta bazı Rusça fısıltılar düşmüş veya süslü parantezsiz kalmış (`data95 s.76` `{Sapık.}`, `data8 s.212` `{Senin sayende, Alya.}`, `data8 s.102` `{Seni seviyorum.}`, `data45 s.279` `{onlara dokunabilirsin}`) ve birden çok karakterin aynı anda konuştuğu `““…””` / `"""..."""` birleşik (unison) tırnaklar `balanceCurlyQuotes` içinde yanlış eşleşerek bölünmüş tırnak kusurları üretmişti.
3. **Sadakat (`scripts/qc/fidelity.js`) ölçümündeki kör noktalar ve Türkçe oran sapmaları:** `cleanLines` 4 kelimeden kısa diyalog ve `{…}` fısıltı satırlarını atladığı için eksik kısa replikleri gizleyebiliyor ve `ratio === 0` durumu falsy kontrolünden kaçabiliyordu; öte yandan yazıyla yazılmış Türkçe sayılar (`0..9999`, `yarım saat`) ve 24 saatlik saat gösterimleri (`4:30 p.m.` → `16.30`) ile Türkçe sondan eklemeli kelime oranları yanlış pozitif uyarı üretebiliyordu.

#### Neler Değişti? (Özet)
- **Çeviri ve son işleme hattı korumaları (`translate_llm.js`, `merge.js`, `naturalize.js`, `fix_delim_junk.js`, `fix_para_split.js`, `fix_style.js`):** `googleBatchTranslate` tüm çevrilmiş cümle parçalarını birleştirecek şekilde düzeltildi; sessiz `.filter(Boolean)` yerine tek yeniden denemeli ve sayfa/paragraf indeksini açıkça raporlayan `resolveEmptyTranslationSlots` eklendi; `merge.js` içine ayrı konuşmacı turlarını bozmadan birleşik tırnakları tekilleştiren `collapseUnisonQuotes` eklendi ve `naturalize.js` / `fix_delim_junk.js` içinde `{…}` Rusça fısıltıları yer tutucularla korundu.
- **Hedefli külliyat onarımları (`data*/paragraphs_final.json`, `data/handfix_delim.json`, `bilingual.json`):** PR #35 görsel sayfa hizalamaları korunarak düşen/parantezsiz Rusça fısıltılar (`data95 s.76`, `data8 s.102` ve `s.212`, `data45 s.279`), Cilt 4–12 genelindeki birleşik/bölünmüş tırnaklar, `data6 s.102/104` kesik cümle sonları ve eksik konuşmacı özneleri (`Yuki`) onarıldı; `bilingual.json` dosyaları ve statik okuyucu paketleri yenilendi.
- **Kalibre edilmiş sıfır toleranslı sadakat kapıları (`scripts/qc/fidelity.js`, `test/fidelity.test.js`):** `<4` kelimelik diyalog ve `{…}` satırları korunarak `enDlg > trDlg`, `enRu > trRu` ve `ratio === 0` durumları sıfır toleranslı hata haline getirildi; Türkçe sayı/saat eşleştiricisi (`hasTurkishNumberMatch`) ve sondan eklemeli kelime oranı bantları kalibre edilerek 11 ciltte `100.0` sadakat ortalaması doğrulandı.

---

### [PR #35](https://github.com/Baran3575/alya-reader/pull/35) — *fix(illustrations): tüm ciltlerde (Cilt 4–12) eksik/kayan başlangıç ve sahne görsellerini düzelt*
- **Sürüm:** `V1.0.1` · **Birleştirilme Tarihi:** `2026-12-05` · **Birleştirme Commit’i:** `cf6e64e`

#### Neden Yapıldı? (Sebep / Kök Neden)
PR #34 ile Cilt 4 ve Cilt 4.5’in sığ klon görsel akışı kurtarıldıktan sonra tüm 11 cildin (`Cilt 4–12`) uçtan uca görsel ve PDF tarama karşılaştırmasında ilk içe aktarma (`3f8fee0`) ve kısmi PR #21 hizalamasından (`c95cef6`) kalan üç grup görsel hatası saptandı:
1. **Yanlış cilt açılış görselleri (Cilt 5) ve silinen renkli iç kapak (Cilt 7):** `public/pages5/001..004.webp` dosyalarına gerçek Cilt 5 çizimleri yerine yanlışlıkla **Cilt 3’ün kapağı ve kuchi-e görselleri** (`coverCorr = 0.258`) yazılmış; Cilt 7’de ise `align_illustrations.js` içindeki gevşek `cover_dups >= 0.56` eşiği Masha’nın Rusça renkli iç kapak görselini (`002.webp`) kapak tekrarı sanarak silmişti.
2. **Kayan/kayıp açılış ve bölüm içi sahne görselleri (Cilt 8, 9, 10, 11):** Cilt 8’de düz metin sayfası (`003.webp`) açılışa girip Chibi Nonoa içindekiler görseli 1. Bölüm içine (`017.webp`) kaymış ve 2 görsel yuvası eksik kalmıştı; Cilt 9’da 1. Bölüm sahne çizimi açılışa (`008.webp`) çekilip gövde görselleri birer bölüm kaymıştı; Cilt 10’da renkli kuchi-e `128.webp` gövdede asılı kalırken `s.131–249` arasındaki ikinci yarı sahne görselleri tamamen düşmüştü; Cilt 11’de ise `data11/scan_map.json` illüstrasyon sayfalarında gerçek çizim yerine bir önceki metin taramasını gösteriyordu.
3. **Cilt 4.5 metin taramaları, `data/sources.json` `404` yolları ve `#homeBtn` hedefi:** Cilt 4.5 çekirdeğindeki 3 kısa İngilizce metin taraması (`083, 155, 298`) `Çeviri` modunda `art: true` olarak gösteriliyor, `data/sources.json` `/pages/001.webp` ile `/pages45/001.webp` (`404`) yollarına işaret ediyor ve `#homeBtn` başlangıç görsellerini (`goChapter(0)`) atlayıp 1. Bölüm’e gidiyordu.

#### Neler Değişti? (Özet)
- **Cilt 5, 7, 8, 9, 10 ve 11 görsellerinin kurtarılması ve hizalanması (`public/pages*`, `data*`, `scripts/tn_notes.json`):** Cilt 5’teki yanlış Cilt 3 görselleri gerçek Cilt 5 kapağı, Rusça iç kapak, renkli kuchi-e’ler ve Chibi TOC (`001..006.webp`, `coverCorr = 0.967`) ile değiştirilip gövde ve `tn_notes.json` anahtarları `+2` hizalandı; Cilt 7’de Masha’nın Rusça iç kapağı (`002.webp`) geri yüklendi; Cilt 8, 9 ve 10’daki tüm açılış ve bölüm içi sahne görselleri PDF taramalarıyla birebir hizalandı ve `data11/scan_map.json` gerçek PDF çizim sayfalarına güncellendi.
- **Cilt 4 / 4.5 tarama ayrımı ve arayüz düzeltmeleri (`scripts/lib/art_seed.js`, `public/app.js`, `data/sources.json`):** `SEED_TEXT_ONLY_SCAN_PAGES` ile Cilt 4.5 `083, 155, 298` taramaları `Orijinal` modda korunurken `Çeviri` modundan çıkarıldı; `#homeBtn` `goChapter(0)` ve `data/sources.json` yerel tarama bağlantıları `004.webp` olarak düzeltildi.
- **Ön/gövde görsel alt sınırları ve PDF piksel korelasyonu kapıları (`scripts/align_illustrations.js`, `scripts/qc/cli.js`, `test/*`):** `cover_dups` eşiği `>= 0.85` olarak sıkılaştırıldı; 11 cildin tamamı için `MIN_VOLUME_FRONT_ILLUSTRATIONS` ve `MIN_VOLUME_BODY_ILLUSTRATIONS` kapıları ile PDF taramalı 7 ciltte kapak (`coverCorr >= 0.80`) ve 76 gövde sahne görseli (`winBestCorr >= 0.92`) piksel korelasyonu testleri eklendi.

---

### [PR #34](https://github.com/Baran3575/alya-reader/pull/34) — *fix(illustrations): tüm ciltlerde (Cilt 4–12) eksik/kayan başlangıç ve sahne görsellerini düzelt*
- **Sürüm:** `V1.0.1` · **Birleştirilme Tarihi:** `2026-12-05` · **Birleştirme Commit’i:** `b65e4c8`

#### Neden Yapıldı? (Sebep / Kök Neden)
PR #31’de Service Worker önbellek sürümünün yenilenmesi ve PR #33’te `pretest` paket üretiminin kaldırılmasının ardından Cilt 4 ve Cilt 4.5 illüstrasyonlarının canlı GitHub Pages dağıtımında ve temiz klonlardaki yerel sunucuda `404` döndüğü belirlendi:
1. **Sığ GitHub Actions klonlarında (`fetch-depth: 1`) `git log` bağımlılığı:** PR #21 birleştirmesi sırasında `scripts/build_bundle.js` içinde takipli `art_seed_v4_45.json.gz` çekirdeği devre dışı kalıp yalnızca `git log -- public/bundle-art.js` geçmiş taramasına güvenilmişti. `.github/workflows/deploy-pages.yml` varsayılan sığ klon (`fetch-depth: 1`) kullandığı için CI derlemesinde Cilt 4 ve 4.5 görselleri `0` üretiliyor; `public/books/` üretilmemiş taze klonlarda `node server.js` de bu görselleri sunamıyordu.
2. **`scripts/build_site.js` doğrulama kör noktası:** Statik site derleyicisi `dist/pages/*.webp` ve `dist/pages45/*.webp` dosyalarını somut olarak diske yazmıyor ve görsel doğrulama döngüsünde `k !== '4' && k !== '4.5'` istisnasıyla Cilt 4 ve 4.5’i tamamen atladığı için eksik görselli derlemeleri başarılı kabul ediyordu.

#### Neler Değişti? (Özet)
- **Kanonik görsel çekirdeği (`scripts/lib/art_seed.js`, `scripts/build_bundle.js`, `server.js`):** Takipli `art_seed_v4_45.json.gz` arşivini yükleyen `scripts/lib/art_seed.js` oluşturularak `git log` geçmişine olan bağımlılık kaldırıldı; hem `fetch-depth: 1` sığ CI klonlarında hem de yerel `server.js` sunucusunda Cilt 4 ve 4.5 illüstrasyonlarının doğrudan sunulması sağlandı.
- **Somut statik WebP üretimi ve kör noktasız doğrulama (`scripts/build_site.js`, `scripts/qc/cli.js`, `.github/workflows/deploy-pages.yml`):** `dist/books/art-4.json` ve `art-4.5.json` yanında `dist/pages/*.webp` ve `dist/pages45/*.webp` dosyaları üretildi; `build_site.js` içindeki `k !== '4' && k !== '4.5'` muafiyeti kaldırıldı ve `qc/cli.js` ile `deploy-pages.yml` içine RIFF/WEBP görsel bütünlüğü kapıları ve `--depth=1` sığ klon testleri eklendi.

---

### [PR #33](https://github.com/Baran3575/alya-reader/pull/33) — *Unify canonical corpus, retire data/quality overrides, and make QC gates read-only*
- **Sürüm:** `V1.0.1` · **Birleştirilme Tarihi:** `2026-12-05` · **Birleştirme Commit’i:** `97d0f54`

#### Neden Yapıldı? (Sebep / Kök Neden)
Depodaki çeviri verisi yönetimi ve test/CI boru hattında veri tutarlılığını zorlaştıran üç mimari borç bulunuyordu:
1. **Çift başlı (`split-brain`) `data/quality/v*.json` gölge katmanı:** Cilt 4, 4.5, 5, 6, 7, 9 ve 9.5’teki 327 sayfa hem `data*/paragraphs_final.json` hem de `data/quality/v*.json` altında tutuluyor; `pretest` sırasında çalışan `fix_quality.js` gölge dosyaları kanonik külliyatın üzerine yazarak doğrudan `paragraphs_final.json` üzerinde yapılan düzeltmeleri ezebiliyor ve `ÇN:` dipnotlarında senkron kaymasına yol açabiliyordu.
2. **Dosya değiştiren `npm test` ve `public/books/` bağımlılığı:** `package.json` içindeki `pretest` kancası her test çalışmasında `fix_quality.js`, `insert_notes.js` ve `build_bundle.js` betiklerini tetikleyerek takip edilen dosyaları değiştiriyor; ayrıca `scripts/qc/chapters.js` bölüm çözümü için gitignore altındaki `public/books/v*.json` dosyalarına bağımlı olduğundan temiz klonlarda bölüm bazlı QC araçları (`deep.js`, `chapter.js`, `argo.js --bolum` vb.) gerçek bölümleri çözemiyordu.
3. **Eski sayfa sınırı tırnak istisnaları ve CI kaynak kilidi eksikleri:** `scripts/qc/cli.js` içindeki `KNOWN_PAGE_SPLIT_QUOTES` listesinde daha önce onarılmış 41 eski istisna hâlâ denetim dışı tutuluyor ve tüm CI iş akışlarında 11 `data*/source.json` dosyasının salt okunur kilidi ile `insert_notes.js --check` kontrolü tek tip olarak uygulanmıyordu.

#### Neler Değişti? (Özet)
- **Tek kanonik külliyat (`data*/paragraphs_final.json`) ve gölge katmanın emekliliği:** 327 sayfanın ve tüm `scripts/tn_notes.json` dipnotlarının %100 eşitliği doğrulandıktan sonra `data/quality/v*.json` dosyaları, `scripts/fix_quality.js` ve `scripts/apply_tn_notes.js` kaldırıldı; tüm son işleme ve yama betikleri doğrudan kanonik `data*/paragraphs_final.json` dosyalarıyla çalışacak şekilde birleştirildi.
- **Salt okunur `npm test`, `insert_notes.js --check` ve sıfırlanmış tırnak muafiyetleri (`package.json`, `scripts/insert_notes.js`, `scripts/qc/cli.js`):** `pretest` kancası kaldırılarak `npm test` tamamen salt okunur hale getirildi; eksik `ÇN:` dipnotlarında `1` ile çıkan `insert_notes.js --check` kapısı eklendi ve `KNOWN_PAGE_SPLIT_QUOTES` içindeki 41 eski istisnanın tamamı temizlendi.
- **`public/books/` gerektirmeyen bölüm çözümü ve CI kaynak kilidi (`scripts/qc/chapters.js`, `.github/workflows/*.yml`):** `chaptersOf` fonksiyonuna `buildBook` (`server.js`) ve `VOLUMES` yedeği eklenerek temiz klonlarda 147 bölümün tamamının çözülmesi ve geçersiz `--bolum` filtrelerinin `1` koduyla çıkması sağlandı; `qc.yml`, `qc-matrix.yml` ve `deploy-pages.yml` içinde 11 `data*/source.json` dosyası `chmod 444` + `git diff --exit-code` ile kilitlendi.

---

### [PR #32](https://github.com/Baran3575/alya-reader/pull/32) — *docs: birleştirilen PR'ların kök nedenlerini açıklayan CHANGELOG.md ekle*
- **Sürüm:** `V1.0.1` · **Birleştirilme Tarihi:** `2026-12-05` · **Birleştirme Commit’i:** `65f8597`

#### Neden Yapıldı? (Sebep / Kök Neden)
İlk kurulumdan PR #31’e kadar birleştirilen 12 Pull Request (`#4`–`#31`) boyunca birleşik QC altyapısı, güvenli `{…}` Rusça diyalog DOM bileşeni, 11 ciltlik içe aktarma/çeviri hattı, piksel korelasyonlu illüstrasyon hizalaması, *Roshidere* terminolojisi, çift dilli LLM düzeltme hattı, durumlu kaynak ayrıştırma ve önbellek geçersiz kılma gibi birbirini doğrudan tetikleyen pek çok mühendislik ve çeviri kararı alınmıştı; ancak depoda bu değişikliklerin *neden* yapıldığını ve ardışık PR’lar arasındaki kök neden-sonuç zincirini açıklayan merkezi bir Türkçe değişiklik günlüğü bulunmuyordu.

#### Neler Değişti? (Özet)
- **Kök neden odaklı Türkçe `CHANGELOG.md` ve `README.md` bağlantısı:** İlk sürümü (**V1 / `V1.0.0`**) oluşturan 12 birleştirilmiş PR’ı (`#31` → `#4`) ters kronolojik `Hızlı Bakış` tablosu ve her PR için ayrıntılı `Neden Yapıldı? (Sebep / Kök Neden)` ile `Neler Değişti? (Özet)` alt başlıklarıyla belgeleyen `CHANGELOG.md` eklendi (`Dere`, `Rus Dere`, `Tsundere`, `Yandere`, `Roshidere`, `Otaku`, `Senpai`, `Sensei`, `Onii-chan`, `Slit-Paisen`, `Animate` özel terimleri çevrilmeden korunarak) ve `README.md` girişinden referans verildi.

---

## V1 (`V1.0.0`)

> **Sürüm Kapsamı:** `PR #4` – `PR #31` (12 birleştirilmiş PR · `2026-11-18` – `2026-12-05`)  
> Okuyucunun birleşik kalite kapısı (QC CLI) ve CI matrisi, XSS güvenli `{…}` Rusça diyalog DOM mimarisi, 5 farklı kaynak formatından 11 cildi (`Cilt 4–12`) birleştiren modüler içe aktarma ve LLM çeviri hattı, *Roshidere* terminoloji ve bölüm başlığı standardizasyonu, çift dilli edebî düzeltme, komşu sayfa duyarlı durumlu ayrıştırma ve içerik adresli önbellek/ayna altyapısını kuran ana sürümdür.

### [PR #31](https://github.com/Baran3575/alya-reader/pull/31) — *fix: invalidate stale reader caches and restore Original mode source mirrors*
- **Birleştirilme Tarihi:** `2026-12-05`

#### Neden Yapıldı? (Sebep / Kök Neden)
PR #27–#30 arasındaki yoğun metin, paragraf hizalama ve ayrıştırıcı onarımlarının ardından okuyucuda güncellenen verilerin kullanıcıya ulaşmasını engelleyen üç dağıtım/önbellek sorunu ortaya çıktı:
1. **Bayat istemci ve sunucu önbellekleri:** `scripts/build_bundle.js` içindeki `ALYA_BUNDLE_VERSION` hesaplaması paragraf metinlerinin içerik özetlerini kapsamıyor, `public/sw.js` içindeki sabit önbellek sürümü (`VERSION`) derleme sırasında yenilenmiyor ve `/bundle.js`, `/bundle-art.js` ile `/api/book` istekleri `cacheFirst` stratejisiyle eski önbellekten dönüyordu. Ayrıca `server.js` bellekte tuttuğu `BOOKS` nesnesini alt dosyalar (`paragraphs_final.json`, `source.json`, `chapters.json`, `scan_map.json`, `data/sources.json`) değiştiğinde yenilemiyor; Service Worker ise çevrimdışı hata durumunda JSON/JS isteklerine yanlışlıkla `./index.html` döndürüyordu.
2. **Orijinal mod kaynak aynalarının kaybolması:** `scripts/build_bundle.js`, `buildBook(...)` çağrısına `sources: cfg.sources` alanını iletmediği için üretilen `public/books/v<cilt>.json` paketlerinde `data/sources.json` içindeki 24 Orijinal görünüm aynası (FlipHTML5, Scribd, AnyFlip, Drive, SecreFTLs bağlantıları) düşüyor ve statik/paketli çalışmada Orijinal mod kaynak seçici bozuluyordu.
3. **Mükerrer statik cilt dosyaları:** `scripts/build_site.js`, `dist/books/v<cilt>.json` paketlerinin yanında hiç okunmayan öneksiz `dist/books/<cilt>.json` kopyalarını da üreterek statik dağıtım boyutunu ~7,65 MB şişiriyordu.

#### Neler Değişti? (Özet)
- **İçerik adresli sürümleme ve ayna onarımı (`scripts/build_bundle.js`):** `sources: cfg.sources` alanı `buildBook(...)` çağrısına aktarılarak 11 ciltteki 24 Orijinal mod aynası `public/books/v<cilt>.json` içinde korundu; tüm ciltlerin metin, bölüm, tarama haritası, kaynak ve illüstrasyon SHA-1 özetleri `window.ALYA_BUNDLE_VERSION` içine dahil edildi ve derlemede `public/sw.js` içindeki `VERSION = 'alya-<hash>'` otomatik damgalandı.
- **Ağ öncelikli (network-first) Service Worker (`public/sw.js`):** `/bundle.js`, `/bundle-art.js` ve `/api/book` `cacheFirst` listesinden çıkarılarak çevrimiçi istemcilerin her zaman taze veri çekip çevrimdışı önbelleği güncellemesi sağlandı; `./index.html` yedeği yalnızca gezinme (`req.mode === 'navigate'`) istekleriyle sınırlandırıldı.
- **Sunucu önbellek doğrulaması ve tekilleştirilmiş statik üretim (`server.js`, `scripts/build_site.js`):** `getBook(key)` içine dosya `mtimeMs`/boyut imzası kontrolü eklendi; `build_site.js` içindeki gereksiz `dist/books/<cilt>.json` kopyaları kaldırıldı ve `test/ingest-and-pipeline.test.js` kapsamına önbellek/ayna regresyon testleri eklendi.

---

### [PR #30](https://github.com/Baran3575/alya-reader/pull/30) — *Align neighbor pages, repair stateful source parsing, and enforce single-quote/paren QC*
- **Birleştirilme Tarihi:** `2026-12-05`

#### Neden Yapıldı? (Sebep / Kök Neden)
PR #28’de eklenen satır bazlı durumsuz (stateless) kaynak ayrıştırması ve tek sayfa odaklı paragraf hizalama mantığının Cilt 4–12 genelinde yol açtığı dört kenar durum / regresyon tespit edildi:
1. **Karma satır sonu ve açık blok bölünmeleri:** Hem `\n\n` paragraf ayrımlarını hem de tek `\n` satır sarmalarını bir arada barındıran FlipHTML5 sayfaları (`C5:159`, `C7:8`, `C7:10` vb.) tek bir paragrafa çökebiliyor; `⋆⋅☆⋅⋆` / `◇` sahne ayraçları bitişik diyaloğa yapışabiliyor (`C4:278`) ve açık `(…)` iç monologları ya da `“…”` konuşmalar satır sonu `...` / `…` sarmalarında yanlışlıkla ikiye bölünebiliyordu (`C4:273`, `C4.5:199`).
2. **Komşu sayfa devamlarının mükerrer eklenmesi ve salt okunur kaynak künyeleri:** Yalnızca tek sayfaya bakan hizalama (`alignParagraphsOnPage` / `backfillVolume`), zaten komşu sayfanın sonuna (`page - 1`) veya başına (`page + 1`) birleştirilmiş sayfa geçişi cümlelerini (ör. `C4.5 s.126[0]` cümlesinin `s.125[-1]` sonunda yer alması) eksik sanıp `page[0]` konumuna yeniden ekliyordu. Ayrıca salt okunur `data/source.json` ve `data45/source.json` içindeki künye sayfaları (`C4:3`, `C4.5:7`, `C4.5:347`) temizlenmeden okunduğunda sahte eksik paragraf uyarıları üretiyordu.
3. **Kesme işareti içeren iç tek tırnaklar (`‘…’`):** İçinde Türkçe ek veya İngilizce kısaltma kesmesi barındıran tek tırnaklı ifadeler (`‘N’fu~’yu`, `‘Hadi Yuki-san’ı görelim…’`, `’90’larda`, `’Sup`, `ol’`) tipografi onarımında bozuluyor; `scripts/qc/verify.js` içindeki açgözlü `INNER_SINGLE_QUOTE_RE` deseni ise cümlenin devamındaki başka bir kelimenin kesme işaretine kadar olan tırnaksız konuşmayı maskeleyebiliyordu.
4. **Çift dilli eşleme (`bilingual.json`) uyumu:** `scripts/merge.js`, `bilingual.json` dosyası bulunmayan Cilt 5–12’de sıfır olmayan kodla çıkabiliyor ve Cilt 4 / 4.5 `bilingual.json` dosyalarının tek satırlık sıkı JSON yapısını bozabiliyordu.

#### Neler Değişti? (Özet)
- **Durumlu kaynak paragraf ayrıştırma (`scripts/translate_llm.js`, `scripts/qc/en_ads.js`):** Önce `\n\n` bloklarını ayıran, açık `(…)`, `“…”` ve `{…}` derinliğini durumlu olarak izleyen ve `⋆⋅☆⋅⋆` / `◇+` sahne ayraçlarını bağımsız paragraf olarak çıkaran ayrıştırıcıya geçildi; `extractCleanSourceParagraphs` içine salt okunur kaynak dosyalarına dokunmadan filigran/`[n]:`/OCR filtresi eklendi.
- **Komşu sayfa duyarlı hizalama ve `2-to-2` eşleştirme (`scripts/translate_llm.js`, `scripts/qc/fidelity.js`):** Hizalama, tamamlama ve sadakat ölçümüne `page - 1` sonu ve `page + 1` başı kontrolü (`ÇN:` notlarını atlayarak) ile kaymalı `2-to-2` dinamik programlama eşleştirmesi (`scoreShiftedTwoByTwo`) eklendi.
- **Tek tırnak/parantez QC kapısı ve külliyat onarımları (`scripts/merge.js`, `scripts/qc/verify.js`, `scripts/qc/cli.js`, `data*/paragraphs_final.json`):** Kesme işareti duyarlı `stripInnerSingleQuotes` eklendi; Cilt 4 (`s.27–255`), Cilt 4.5 (`s.26–126`), `C4:273`, `C4:278`, `C11:87` ve Cilt 4–10 tek tırnak hataları onarıldı; `dengesiz parantez` ve `ters / dengesiz tek tırnak` sıfır tolerans (`ZERO_TOLERANCE`) kapsamına alındı, `KNOWN_PAGE_SPLIT_QUOTES` güncellendi ve `bilingual.json` tek satırlık senkronizasyonu korundu.

---

### [PR #29](https://github.com/Baran3575/alya-reader/pull/29) — *Strip multiline translator notes and tighten runtime garble/watermark filters*
- **Birleştirilme Tarihi:** `2026-12-05`

#### Neden Yapıldı? (Sebep / Kök Neden)
PR #28 (`1d62336`) ile `server.js` çalışma zamanına eklenen tek satır (`\n`) bazlı filtrelerin 11 ciltlik gerçek metin üzerinde aşırı agresif davrandığı üç noktada belirlendi:
1. **Satır içi ve çok satırlı `(TN:)` çevirmen notları:** `\n` bölmesinden sonra çalışan çapasız `(TN:)` filtresi, Cilt 4’te satır ortasında kısa `(TN: ...)` notu taşıyan **9 geçerli İngilizce düzyazı ve Kiril diyalog satırını** tamamen düşürüyor; buna karşılık çok satırlı, iç içe parantezli veya araya `Page \d+ Goldenagato` altbilgisi girmiş `(TN:)` bloklarının alt satırlara sarkan **47 yetim kuyruk satırını** (`Cilt 4`’te 30, `Cilt 4.5`’te 17) sayfada bırakıyordu.
2. **Sarmalanmış iç düşünceler ve kısa kelimeler:** `isRuntimeOcrGarbleParagraph()`, satır sarması yüzünden yalnızca kapanış parantezi barındıran **4 iç monolog satırını** (`C4 s.183`, `s.262`, `C4.5 s.215`, `C5 s.113`), `C4.5 s.69` üzerindeki sarmalanmış `"an"` kelimesini (`"of"`, `"as"`, `"Ve"` ile birlikte), `10 / 10` gibi kesir/oran ifadelerini, `+`/`=` sembollerini ve dengeli kaomojileri (`(^_^)`, `(>_<)`) OCR çöpü sanarak siliyordu; ayrıca sayfada `[n]:` dipnot tanımı bulunmasa bile metin içi `[n]` köşeli parantezlerini temizliyordu.
3. **Diyalog içi sahte filigran riski:** Tek bir kalıp eşleşmesiyle tüm sayfayı filigran sayan çapasız `PAGE_WATERMARK_RE` kontrolü, karakter konuşmaları içinde benzer kelimeler geçtiğinde diyalog satırlarını veya tüm sayfanın `en`/`tr` metnini silme riski taşıyordu.

#### Neler Değişti? (Özet)
- **Dengeli çok satırlı `(TN:)` tarayıcısı (`server.js`):** `\n` bölmesinden önce çalışan, önce `Goldenagato` altbilgilerini ayıklayıp iç içe ve sayfa geçişli `(TN:)` notlarını parantez derinliğiyle temizleyen `stripBalancedTranslatorNotes` eklendi (bölüm başlarında ve en fazla bir sayfa taşmasında derinlik sıfırlama korumasıyla). Cilt 4’teki 9 düzyazı/Kiril satırı geri kazanıldı ve 47 yetim `(TN:)` kuyruğu tamamen kaldırıldı.
- **Daraltılmış OCR çöpü ve sayfa bazlı `[n]:` eşleştirmesi (`server.js`):** Tek başına kapanış parantezi reddi ve `"an"`/`"of"`/`"as"`/`"Ve"` kısa kelime engeli kaldırılarak 4 iç düşünce satırı ile `C4.5 s.69` `"an"` satırı geri getirildi; satır içi `[n]` temizliği yalnızca o sayfada `[n]:` dipnot tanımı bulunduğunda (`collectPageFootnoteIds`) çalışacak şekilde sınırlandı; oranlar, matematiksel semboller ve dengeli kaomojiler korundu.
- **Çapalı/çok sinyalli filigran filtresi ve diyalog koruması (`server.js`, `test/ingest-and-pipeline.test.js`):** `isWatermarkPage()` için satır başı künye başlığı veya tırnak dışı en az iki ayrı filigran sinyali şartı getirildi; tırnak içi konuşmalar (`stripQuotedDialogueSpans`) muaf tutuldu ve `data/source.json`, `data45/source.json` ile `paragraphs_final.json` dosyalarına dokunulmadan paketler yenilendi.

---

### [PR #28](https://github.com/Baran3575/alya-reader/pull/28) — *Align paragraphs, clean OCR & fan watermarks, and enforce zero-tolerance QC*
- **Birleştirilme Tarihi:** `2026-12-05`

#### Neden Yapıldı? (Sebep / Kök Neden)
Cilt 4–12 külliyatında okuma deneyimini ve kaynak sadakatini doğrudan etkileyen üç yapısal sorun bulunuyordu:
1. **Paragraf hizası kaymaları ve eksik replikler:** İngilizce kaynak (`source.json`) ile Türkçe çeviri (`paragraphs_final.json`) arasında paragraf sayıları kaymış; bazı sayfalarda konuşma satırları, metne yapışık üç nokta (`…`) tepkileri ve sayfa sonu cümleleri (`C9 s.240–242`, `C5 s.187–188`, `C4 s.142–143` dahil) eksik veya yarım kalmıştı.
2. **Hayran filigranları, `[n]:` dipnot yorumları ve OCR gürültüsü:** `fliphtml5.js` içindeki `< 1200` karakter sınırı yüzünden uzun hayran künyesi, Discord, anti-korsan ve duyuru sayfaları (`data8`–`data10`) filtreden kaçıyor; Cilt 9.5’te çok sayfalı `[n]:` çevirmen yorum blokları ve sembol yüklü Tesseract illüstrasyon OCR çöpleri (`kittiesO!` vb.) kaynak ve çalışma zamanı metnine sızıyordu.
3. **Gevşek sadakat ve uzatılmış argo denetimi:** `scripts/qc/fidelity.js` içindeki 2 repliklik `dlgDelta` toleransı eksik konuşmaları gizleyebiliyor, harfleri uzatılmış İngilizce argo/ünlemler ise düz kelime listelerinden kaçıyordu.

#### Neler Değişti? (Özet)
- **İçe aktarma ve çalışma zamanı temizliği (`glucosetl95.js`, `fliphtml5.js`, `server.js`):** `[n]:` yorum blokları ve Tesseract OCR bozulmaları (`isOcrGarbleLine`, `repairOcrCorruptions`) temizlendi; `isCreditsOrTocPage` üzerindeki `< 1200` karakter sınırı kaldırılarak `data8`–`data10` künye/reklam sızıntıları giderildi ve `server.js` içine çalışma zamanı temizlik katmanı (`filterCleanParagraphs`) eklendi (`data/source.json` ve `data45/source.json` salt okunur korundu).
- **Hedefli paragraf hizalama ve tamamlama (`scripts/translate_llm.js --backfill`, `scripts/merge.js`):** Mevcut edebî çevirileri ve `ÇN:` notlarını ezmeden yalnızca eksik konuşmaları, `…` tepkilerini ve kesik sayfa sonlarını tamamlayan `alignParagraphsOnPage` ve `backfillVolume` eklendi; Cilt 4–12 eksikleri giderilip `data/quality/v*.json` dosyaları eşitlendi.
- **Sıfır toleranslı sadakat ve reklam/OCR kapıları (`fidelity.js`, `verify.js`, `en_ads.js`, `cli.js`):** 2 tırnaklık eksik diyalog toleransı kaldırıldı (`MIN_AVG = 97`, `MIN_PAGE = 85`, `MIN_RATIO = 0.65`); uzatılmış İngilizce kelimeler için `collapseRepeatedLetters` eklendi (`Otaku`, `Tsundere`, `Senpai`, `Sensei`, `Yuri`, `Onii-chan`, `Slit-Paisen`, `Animate` özel terimleri muaf tutularak) ve `en_ads.js --check` sıkı QC kapısına bağlandı.

---

### [PR #27](https://github.com/Baran3575/alya-reader/pull/27) — *Replace blind regex rewrites with bilingual LLM literary editing and expanded QC scoring*
- **Birleştirilme Tarihi:** `2026-12-05`

#### Neden Yapıldı? (Sebep / Kök Neden)
Önceki aşamalarda kalite puanını otomatik düşürmek amacıyla yazılan bağlamdan kopuk, deterministik eşanlamlı ve kalıp değiştirme tabloları (`translate_llm.js` içindeki `LITERARY_REWRITES` / `EN_RESIDUE_MAP` / `splitLongTurkishSentences`, `naturalize.js` içindeki `LEX` / `MECH` / `CONTEXT` ve `fix_c5_12_polish.js` içindeki `.replace('her zamanki', 'bildik')` gibi `EXACT_FIXES`), 11 cilt genelinde **1.583 paragrafta** mekanik yeniden yazım izleri (*rewrite scars*) ve doğal olmayan Türkçe yapılar üretmişti:
- **Bozuk ekler ve kelime tekrarları:** Çekim eklerinin ortasında yapılan kör değiştirmeler `bildiknden`, `bu bu`, `o olan`, `o olmadığı`, `ironik bir cilveyle` ve ünlü uyumu bozuk soru ekleri gibi yapay kusurlar doğurmuştu.
- **Metrik yanıltan kalıp kaydırmaları:** `bir şekilde` ifadesini sıfırlayan kural, aynı kalıbı **963 kez** `bir biçimde` olarak kopyalamış; İngilizce *sounded / seemed* fiillerini işitsel ve duygusal bağlamlarda yanlışlıkla `duruyordu` (40+ örnek) diye çevirmiş; `-ma/-me hakkında` ve `iş oraya gelince` gibi çeviri kokan kalkları (calque) bırakmıştı.
- **Terim bozulmaları:** Bazı paragraflarda korunması gereken `Dere` teriminin yanlışlıkla `Cilve` olarak Türkçeleştirildiği kalıntılar bulunuyordu.

#### Neler Değişti? (Özet)
- **Kör eşanlamlı/regex tablolarının kaldırılması:** `LITERARY_REWRITES`, `EN_RESIDUE_MAP`, `splitLongTurkishSentences`, `LEX`, `MECH`, `CONTEXT` ve `EXACT_FIXES` tabloları silindi; deterministik son işleme betikleri yalnızca Unicode güvenli (`(?<!\p{L})...(?!\p{L})`) imla, noktalama, tırnak/parantez dengesi ve sözlük normalizasyonuyla sınırlandırıldı.
- **Çift dilli bağlamsal LLM edebî düzeltme hattı (`scripts/translate_llm.js`):** Hizalı İngilizce `source.json`, çevre Türkçe paragraflar, karakter ses rehberi (`CHARACTER_VOICE_GUIDE`) ve `data/glossary.json` ile beslenen `buildLlmEditMessages` / `editChunkViaLlm` eklendi (`{…}` Rusça fısıltılar, `ÇN:` notları ve kıvrık tırnak dengesi korunarak).
- **Genişletilmiş kalk ve yeniden yazım izi puanlaması (`scripts/qc/quality.js`):** Kalk aileleri (`bir şekilde` / `bir biçimde`, `-ma/-me hakkında`, işitsel/duygusal `duruyordu`), mekanik yeniden yazım izleri (`'bozuk yeniden yazım izi'`, ağırlık `4`), Türkçe `İ`/`I` duyarlı soru eki ünlü uyumu ve kademeli cümle uzunluğu cezası (`sentenceLengthPenalty`) eklendi.
- **11 ciltte kaynak doğrulamalı yeniden yazım (`data*/paragraphs_final.json`):** 31.398 paragraf içindeki hasarlı **1.583 paragraf**, İngilizce kaynak metinle karşılaştırılarak doğal edebî Türkçeyle yeniden yazıldı (`bildiknden`: 2→0, `bu bu`: 21→0, `o olan`: 22→0, `bir biçimde`: 963→4, işitsel `duruyordu`: 40+→0; `Dere`, `Tsundere`, `Yandere`, `Roshidere` terimleri çevrilmeden korundu) ve `data/quality/v*.json` ile `data/qc_baseline.json` eşitlendi.

---

### [PR #26](https://github.com/Baran3575/alya-reader/pull/26) — *fix(chapters,qc): repair chapter headings, cleanHeading parser, and chapters.json QC gate*
- **Birleştirilme Tarihi:** `2026-12-04`

#### Neden Yapıldı? (Sebep / Kök Neden)
Bölüm başlıkları, ön yüz başlık ayrıştırıcısı ve kalite kapısında birbirini etkileyen üç sorun tespit edildi:
1. **30 hatalı bölüm başlığı ve `Dere` terimi yerelleştirmesi:** Cilt 4, 4.5, 5, 7, 9, 9.5 ve 10’daki 30 bölüm başlığında makine çevirisi kalkları, başlık büyük/küçük harf ve düz kesme işareti kusurları (`Otaku'lar`), çift olumsuzluktan kaynaklanan anlam tersinmesi (Cilt 5 Bölüm 2), `chapters[]` dizisi ile `titles{}` haritası arasında senkron kaymaları ve Cilt 5 Bölüm 5 başlığındaki anime/light-novel özel terimi `Dere`nin daha önce yanlışlıkla `Rusça Cilve` / `Rus Deresi` biçiminde Türkçeleştirilmiş olması gibi kusurlar yer alıyordu.
2. **`cleanHeading` (`public/app.js`) ayrıştırıcı hataları:** Bölüm açılış paragraflarındaki mükerrer başlıkları temizleyen `cleanHeading` fonksiyonu ASCII `\b` sınırı kullandığı için `Başlangıç:` gibi Türkçe karakterli etiketlerde veya `Başlangıçta` gibi çekimli kelimelerde yanlış davranıyor; `Ek Hikâye`, `Yan Hikâye`, `Yazarın Notu` ve `İllüstrasyonlar` etiketlerini tanımıyor ve `t.indexOf('“')` ile koşulsuz kesim yaparak açılış paragrafındaki diyalog tırnaklarını budayabiliyordu.
3. **`chapters.json` için otomatik QC eksikliği:** `scripts/qc/cli.js` yalnızca paragraf metinlerini kontrol ediyor, `chapters.json` dosyalarındaki şema, etiket, `titles{}` senkronu ve terminoloji hatalarını yakalamıyordu.

#### Neler Değişti? (Özet)
- **30 bölüm başlığı ve sözlük onarımı (`data*/chapters.json`, `data/glossary.json`, `scripts/fix_roshidere_qc.js`):** 30 kusurlu bölüm başlığı düzeltildi (Cilt 5 Bölüm 5 başlığında `Dere` özel terimi korunarak `"Rus Dere ya da Kısaca Açığa Çıkan Aşk"` olarak sabitlendi; Cilt 4’te `"Otakular Gerçekten Sinir Bozucu"`, Cilt 10 Bölüm 8’de `"Meryem Ana, Hizmetçi ve Slit-Paisen"` korundu) ve Cilt 5–12 genelinde `titles{}` ↔ `chapters[]` eşitliği sağlandı. `Prologue` → `Önsöz`, `Epilogue` → `Sonsöz`, `Afterword` → `Yazarın Notu`, `Side Story` → `Yan Hikâye` eşlemeleri standartlaştırıldı.
- **`cleanHeading` onarımı (`public/app.js`):** ASCII `\b` yerine Unicode `(?![\p{L}])` sınırları ve `toLocaleLowerCase('tr')` getirildi; eksik bölüm etiketleri eklendi, koşulsuz `“...` tırnak kesimi kaldırıldı ve fonksiyon birim testleri için dışa aktarıldı.
- **`chapters.json` kalite kapısı (`scripts/qc/cli.js`, `test/*`):** Şema geçerliliğini, kanonik etiketleri, `titles{}` ↔ `chapters[]` senkronunu, sıfır düz tırnak/HTML varlığını ve `Dere` / `Otaku` / `Senpai` / `Sensei` / `Yuri` / `Onii-chan` / `Slit-Paisen` / `Animate` özel terim kurallarını (tarihsel `Rusça Cilve` ve `Rus Deresi` hatalarını reddederek) denetleyen `validateChaptersFile` eklendi.

---

### [PR #25](https://github.com/Baran3575/alya-reader/pull/25) — *Cilt 5–12 çeviri kalitesi, Roshidere terminolojisi, bölüm başlıkları ve hitap kipi iyileştirmeleri*
- **Birleştirilme Tarihi:** `2026-12-03`

#### Neden Yapıldı? (Sebep / Kök Neden)
Cilt 5–12’nin okuyucuya eklenmesinin ardından tüm ciltlerin karşılaştırmalı taramasında seriye özgü terminoloji, karakter sesi ve dilbilgisi bütünlüğünü bozan dört sorun alanı belirlendi:
1. ***Roshidere* terminoloji dağınıklığı:** Okul organları ve unvanlar ciltler arasında farklı çevrilmişti (`Öğrenci Meclisi` / `Disiplin Komitesi` / `Vice-Başkan-san` / `Başkan-san`); Chisaki’nin lakabı `Yarık-paisen` ve elbise yırtmacı `yarık` olarak bozulmuş; beden ölçüleri `E-kupaları` / `F-bardaklarınla` diye kelime kelime aktarılmıştı.
2. **Hitap kipi (`-sama` + `sen` ve `sen–siz`) çakışmaları:** Ayano ve Suou malikânesi çalışanlarının `-sama` saygı ekiyle birlikte `sen` kullanması veya aynı replikte `sen` ve `siz` kiplerini karıştırması nedeniyle Cilt 8–11’de 19 paragraf geçici istisna listesinde (`KNOWN_REGISTER_EXCEPTIONS`) bekliyordu.
3. **İngilizce argo/kekeleme kalıntıları ve görünmez karakterler:** Metinlerde `amirite` (32 adet), `N-whoa`, `Welp`, `Kiiinda` gibi çevrilmemiş argo ifadeler; İngilizce kelimenin baş harfini koruyan 100’den fazla uyumsuz kekeleme (`H-Nasıl`, `F-dolandırıcılık`, `P-lütfen`, `S-kapa` vb.) ve 90 adet görünmez sıfır genişlikli karakter (`\u200b`) kalmıştı.
4. **Cilt 8–12 bölüm başlıkları ve `merge.js` regex hatası:** Cilt 8–12 `chapters.json` dosyalarında ham `Prolog`/`Epilog`/`Afterword` etiketleri ve makine çevirisi başlıklar yer alıyor; `scripts/merge.js` içinde ise Unicode `/u` düzenli ifadesinde geçersiz `\-` kaçışı hatası bulunuyordu.

#### Neler Değişti? (Özet)
- **Terminoloji ve hitap standardizasyonu (550+ paragraf):** `Öğrenci Konseyi`, `Disiplin Kurulu`, `Başkan Yardımcısı`, `Başkan`, `Slit-Paisen`, `yırtmaç`, `Efendim` / `Hanımefendi`, `Kyoutarou` ve `E/F/H beden` karşılıkları standartlaştırıldı; Cilt 8–11’deki 19 hitap kipi istisnasının tamamı onarılarak `KNOWN_REGISTER_EXCEPTIONS` kayıtları kaldırıldı.
- **Cilt 8–12 bölüm başlıkları (`chapters.json` — 42 alan):** Etiketler (`Önsöz`, `Sonsöz`, `Yazarın Notu`) ve makine çevirisi bölüm başlıkları doğal edebî Türkçeyle yenilendi.
- **Argo, kekeleme, imla ve sıfır toleranslı QC (`data/glossary.json`, `scripts/merge.js`, `scripts/qc/*`):** İngilizce argo kalıntıları, 100+ uyumsuz kekeleme, 90 görünmez karakter ve şapkalı imla (`sahtekâr`, `malikâne`, `pekâlâ`, `hikâye`, `hâlâ`) temizlendi; `merge.js` `/u` kaçış hatası düzeltildi ve `İngilizce argo kalıntısı` ile `Roshidere terminoloji/hitap ihlali` sıfır toleranslı QC kurallarına eklendi.

---

### [PR #21](https://github.com/Baran3575/alya-reader/pull/21) — *fix(illustrations): Cilt 5, 6 ve 7 sahne illüstrasyonu kaymalarını ve içe aktarma hizalamasını düzelt*
- **Birleştirilme Tarihi:** `2026-11-21`

#### Neden Yapıldı? (Sebep / Kök Neden)
Cilt 5, 6 ve 7’de siyah-beyaz sahne illüstrasyonlarının metin akışından kopup yanlış bölümlerde belirmesine ve kapak arkası görsellerin hikâye içine sızmasına neden olan üç içe aktarma/paketleme kusuru saptandı:
1. **Sıralı boş sayfa eşleştirmesi (`emptyIndices`):** `scripts/ingest/adapters/fliphtml5.js`, sahne görsellerini (`midIlls`) gerçek PDF sayfasına veya çevreleyen metin bağlamına bakmaksızın gövdedeki tüm boş sayfa yuvalarına sırayla (`0..N`) atıyordu. Boş bölüm ayırıcı sayfalar (`C5 s.15`, `C6 s.11`, `C7 s.68` vb.) sahne görseli tükettiği için sonraki tüm illüstrasyonlar **1 ila 4 bölüm** kayıyordu.
2. **Önbellekte sıfırlanan `isFront` bayrağı ve EPUB ön görsel sızıntısı:** `extractVol5PdfIllustrations` önbellekten okurken `isFront: false` döndürdüğü için kapak arkası renkli `kuchie` görselleri Cilt 5 gövdesine sızıyor; `extractEpubIllustrationsInOrder` ise hikâye başlangıcından önceki karakter tanıtım ve iç başlık logosu sayfalarını gövde görsellerinden ayırmıyordu.
3. **Statik pakette kırık görsel yolu riski:** `scripts/build_bundle.js` ve `scripts/build_site.js`, `img: null` olan boş bölüm ayırıcı sayfalara bile koşulsuz `pages<cilt>/<sayfa>.webp` yolu yazarak statik derlemede `404` görsel riski oluşturuyordu.

#### Neler Değişti? (Özet)
- **Piksel korelasyonu ile sahne hizalaması (`scripts/align_illustrations.js`):** Cilt 5, 6 ve 7’deki **33 siyah-beyaz sahne illüstrasyonunun tamamı**, kanonik PDF taramalarıyla (`public/pages<cilt>/scan/*.webp`) normalize piksel korelasyonu (`corr >= 0.9577`) üzerinden doğrulanarak düzyazı sayfa numaraları kaydırılmadan gerçek sahne sınırlarına yerleştirildi; sızan renkli `kuchie` ve karakter tanıtım sayfaları `İllüstrasyonlar` bölümüne taşındı.
- **İçe aktarma ve statik paket düzeltmeleri (`fliphtml5.js`, `epub.js`, `build_bundle.js`, `build_site.js`):** Kör `emptyIndices` döngüsü yerine PDF sayfası ve metin çapası tabanlı `alignMidIllustrationsToBody` getirildi; `isFront` / `isBeforeStory` üst verileri korundu ve boş ayırıcı sayfalarda `p.img = null` tutularak kırık `<img>` oluşumu engellendi.
- **Görsel hizalama testleri (`test/ingest-and-pipeline.test.js`):** 33 sahne illüstrasyonu için renk doygunluğu (`sat < 4.0`), PDF taramasıyla piksel korelasyonu (`corr >= 0.92`) ve boş ayırıcı yuvalarda görsel sızıntısı olmaması testleri eklendi.

---

### [PR #20](https://github.com/Baran3575/alya-reader/pull/20) — *Cilt 5, 6 ve 7 Türkçe çeviri kalitesi, yapısal sadakat ve dilbilgisi iyileştirmeleri*
- **Birleştirilme Tarihi:** `2026-11-21`

#### Neden Yapıldı? (Sebep / Kök Neden)
PR #17 ile içe aktarılan Cilt 5, 6 ve 7 metinlerinin ayrıntılı incelemesinde okuma kalitesini ve yapısal sadakati düşüren altı temel sorun kümesi belirlendi:
1. **Künye sızıntıları ve kopuk PDF ligatürleri:** Hayran çevirisi künye sayfaları (`data6 s.6`, `data7 s.5`) ve sarmalanmış bölüm başlıkları gövdeye sızmıştı; Cilt 7 İngilizce kaynağındaki 8 sayfada yer alan kopuk PDF `ff`/`ffi` ligatürleri (`Of icer`, `dif icult` vb.) ise Türkçede ciddi anlam kaymalarına yol açmıştı.
2. **Yapışık sahne ayraçları, `{...}` fısıltılar ve iç monologlar:** Metne bitişik `⋆⋅☆⋅⋆` / `◇` sahne ayraçları, tırnak dışı `{...}` Rusça fısıltılar ve `(…)` iç düşünceler bağımsız paragraflara ayrılmamış; Cilt 5 ve 7’deki bazı birinci tekil şahıs iç monologlar parantezsiz kalmış ve iç içe çift tırnaklar (`“”!` vb.) bozulmuştu.
3. **Hitap kipi (`sen`/`siz`) ve bağlam hataları:** Ayano’nun `-sama` hitaplarında ve Cilt 6 hizmetçi sahnesinde `sen`/`siz` uyumsuzlukları, Masachika–Alya yakın diyaloglarında hatalı çoğul hitaplar ve `"Who?"` → `"DSÖ?"`, `"Kind…?"` → `"Tür…?"` gibi bağlam dışı çeviriler bulunuyordu.
4. **Sayfa sınırı bölünmeleri, `&rsquo;` kalıntıları ve sığ klon görselleri:** Sayfa geçişlerinde yarım kalan cümleler, Cilt 6 `chapters.json` içinde `&rsquo;` HTML varlıkları, eksik kültürel `ÇN:` dipnotları ve sığ CI klonlarında Cilt 4/4.5 gömülü illüstrasyonlarının üretilememesi riski mevcuttu.

#### Neler Değişti? (Özet)
- **Kaynak/ligatür temizliği (`fliphtml5.js`, `fix_en_ocr.js`, `data7/source.json`):** Hayran künye filtreleri genişletildi; PDF `ff`/`ffi` ligatür onarımı eklenerek Cilt 7’deki 8 bozuk kaynak sayfası ve bunlara bağlı Türkçe çeviriler baştan düzeltildi.
- **Yapısal paragraf ayrımı ve yeni QC kapıları (`verify.js`, `cli.js`):** Yapışık sahne ayraçları, `{...}` Rusça fısıltılar ve `(…)` iç düşünceler ayrıldı; `hasNestedDoubleQuotes` (`iç içe çift tırnak`), `hasSamaSenMismatch` ve `hasSenSizCollision` denetimleri sıkı QC’ye eklendi.
- **Başlıklar, `ÇN:` notları ve sayfa sınırı onarımı (`fix_boundaries.js`, `tn_notes.json`, `data/quality/v5..v7.json`):** Cilt 5–7 `chapters.json` etiketleri ve `&rsquo;` varlıkları temizlendi; 15 özlü `ÇN:` dipnotu, kaynak destekli sayfa sınırı birleştirme, 75 sayfalık seçilmiş kalite yamaları (`v5..v7.json`) ve sığ klonlar için `art_seed_v4_45.json.gz` eklendi (Cilt 5–7 sadakat ortalamaları `99.8`–`100.0` seviyesine ulaştı).

---

### [PR #17](https://github.com/Baran3575/alya-reader/pull/17) — *feat: modular ingestion CLI, literary translator & Volumes 4–12 reader*
- **Birleştirilme Tarihi:** `2026-11-19`

#### Neden Yapıldı? (Sebep / Kök Neden)
Proje ilk kurulduğunda yalnızca Cilt 4 ve Cilt 4.5’i destekliyor ve yeni cilt eklemek için betiklerin kopyalanmasına (`scripts45/` dizini gibi) dayanıyordu. Serinin geri kalan tüm ciltlerini (**Cilt 5, 6, 7, 8, 9, 9.5, 10, 11 ve 12** — toplam 11 cilt) tek bir web okuyucuda sunabilmek için dört temel mimari engelin aşılması gerekiyordu:
1. **Heterojen kaynak formatları:** Cilt 5–10 FlipHTML5/AnyFlip `search_config.js` metin dizinlerinde + ayrı illüstrasyon arşivlerinde, Cilt 9.5 Anubis SHA-256 Proof-of-Work korumalı GlucoseTL sayfalarındaki PNG görsellerinde, Cilt 11 Google Drive üzerindeki 22 XHTML’li EPUB paketinde, Cilt 12 ise SecreFTLs REST API üzerinde (Bölüm 2 henüz `[Translation In Progress]` durumundayken) bulunuyordu.
2. **Ölçeklenebilir edebî çeviri ihtiyacı:** On binlerce paragrafın karakter seslerini, *Roshidere* sözlüğünü, kıvrık tırnakları ve `{…}` Rusça fısıltı ek uyumunu koruyarak çevrilebilmesi için bağlam pencereli ve kontrol noktalı (checkpointed) bir LLM çeviri hattına ihtiyaç vardı.
3. **Kopya betik borcu ve statik yayın eksikliği:** Cilt bazlı çoğaltılmış betiklerin tek bir merkezi cilt kaydına bağlanması ve okuyucunun sıfır harici npm bağımlılığını koruyarak GitHub Pages üzerinde alt dizin (subpath) uyumlu statik site olarak yayınlanabilmesi gerekiyordu.

#### Neler Değişti? (Özet)
- **Merkezi cilt kaydı (`scripts/lib/volumes.js`) ve betik birleştirme:** 11 cildin tamamı (`4`, `4.5`, `5`–`9`, `9.5`, `10`–`12`) tek merkezde tanımlandı; tüm işleme ve QC betikleri `--volume <v>` parametresiyle birleştirilip mükerrer `scripts45/` dizini kaldırıldı.
- **Modüler içe aktarma CLI’ı (`scripts/ingest/cli.js`) ve adaptörler:** `fliphtml5.js` (TOC başlık çözümü, `Glucose Translations` altbilgi/dipnot temizliği ve filigransız WebP illüstrasyonlar), `glucosetl95.js` (saf Node Anubis PoW çözücü + 16 kısa hikâye OCR/görsel dökümü), `epub11.js` (sıfır bağımlılıklı ZIP/DEFLATE ve 22 XHTML ayrıştırma) ve `secreftls12.js` (`[Translation In Progress]` bölümleri uydurma metin üretmeden `pending: true` olarak işaretleme) adaptörleri geliştirildi.
- **Edebî çeviri hattı ve 11 ciltli okuyucu (`scripts/translate_llm.js`, `server.js`, `public/*`, `scripts/build_site.js`):** Parça bazlı bağlam pencereli LLM çeviri hattı, 11 cilt seçicili okuyucu arayüzü (Cilt 12 Bölüm 2 için dürüst *"Çeviri Devam Ediyor"* kartı dahil), statik site derleyicisi ve `.github/workflows/deploy-pages.yml` + 11 ciltlik `qc-matrix.yml` iş akışları eklendi.

---

### [PR #10](https://github.com/Baran3575/alya-reader/pull/10) — *feat: render {…} Russian dialogue safely and enforce delimiter QC*
- **Birleştirilme Tarihi:** `2026-11-19` *(Cilt 4–4.5 için PR #17’den önce açılmış, PR #17 birleştirildikten hemen sonra `master` ile eşitlenerek 11 cildin tamamını kapsayacak şekilde birleştirilmiştir.)*

#### Neden Yapıldı? (Sebep / Kök Neden)
Serinin imzası niteliğindeki sözlü `{…}` Rusça repliklerin okuyucuda gösterimi ve metin ayraçlarının bütünlüğü konusunda iki kritik ihtiyaç vardı:
1. **Güvenli DOM üretimi ve tipografik ayrım:** Alya ve Masachika’nın yüksek sesle söylediği `{…}` Rusça replikler, ham süslü parantezlerle kalmamalı ve `(…)` iç monologlarla karışmamalıydı; ancak bu replikleri özel stil ve romanize Rusça ipuçlarıyla (`title` / `data-ru`) işlerken `innerHTML` kullanılması doğrudan XSS güvenlik açığı doğuracaktı.
2. **Sızan köşe tırnakları, Kiril dizeleri ve bozuk OCR ayraçları:** Cilt 4–12 metinlerinde kaynak dönüşümlerinden ve OCR katmanlarından sızan Japonca köşe tırnakları (`「…」` / `『…』`), çevrilmemiş Kiril karakterleri ve birbiriyle uyuşmayan ayraç çiftleri (`{…]`, `{…)`, `(…]`, `[…)`) bulunuyordu ve bunları engelleyen otomatik bir kalite kapısı yoktu.

#### Neler Değişti? (Özet)
- **XSS güvenli `{…}` Rusça diyalog bileşeni (`DESIGN.md`, `public/app.js`, `public/style.css`):** `{…}` sözlü Rusça diyalog (sakin italik `.ru-dialog` ve romanize ipucu desteği) ile `(…)` iç monolog ayrımı tanımlandı; `innerHTML` kullanmadan yalnızca `createElement` ve `createTextNode` ile çalışan `renderParagraph()` (eşleşmeyen `{` durumunda güvenli düz metin yedeğiyle) eklendi.
- **Külliyat ayraç onarımları (`data*/paragraphs_final.json`, `scripts/merge.js`):** Cilt 4, 4.5, 5, 6, 8, 9, 9.5 ve 11’deki sızmış `「…」` köşe tırnakları, Kiril dizeleri ve OCR kaynaklı bozuk `{…]` / `{…)` ayraçları temizlendi; `merge.js` içine köşe tırnağı normalizasyonu eklendi.
- **Sıfır toleranslı ayraç ve Kiril QC kapısı (`scripts/qc/verify.js`, `scripts/qc/cli.js`, `scripts/patch.js`, `test/qc-verification.test.js`):** Dengesiz `{…}`, dengesiz `[…]`, sızmış `『』「」` ve Kiril karakteri kontrolleri sıfır tolerans kapsamına alındı; DOM/XSS ve 11 cilt paket bütünlüğü birim testleri eklendi.

---

### [PR #4](https://github.com/Baran3575/alya-reader/pull/4) — *feat(qc): comprehensive QC CLI with GitHub Actions matrix and defect regression gating*
- **Birleştirilme Tarihi:** `2026-11-18`

#### Neden Yapıldı? (Sebep / Kök Neden)
Projenin başlangıcında (Cilt 4 ve Cilt 4.5 aşamasında) çeviri kalitesini sürdürülebilir biçimde koruyacak otomatik bir altyapı bulunmuyordu ve mevcut denetim betiklerinde üç temel açık vardı:
1. **CI regresyon kapısı eksikliği:** Elle yapılan çeviri düzenlemeleri düz tırnak, çift noktalama, boş paragraf, çevirmen notu sızıntısı veya sayfa sınırı dışı kapanmamış tırnak hatalarını depoya sokabiliyordu.
2. **Doğrulanmamış el yamaları (`scripts/patches.json`):** `scripts/patch.js` yama anahtarlarının şemasını veya hedef paragrafın varlığını doğrulamıyor (`112.12` gibi geçersiz anahtarlar barınıyordu) ve bir yamanın mevcut paragrafın kalite puanını kötüleştirip kötüleştirmediğini ölçmeden üzerine yazabiliyordu.
3. **ASCII `\b` kelime sınırının Türkçe karakterlerde bozulması:** Denetim betiklerinde kullanılan ASCII `\b` sınırı `ı`, `ş`, `ğ`, `ü`, `ö`, `ç`, `İ` harflerini kelime dışı kabul ettiği için `"andıran"` (içindeki `"and"` yüzünden) veya `"boşandı"` gibi doğal Türkçe kelimelerde yanlış pozitif "İngilizce kalıntı" uyarısı üretiyor ve sıkı denetimi engelliyordu.

#### Neler Değişti? (Özet)
- **Birleşik QC CLI (`scripts/qc/cli.js`):** `--volume`, `--strict`, `--check-regression`, `--json` ve `--update-baseline` bayraklarıyla çalışan merkezi kalite kapısı oluşturuldu; şema doğrulaması, sıfır toleranslı kusur kontrolleri ve GitHub Actions `$GITHUB_STEP_SUMMARY` raporlaması eklendi.
- **Unicode Türkçe kelime sınırları (`scripts/qc/*.js`):** Tüm denetim ve sadakat betiklerindeki ASCII `\b` ifadeleri Unicode harf sınırlarıyla (`(?<!\p{L})` ve `(?!\p{L})`) değiştirilerek Türkçe karakter kaynaklı yanlış pozitifler tamamen giderildi.
- **Yama doğrulama motoru ve GitHub Actions matrisi (`scripts/patch.js`, `.github/workflows/qc-matrix.yml`, `test/qc-verification.test.js`):** `patch.js` içine `^\d+\.\d+$` şema kontrolü, bellek içi puan karşılaştırmalı regresyon engeli ve `--dry-run` modu eklendi; `patches.json` temizlendi, birim test paketi ve kaynak dosyaların (`data/source.json`, `data45/source.json`) salt okunurluğunu koruyan paralel CI matrisi devreye alındı.
