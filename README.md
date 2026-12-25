# Allmira

Ayollar va bolalar kiyimlari do'konlari tarmog'i uchun sotuv sayti va boshqaruv. Bitta Next.js ilovasi va bitta PostgreSQL bazasi.

## Ishga tushirish

Node 22+ va PostgreSQL 15+ kerak.

```sh
npm install
cp .env.example .env      # bazaning manzilini yozing
npm run db:migrate        # jadvallarni ochadi
npm run db:seed           # namuna tovarlar (faqat bo'sh bazaga), xodimlar parolini ekranga chiqaradi
npm run db:seed:details   # namuna mato, o'lcham va razmer maslahati
npm run db:seed:occasions # namuna to'y, maktab, bayram bo'limlari va ona-bola to'plami
npm run db:seed:extras    # namuna sharh, to'plam va hududlar
npm run db:seed:sales     # oxirgi 8 kunlik namuna savdo
npm run dev
```

Sayt: `/`, boshqaruv: `/boshqaruv`. Haqiqiy bazada namuna o'rniga `npm run staff:create -- login "Ism Familiya"` bilan egasi ochiladi.

Vercel'ga qo'yish: `vercel.json` yig'ishdan oldin bazani yangilaydi. `DATABASE_URL`, `SITE_URL` va Blob ombori kerak. `NAMUNA=1` qo'yilsa, bo'sh bazaga namuna tovarlar yoziladi (faqat sinov sayti uchun).

Tekshirish: `npm run typecheck`, `npm test`. Testlar `TEST_DATABASE_URL` bazasini har safar tozalaydi.

## Kod qayerda

| Papka | Nima |
|---|---|
| `src/db/schema.ts` | Baza jadvallari va qoidalari |
| `drizzle/` | Baza o'zgarishlari. `0001_triggers.sql`: narxlar tarixi, tarixni o'chirishdan himoya |
| `src/server/stock.ts` | Qoldiqni o'zgartiradigan yagona joy: kirim, band qilish, sotish, ko'chirish, qaytarish, tuzatish |
| `src/server/orders.ts` | Savat narxi, buyurtma, holatlar va ruxsatlar |
| `src/server/exchanges.ts` | Almashtirish va pul qaytarish: muddat, narx farqi, foyda |
| `src/server/transfers.ts`, `counts.ts` | Do'konlar orasida ko'chirish, inventarizatsiya |
| `src/server/telegram.ts`, `alerts.ts` | Xodimlar guruhiga xabar |
| `src/server/telegram-updates.ts`, `customer-auth.ts` | Botga kelgan xabarlar, xaridorning kirishi |
| `src/server/reviews.ts`, `inquiries.ts` | Sharh, savol-javob, xabarlar, tugagan razmer so'rovi |
| `src/server/reports.ts`, `attention.ts` | Hisobot, bosh oynadagi eslatmalar |
| `src/server/cash.ts` | Kuryerlardagi naqd pul va uni topshirish |
| `src/server/marketing.ts` | Chegirma, banner, to'plam, reklama havolasi, hudud, kategoriya |
| `src/server/import.ts`, `labels.ts` | Tovarlarni Excel'dan yuklash, yorliq va shtrix-kod |
| `src/server/people.ts` | Xodimlar, mijozlar, o'zgarishlar tarixi |
| `src/server/staff-auth.ts` | Xodim kirishi, parol, sessiya |
| `src/app/(shop)` | Sotuv sayti |
| `src/app/boshqaruv` | Boshqaruv |

## Maydonlar

Ro'yxat uchun oddiy `<select>` yoziladi: ko'rinishini `src/styles/base.css` beradi (`appearance: base-select`, eski brauzerda qurilmaning o'z ro'yxati ochiladi). Kun uchun `DateInput`, surat va video uchun `FileInput` (`src/components/admin`), brauzerning `type="date"` va `type="file"` maydoni ishlatilmaydi: yozuvi xodim tilida chiqmaydi.

## Asosiy qoidalar

