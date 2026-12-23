# Allmira

Ayollar va bolalar kiyimlari do'konlari tarmog'i uchun sotuv sayti va boshqaruv. Bitta Next.js ilovasi va bitta PostgreSQL bazasi.

## Ishga tushirish

Node 22+ va PostgreSQL 15+ kerak.

```sh
npm install
cp .env.example .env      # bazaning manzilini yozing
npm run db:migrate        # jadvallarni ochadi
npm run db:seed           # namuna tovarlar (faqat bo'sh bazaga), xodimlar parolini ekranga chiqaradi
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
| `src/server/stock.ts` | Qoldiqni o'zgartiradigan yagona joy: kirim, band qilish, sotish, tuzatish |
| `src/server/orders.ts` | Savat narxi, buyurtma, holatlar va ruxsatlar |
| `src/server/staff-auth.ts` | Xodim kirishi, parol, sessiya |
| `src/app/(shop)` | Sotuv sayti |
| `src/app/boshqaruv` | Boshqaruv |

## Asosiy qoidalar

- Pul so'mda, butun son. Qoldiq variant (razmer + rang) va do'kon bo'yicha yuritiladi.
- Buyurtma tushganda tovar band qilinadi, topshirilganda avval kelgan partiyadan chiqariladi, bekor bo'lsa bo'shaydi. Kuryerdagi tovar do'kon qabul qilgandan keyingina bo'shaydi.
- Narx va jami har doim serverda bazadan hisoblanadi.
- Har boshqaruv sahifasi va amali `requireStaff` bilan boshlanadi, buyurtma huquqlari `canSeeOrder` va `canChangeStatus`da.

## Hali yo'q

Jadvali tayyor, oynasi yo'q: almashtirish, do'konlar orasida ko'chirish, inventarizatsiya, kuryer pulini topshirish, reklama havolalari va banner boshqaruvi. Umuman boshlanmagan: Telegram xabari, ikkinchi tasdiq kodi, mijoz kabineti, Click/Payme, EasyPOS.

`public/namuna` ichidagi suratlar sun'iy intellekt yaratgan namuna, haqiqiy tovar emas. Yuklangan suratlar server diskida turadi (`STORAGE_DIR`); diski doimiy bo'lmagan hostingda `src/server/storage.ts` bulut omboriga ulanishi kerak.
