# Değişiklik Günlüğü (Changelog)

Bu belge, **Alya Bazen Duygularını Rusça Saklar — Türkçe Web Okuyucu** (`Baran3575/alya-reader`) deposunda ana dala (`master`) birleştirilen tüm Pull Request’leri ters kronolojik sırayla (en güncelden en eskiye) listeler. Her kayıt yalnızca *nelerin değiştiğini* değil, değişikliğin **neden yapıldığını** (hangi hata, çeviri kusuru, OCR/ligatür bozulması, ayrıştırıcı kısıtı veya mimari ihtiyaçtan doğduğunu) ve ardışık PR’lar arasındaki neden-sonuç zincirini açıklar.

---

## Hızlı Bakış

| PR | Tarih | Kapsam | Temel Sebep (Kök Neden Özeti) |
|---|---|---|---|
| [#31](https://github.com/Baran3575/alya-reader/pull/31) | `2026-12-05` | Önbellek & Orijinal Mod Aynaları | Bayat Service Worker / paket / `server.js` önbelleklerinin güncel paragrafları gizlemesi, `build_bundle.js` içinde `sources` aynalarının düşmesi ve mükerrer `<cilt>.json` üretimi |
| [#30](https://github.com/Baran3575/alya-reader/pull/30) | `2026-12-05` | Komşu Sayfa Hizalama & Durumlu Ayrıştırma | PR #28’deki durumsuz satır ayrıştırması ve tek sayfalık hizalamanın karma `\n\n`+`\n` sayfalarını çökertmesi, sarmalanmış `(…)`/`“…”` bloklarını bölmesi, komşu sayfa devamlarını tekrar eklemesi ve iç tek tırnakları bozması |
| [#29](https://github.com/Baran3575/alya-reader/pull/29) | `2026-12-05` | Çok Satırlı `(TN:)` & Çalışma Zamanı Filtreleri | PR #28’deki tek satır filtrelerinin satır içi `(TN:)` içeren geçerli düzyazı/Kiril satırlarını, sarmalanmış kapanış parantezli düşünceleri ve `"an"` kelimesini silmesi; çok satırlı `(TN:)` kuyruklarını ise kaçırması |
| [#28](https://github.com/Baran3575/alya-reader/pull/28) | `2026-12-05` | Paragraf Hizalama, OCR/Filigran Temizliği & Sıkı QC | Cilt 4–12’de EN–TR paragraf/diyalog kaymaları, atlanmış replikler, sızan hayran filigranları/`[n]:` dipnotları/Tesseract OCR çöpleri ve uzatılmış İngilizce argonun QC’den kaçması |
| [#27](https://github.com/Baran3575/alya-reader/pull/27) | `2026-12-05` | Çift Dilli LLM Edebî Düzeltme & Genişletilmiş QC | Kör eşanlamlı/regex değiştirme tablolarının (`LITERARY_REWRITES`, `LEX`, `EXACT_FIXES`) 1.583 paragrafta mekanik yeniden yazım izleri (`bildiknden`, `bu bu`, `o olan`, `bir biçimde`) ve kalklar üretmesi |
| [#26](https://github.com/Baran3575/alya-reader/pull/26) | `2026-12-04` | Bölüm Başlıkları, `cleanHeading` & `chapters.json` QC | 30 bölüm başlığında MT/imla kusurları, `titles{}` ↔ `chapters[]` uyumsuzluğu, `Dere` özel teriminin yanlış yerelleştirilmesi, `cleanHeading` ASCII `\b` / tırnak kesme hatası ve `chapters.json` QC eksikliği |
| [#25](https://github.com/Baran3575/alya-reader/pull/25) | `2026-12-03` | Cilt 5–12 *Roshidere* Terminolojisi & Hitap Kipi | Cilt 5–12 genelinde terim tutarsızlıkları (`Öğrenci Meclisi` vb.), `-sama`+`sen` / `sen–siz` çakışmaları, İngilizce argo/kekeleme kalıntıları (`amirite`, `H-Nasıl`) ve ham bölüm etiketleri |
| [#21](https://github.com/Baran3575/alya-reader/pull/21) | `2026-11-21` | Cilt 5–7 Sahne İllüstrasyonu Hizalaması | `fliphtml5.js` sıralı boş sayfa atamasının boş bölüm ayırıcılarda görsel tüketerek sahne illüstrasyonlarını 1–4 bölüm kaydırması ve ön `kuchie`/karakter görsellerinin gövdeye sızması |
| [#20](https://github.com/Baran3575/alya-reader/pull/20) | `2026-11-21` | Cilt 5–7 Çeviri Kalitesi & Yapısal Sadakat | Künye sızıntıları, Cilt 7 kopuk PDF `ff`/`ffi` ligatürlerinden doğan yanlış çeviriler, metne yapışık sahne ayraçları/`{...}`/`(...)`, hitap tutarsızlıkları ve sayfa geçişi bölünmeleri |
| [#17](https://github.com/Baran3575/alya-reader/pull/17) | `2026-11-19` | Modüler İçe Aktarma CLI & Cilt 4–12 Okuyucu | Yalnızca Cilt 4/4.5 ve kopya `scripts45/` betikleriyle sınırlı yapının; 5 farklı kaynak formatındaki 11 cildi (`4`–`12`), parça bazlı LLM çevirisini ve statik GitHub Pages dağıtımını destekleyememesi |
| [#10](https://github.com/Baran3575/alya-reader/pull/10) | `2026-11-19` | Güvenli `{…}` Rusça Diyalog Render & Ayraç QC | Sözlü `{…}` Rusça diyalogların `innerHTML` (XSS) riski olmadan `(…)` iç monologlardan ayrı, romanize ipuçlu italik DOM olarak çizilmesi ve sızan `「…」`/Kiril/bozuk ayraçların temizlenmesi ihtiyacı |
| [#4](https://github.com/Baran3575/alya-reader/pull/4) | `2026-11-18` | Birleşik QC CLI, Yama Doğrulama & CI Matrisi | Elle yapılan çeviri/yama düzenlemelerinde CI regresyon kapısının bulunmaması ve ASCII `\b` sınırlarının Türkçe karakterlerde (`ı`, `ş`) yanlış pozitif hata üretmesi |

---

## 2026-12-05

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

## 2026-12-04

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

## 2026-12-03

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

## 2026-11-21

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

## 2026-11-19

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

## 2026-11-18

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