- Pul so'mda, butun son. Qoldiq variant (razmer + rang) va do'kon bo'yicha yuritiladi.
- Buyurtma tushganda tovar band qilinadi, topshirilganda avval kelgan partiyadan chiqariladi, bekor bo'lsa bo'shaydi. Kuryerdagi tovar do'kon qabul qilgandan keyingina bo'shaydi.
- Ko'chirilayotgan tovar hech qaysi do'konda sotilmaydi, olingan narxi va navbatdagi o'rni saqlanadi.
- Sanoqda bazadagi son sanalgan paytda olinadi, tasdiqlanganda faqat farq qo'shiladi. Kuryerdagi tovar sanoqda kutilmaydi.
- Almashtirishda mijoz to'lagan narxga ikki variantning bugungi narx farqi qo'shiladi.
- Sharhni faqat tovarni olgan mijoz yozadi, har xaridga bitta, `/boshqaruv/murojaatlar`da ko'rib chiqilgach chiqadi. Namuna sharhlar saytda "Namuna" deb belgilanadi.
- Kabinet kirmasdan ham shu qurilmada ishlaydi: buyurtma havolalari, manzil va ism brauzerda, razmer va hudud cookie'da. Telegram orqali kirgan xaridor o'z raqamiga yozilgan hamma buyurtmani ko'radi.
- Telegram boti kaliti `/boshqaruv/sozlamalar`da kiritiladi, koddan va muhit sozlamalaridan emas. Kalit kiritilganda bot `SITE_URL/telegram` manziliga ulanadi (faqat https). `SITE_URL` o'zgarsa, kalitni qayta kiriting.
- Xaridor kirishi: sayt havola beradi, xaridor botda o'z raqamini yuboradi, bot 6 xonali kod beradi, kod faqat kirishni boshlagan brauzerda ishlaydi (10 daqiqa, 5 urinish).
- Hisobotda savdo tovar topshirilgan kuni yoziladi, yetkazish puli kirmaydi. Almashtirish farqi almashtirish tugagan kuni qo'shiladi.
- Naqd pul buyurtmani olib borgan kuryerning hisobiga tushadi. Kam topshirsa, farqi qarz bo'lib qoladi.
- Excel'dan yuklashda bitta qatori xato tovar butunlay kutadi, bazada shu nomli tovar bor bo'lsa qayta ochilmaydi. Yuklangani qoralama bo'ladi.
- Do'konning o'z shtrix-kodi 20 bilan boshlanadigan EAN-13. Zavod kodi bo'lsa, u saqlanadi.
- Telegram: xaridorga buyurtma holati (`src/server/customer-news.ts`, botda /stop bilan to'xtaydi), guruhga yangi buyurtma va kam qolgan tovar (`alerts.ts`), egasining shaxsiy suhbatiga kechki hisobot (`evening.ts`, `/ishlar/hisobot`, 16:00 UTC = 21:00 Toshkent). Savdo puli guruhga yozilmaydi.
- Ikkinchi kod (ixtiyoriy, har xodim Profilda yoqadi): telefon ilovasidagi 30 soniyalik kod, `src/server/second-code.ts`. Telefon yo'qolsa zaxira kod, u ham bo'lmasa egasi Xodimlarda o'chiradi, egasining o'ziniki uchun `npm run staff:kod -- login`. Zaxira nusxaga tushmaydi, baza qaytarilgach qayta yoqiladi.
- Xodimning kirishi yopilsa, paroli yoki lavozimi o'zgarsa, u hamma qurilmasidan chiqariladi.
- Narx va jami har doim serverda bazadan hisoblanadi.
- Huquqlar `src/lib/rights.ts`da: lavozimning odatdagi huquqlari va egasi har xodimga alohida bergan farq (`staff.rights`). Sahifa `requireRight`, server ishi `need(actor, huquq)` bilan boshlanadi. Olingan narx va foydani ko'rmaydigan xodimga hisobotdagi foyda ustunlari umuman yuborilmaydi (`COST`, `analytics.ts`).
- Xodim o'chirilsa: ishi yo'g'i bazadan o'chadi, ishi borining kirishi va shaxsiy ma'lumoti tozalanadi, tarixda ismi qoladi.
- Har boshqaruv sahifasi va amali `requireStaff` yoki `requireRight` bilan boshlanadi, buyurtma huquqlari `canSeeOrder` va `canChangeStatus`da.

## Tarix va tashriflar

- Boshqaruvdagi har bir o'zgarish `audit_log`ga yoziladi, eski va yangi qiymat bilan (`src/server/changes.ts`). Kirishlar qurilma nomi va IP bilan yoziladi, xato urinishlar ham. Ko'rish: `/boshqaruv/tarix`.
- Tashriflar `visits` va `page_views`da, qidiruvlar `searches`da faqat son bo'lib turadi. Odam kunlik maxfiy son bilan yasalgan iz orqali bir marta sanaladi, IP, ism va telefon yozilmaydi, 400 kundan keyin o'chadi. Ko'rish: `/boshqaruv/tashriflar`.

## Hisobot

`src/server/analytics.ts` har bo'lim uchun ko'rsatkich va jadvallarni tayyorlaydi, `/boshqaruv/hisobot` va Excel fayli (`report-file.ts`) aynan shuni ko'rsatadi. Yangi jadval qo'shilsa, ikkalasida ham chiqadi. Oldingi davr: bevosita undan oldingi shuncha kun.

“Qayerda nima sotildi” bo'limi `breakdown.ts`da bitta so'rov bilan hamma kesimni oladi: tovar, razmer, rang, do'kon, viloyat, tuman, sotgan xodim, kanal. Sotgan xodim: telefonda buyurtmani ochgan, saytdan kelganida uni tasdiqlagan.

## Bonus, promo-kod va savat eslatmasi

- Hisob `src/lib/offers.ts`da, bonus daftari `src/server/bonus.ts`da. Jami = tovarlar − promo − bonus + yetkazish. Chegirma har qatorga bo'lib yoziladi (`promo_off`, `bonus_off`), shunda qaytarishda pul pul bo'lib, bonus bonus bo'lib qaytadi va foyda to'g'ri chiqadi.
- 1 bonus = 1 so'm, tovar topshirilganda yoziladi, muddati yaqini birinchi sarflanadi. Boshlang'ich qoida: 3% beriladi, xaridning 30% gacha to'lanadi, 365 kun yashaydi. Egasi `/boshqaruv/bonus`da o'zgartiradi.
- Bonusni faqat kabinetiga kirgan xaridor o'z raqamiga ishlatadi, telefon buyurtmasida esa xodim.
- Savat eslatmasi `cart-reminders.ts`, har kuni `/ishlar/savat` (06:00 UTC = 11:00 Toshkent): Telegram orqali kirgan xaridorga, haftasiga ko'pi bilan bitta.

## Filtr, savol-javob va xabarlar

- Filtrlar manzilda turadi (`src/lib/filters.ts`), ro'yxat serverda chiziladi. Razmer va do'kon bitta o'lchamda uchrashishi kerak: 38 razmer aynan tanlangan do'konda bo'lsa chiqadi. Hech narsani ajratmaydigan filtr (hamma tovar sotuvda) ko'rsatilmaydi.
- Tovar va bo'lim ostidagi savollar bazadagi hozirgi ma'lumotdan yig'iladi (`src/server/faq.ts`). Bilinmagan narsa haqida savol chiqmaydi: yuvish yozilmagan bo'lsa, "Qanday yuviladi?" ham yo'q.
- `/kabinet/xabarlar`: oxirgi 30 kundagi buyurtma holati, sevimlilar narxi tushishi va tugagan razmerning qayta kelishi. Alohida jadval yo'q, tayyor tarixdan o'qiladi (`src/server/notices.ts`).
- Texnik ishlar (`src/server/closed.ts`): egasi Sozlamalarda saytni yopadi, vaqti o'tsa sayt o'zi ochiladi.

## Tovar ma'lumoti

- O'lchamlar (`products.measures`) razmer bo'yicha, santimetrda; qaysi joyi so'ralishini kategoriya belgilaydi. Model bo'yi rang bo'yicha. Razmer maslahatini xodim yozadi, yozmasa sharhlardan chiqadi (kamida 3 ta, yarmidan ko'pi bir xil bo'lsa).
- Video MP4 (H.264), 30 soniya va 24 MB gacha. Brauzer 3 MB lik bo'laklarda yuboradi, suratga olingan joy fayldan o'chiriladi.
- Mato, fasl va o'lcham Excel faylda ham bo'lishi mumkin: ustun nomi xususiyat nomi bilan bir xil yoziladi.

## Bosh sahifa

`/boshqaruv/bosh-sahifa` da ("sayt" huquqi) qismlar tartibi, sarlavhasi, joyi (sayt, ilova yoki ikkalasi) va kunlari tanlanadi, tovarlar qatori va e'lon qo'shiladi. "Ilova" deganda telefonga o'rnatilgan ilova va Telegram ichidagi do'kon tushuniladi, ajratish CSS'da (`.only-site`, `.only-app`).

O'zi to'ladiganlari: banner yo'q bo'lsa, chegirma va yangi tovarlardan yig'iladi; kun tovari, obraz va ona-bola to'plami har kuni almashadi; to'plamga shart berilsa (`collections.rule`), mos tovar o'zi kiradi va chiqadi.

Sovg'alar (`/sovgalar`) va ona-bola to'plamlari (`/ona-bola`) alohida sahifa. To'plamning bitta tovari tugasa, u saytdan yashirinadi. "Bugun do'kondan olaman" yopilishga bir soat qolguncha chiqadi (`src/lib/opening.ts`), ish vaqti "Har kuni 9:00–21:00" ko'rinishida yozilgan bo'lishi kerak.

## Matnli qidiruv

`src/lib/search.ts` xotiradagi ro'yxatdan qidiradi: lotin va kirill, imlo xatosi, qo'shimchalar, ruscha-inglizcha nomlar (`src/lib/synonyms.ts`), gapdagi yosh, jins, narx va fasl. Do'konning o'z so'zlari va topilmagan qidiruvlar: `/boshqaruv/qidiruv-sozlari`.

## Surat bo'yicha qidiruv

Tashqi xizmatsiz ishlaydi: suratdagi kiyimning rangi va umumiy shakli solishtiriladi (`src/lib/photo-features.ts`). Kiyim turini tanimaydi, shuning uchun xaridor bo'limni o'zi tanlay oladi. Yangi suratlar yuklanganda hisoblanadi, eskilari uchun `npm run photos:index`. Xaridor surati saqlanmaydi.

## Qidiruv va AI (SEO, GEO, AEO)

`NAMUNA=1` turganda sayt qidiruvdan yopiq (noindex, bo'sh sitemap, AI robotlariga taqiq). `NAMUNA` olib tashlansa, o'zi ochiladi. `src/lib/seo.ts` schema.org ma'lumotini, `src/server/seo.ts` sahifa tavsiflari va `llms.txt`ni bazadan yasaydi. Ma'lumotga faqat sahifada ko'rinadigan narsa kiradi, namuna sharhlar bahoga qo'shilmaydi. Egasi uchun sahifa: `/boshqaruv/topilish`.

## Tillar

O'zbekcha manzil old qo'shimchasiz, ruscha `/ru/...`, inglizcha `/en/...`. Boshqaruv tili alohida: har xodim Profil yoki kirish sahifasida o'zi tanlaydi (`staff.lang`).

- Koddagi yozuvlar o'zbekcha turadi: `t("Savatga")`. Tarjimasi `src/lib/i18n/` lug'atlarida, tarjimasi yo'q yozuv qo'shilsa, tip tekshiruvi to'xtatadi.
- Egasi yozgan matnlar (tovar, bo'lim, banner) tarjimasi `translations` jadvalida, `/boshqaruv/tarjimalar`da yoziladi. Tarjima bo'lmasa, o'zbekchasi chiqadi.
- Boshqaruv lug'ati: `staff.ts` (server), `staff-ui.ts` (brauzer), `staff-messages.ts` (xabarlar). `getT()` `src/server/staff-i18n.ts`dan, `t.say()` serverda yig'ilgan o'zbekcha gapni tarjima qiladi. Tarjimasi yo'q yozuvni `tests/staff-i18n.test.ts` topadi.
- Yangi til: `src/lib/i18n/core.ts` dagi `LANGS` va `LANG_INFO`, keyin lug'atlarga ustun.
- `npm run db:seed:translations` namuna matnlar tarjimasini yozadi.

## Telefon ilovalari

- Ikki ilova bitta saytdan o'rnatiladi: xaridorniki (`/ilova` sahifasida yo'riqnoma) va xodimniki (Boshqaruv > Profil). Nomi, rangi va belgisi sayt ko'rinishidan olinadi: `src/app/ilova.webmanifest`, `src/app/belgi`.
- `public/sw.js`: internet yo'qligida `/oflayn` ochiladi, ko'rilgan ochiq sahifalar (30 tagacha) telefonda saqlanadi. Kabinet, savat, buyurtma va boshqaruv sahifalari saqlanmaydi. Yangi ochiq bo'lim qo'shilsa, `PUBLIC` ro'yxatiga yoziladi.
- Telefonga xabar (`src/server/push.ts`): xaridor buyurtma sahifasida, xodim Profilda yoqadi. Xaridor qurilmasi faqat o'zi kuzatayotgan buyurtma xabarini oladi. Xodimniki kirishiga bog'langan: chiqsa yoki 12 soatlik muddat tugasa, bormaydi. Kalit o'zi yaratiladi, `settings` jadvalida `push` nomi bilan turadi va zaxira nusxaga kirmaydi. U o'chirilsa, hamma qurilma qaytadan yoqishi kerak.
- iPhone xabarni faqat bosh ekranga o'rnatilgan ilovaga beradi (iOS 16.4 dan).
- Shtrix-kod kamerada telefonning o'zida o'qiladi (`src/lib/scan.ts`): xaridorga `/skaner`, xodimga Qoldiq, Sanoq va buyurtmani yig'ish.

## Zaxira nusxa

Har kecha soat 3 da (Toshkent) `/ishlar/zaxira` bazaning nusxasini oladi, saqlangan joyidan qayta o'qib tekshiradi va eskilarini tozalaydi. Jadval `vercel.json`da; boshqa serverda cron shu manzilni `Authorization: Bearer $CRON_SECRET` bilan chaqiradi. Fayllar Vercel Blob'da yoki `STORAGE_DIR/zaxira`da, egasi `/boshqaruv/zaxira`dan yuklab oladi.

Qaytarish faqat yangi, bo'sh bazaga: `RESTORE_DATABASE_URL=... npm run db:restore -- allmira-....json.gz`, keyin `DATABASE_URL` o'sha bazaga o'zgartiriladi. Nusxa eski tuzilishda bo'lsa ham qaytadi: avval o'sha paytdagi migratsiyalar, keyin qolganlari bajariladi. `tests/backup.test.ts` buni haqiqiy ikkinchi bazada tekshiradi. Suratlar nusxaga kirmaydi.

## Hali yo'q

Xaridorning SMS bilan kirishi, Click/Payme, EasyPOS, ilovalarning Google Play va App Store'dagi nusxasi.

`public/namuna` ichidagi suratlar sun'iy intellekt yaratgan namuna, haqiqiy tovar emas. Yuklangan suratlar server diskida turadi (`STORAGE_DIR`); diski doimiy bo'lmagan hostingda `src/server/storage.ts` bulut omboriga ulanishi kerak.

## Telegram ichidagi do'kon

- Bot ulanganda pastki chap burchakda "Do'kon" tugmasi chiqadi (Sozlamalar, "Telegram ichidagi do'kon"). `SITE_URL` https bo'lishi shart.
- Telegram bergan imzo (`initData`) serverda bot kaliti bilan tekshiriladi va 60 daqiqa amal qiladi: `readLaunch`, `src/server/telegram.ts`.
- Brauzer tomoni: `src/components/shop/telegram.tsx`. Telegram kodi faqat Telegram ichida yuklanadi. `web.telegram.org` oynasi uchun cookie `SameSite=None; Partitioned` bilan yoziladi.

## Razmer maslahati

`src/lib/sizes.ts`: ayolga bo'y va vazndan ko'krak aylanasi taxmin qilinadi, bolaga bo'yi asosiy. Bu taxmin, brend jadvali kelsa `WOMEN_SIZES` va `CHEST` shu yerda tuzatiladi. O'lchov faqat xaridor qurilmasida turadi.

## Yuklama va himoya

- Katalog har jarayonda xotirada turadi. `catalog_version` ketma-ketligi (0017) o'zgarsa qayta yuklanadi: tovar, narx, qoldiq kabi jadvallar triggeri uni oshiradi. Kartochkaga ta'sir qiladigan yangi jadval qo'shilsa, unga ham `bump_catalog()` triggeri kerak.
- Ro'yxatda sahifasiga 36 tovar (`src/lib/pager.ts`).
- Urinishlar chegarasi `claim()` orqali: avval yoziladi, keyin sanaladi, shuning uchun bir vaqtdagi so'rovlar ham chegaradan o'tmaydi.
- Himoya sarlavhalari (CSP, HSTS, oynaga joylash) `next.config.ts` da. Yangi tashqi skript qo'shilsa, u yerga ham yoziladi.
