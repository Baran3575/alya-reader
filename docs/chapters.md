# Bölüm Bölüm İlerleme

İnceleme artık **sayfa sayfa değil, bölüm bölüm** yürür. `scripts/qc/chapters.js`,
gitignore altındaki `public/books/v<cilt>.json` henüz üretilmemiş temiz klonlarda dahi
doğrudan depodaki kanonik `data*/chapters.json` ve `data*/source.json` dosyalarından
(`server.js` içindeki `buildBook` aracılığıyla) 11 ciltteki tüm **147 bölümü**
çözümler (`label` + `title` + başlangıç `page`); `public/books/v<cilt>.json` mevcutsa onu kullanır.

## Komutlar

```
npm run chapter                 # tüm ciltlerde bölüm bazlı özet tablo
npm run chapter -- --vol 4      # tek cilt
npm run next                    # sıradaki sorunlu bölüm
node scripts/qc/chapter.js --md # docs/chapter-review.md üretir
```

Sütunlar: sayfa aralığı, sadakat ortalaması, en düşük sayfa, `<70` sayfa sayısı,
kelime toplamı, kısa sayfa sayısı.

## Araçlara bölüm filtresi

Tüm denetim araçları `--bolum` (veya `--chapter`) alır ve eşleşmeyen bir bölüm
adı verildiğinde sessizce sayfa atlamak yerine hata yazdırıp çıkış kodu `1` ile sonlanır:

```
node scripts/qc/deep.js    --vol 4 --bolum 8      # Bölüm 8: üslup/gramer/noktalama
node scripts/qc/argo.js    --vol 10 --bolum "Bölüm 8" --check
node scripts/qc/caps.js    --vol 9 --bolum 3 --check
node scripts/qc/clean.js   --vol 4 --bolum 8
node scripts/qc/fidelity.js --vol 4              # sayfa bazlı (bozmadık)
```

`--bolum` değeri şunlardan biri olabilir: `8` (Bölüm 8), `Bölüm 8`, `Sonsöz`,
`Önsöz`, ya da başlığın bir parçası (`Deliryum`).

## İş akışı (bölüm bazlı)

1. `npm run next` → sıradaki sorunlu bölümü söyler (`public/books/` gerekmez).
2. `node scripts/qc/deep.js --vol X --bolum N` → bölümün kusur listesi.
3. `node scripts/qc/argo.js --vol X --bolum N --check` → bölümde küfür sadakati.
4. Düzeltmeler doğrudan kanonik `data*/paragraphs_final.json` üzerinde (`data/textfix.json` + `node scripts/text_patch.js --vol X` veya son işleme betikleriyle; yeni çevirmen notu eklendiyse `node scripts/insert_notes.js --vol X`).
5. `npm test` (salt okunur doğrulama; çalışma ağacını değiştirmez) → statik okuyucu paketi gerekiyorsa `npm run build:bundle`.

Bölüm bitmeden sonraki bölüme geçilmez; böylece "ani düşüş" tek tek bölüm
içinde yakalanır ve ilerleme raporu bölüm bazında okunur.
