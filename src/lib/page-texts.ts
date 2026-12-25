import { isPlaceOnSite, type Place } from "./home";
/** Saytdagi matnlar. Egasi "Sayt matnlari"da o'zgartirmaguncha shu yerdagilar chiqadi */
export type TextPart = { group?: string; title: string; text: string };
export type PageText = { parts: TextPart[]; approved: boolean };
type Definition = {
  name: string;
  /** Saytdagi sahifasi */
  path: string;
  /** fixed: qismlar soni o'zgarmaydi. list: qo'shib, olib tashlasa bo'ladi. faq: savollar guruhlarga bo'linadi */
  kind: "fixed" | "list" | "faq";
  /** Birinchi shuncha qismni olib tashlab bo'lmaydi: sahifaning boshi */
  keep?: number;
  help: string;
  /** Har qism nima ekani, sarlavhasidan bilinmasa */
  labels?: string[];
  /** Sarlavhasi saytda chiqmaydigan qismlar */
  noTitle?: number[];
  legal?: boolean;
  parts: TextPart[];
};

const faq = (group: string, items: [string, string][]): TextPart[] => items.map(([title, text]) => ({ group, title, text }));
const list = (items: [string, string][]): TextPart[] => items.map(([title, text]) => ({ title, text }));

export const PAGE_TEXTS = {
  umumiy: {
    name: "Umumiy yozuvlar", path: "/", kind: "fixed",
    help: "Google'da va saytning pastida chiqadigan yozuvlar. Telefon va havolalar Sozlamalarda.",
    labels: ["Google va brauzerda chiqadigan sarlavha va tavsif", "Sayt pastida, logotip ostida", "Sayt pastida, Telegram qatori"], noTitle: [1],
    parts: list([
      ["Allmira: ayollar va bolalar kiyimlari", "Ayollar va bolalar kiyimlari. Uyga yetkazamiz yoki do'kondan olib ketasiz, pulni tovarni olganda to'laysiz."],
      ["Allmira", "Ayollar va bolalar kiyimlari do'konlari tarmog'i"],
      ["Yangi tovarlar Telegram'da", "Yangi kelgan kiyimlar narxi va razmerlari bilan."],
    ]),
  },
  afzallik: {
    name: "Afzalliklar qatori", path: "/", kind: "fixed", help: "Bosh sahifadagi to'rtta qisqa yozuv. {yetkazish} o'rniga xaridor hududidagi muddat va narx chiqadi.",
    parts: list([["Uyga yetkazish", "{yetkazish}"], ["Do'kondan olish", "Bepul, kiyib ko'rib olasiz"], ["Razmer almashtirish", "{kun} kun ichida"], ["Olganda to'lash", "Naqd yoki karta"]]),
  },
  haqimizda: {
    name: "Biz haqimizda", path: "/haqimizda", kind: "list", keep: 1, help: "Birinchi qism suratning yonida chiqadi, qolganlari pastda kartochka bo'ladi.",
    parts: list([
      ["Biz haqimizda", "Allmira ayollar va bolalar kiyimlari do'konlari tarmog'i. Tovarni saytdan tanlab, uyga buyurtma qilsangiz ham, do'konga kelib kiyib ko'rsangiz ham bo'ladi."],
      ["Bir joyda", "Ona va bola kiyimi bitta buyurtmada"],
      ["Kiyib ko'rib", "Do'konda ko'rib, keyin to'laysiz"],
      ["Almashtirish oson", "Razmer to'g'ri kelmasa, {kun} kun ichida almashtirasiz"],
    ]),
  },
  savollar: {
    name: "Ko'p so'raladigan savollar", path: "/savollar", kind: "faq", help: "{narx} o'rniga eng arzon yetkazish narxi, {kun} o'rniga almashtirish muddati chiqadi.",
    parts: [
      ...faq("Yetkazish", [
        ["Buyurtma necha kunda keladi?", "Muddat hududga bog'liq, u Yetkazish va to'lov sahifasida yozilgan. Kunni buyurtma berishda o'zingiz tanlaysiz."],
        ["Yetkazish qancha turadi?", "Hududga qarab {narx}dan. Do'kondan olib ketish bepul."],
        ["Buyurtmam qayerdaligini qanday bilaman?", "Buyurtmam qayerda sahifasiga buyurtma raqami va telefoningizni yozing. Shu qurilmadan bergan buyurtmalaringiz Kabinetda ham turadi."],
        ["Kelishilgan kuni uyda bo'lmasam-chi?", "Operator siz bilan bog'lanib, yangi kunni kelishadi."],
        ["Tovarlar har xil do'konda bo'lsa, bitta buyurtma qilsam bo'ladimi?", "Ha. Buyurtmani do'konlardan o'zimiz yig'amiz, yetkazish narxi bir marta olinadi."],
      ]),
      ...faq("To'lov", [
        ["Pulni qachon to'layman?", "Tovarni olganda, naqd yoki karta bilan."],
        ["Narx o'zgarsa nima bo'ladi?", "Buyurtma bergan paytdagi narx saqlanadi."],
        ["Karta raqamimni saytga yozishim kerakmi?", "Yo'q. Sayt karta raqamini so'ramaydi. Karta bilan tovarni olganda to'laysiz."],
        ["Chegirma qachon tugashini qayerdan bilaman?", "Tugash vaqti belgilangan bo'lsa, u tovar sahifasidagi savol-javoblarda yozilgan bo'ladi."],
      ]),
      ...faq("Almashtirish", [
        ["Razmeri to'g'ri kelmasa nima qilaman?", "{kun} kun ichida boshqa razmerga almashtirasiz. Buyurtma sahifasidagi Almashtirish tugmasini bosing, tovarni do'konga olib boring yoki kuryerga bering."],
        ["Tovar qanday holatda bo'lishi kerak?", "Kiyilmagan va yorlig'i olinmagan bo'lsin."],
        ["Pulni qaytarib olsam bo'ladimi?", "Bu tovar turiga bog'liq. Almashtirish yoki qaytarish sahifasida shu tovar uchun nima mumkinligi ko'rinadi."],
        ["So'rovim qabul qilinganini qayerdan bilaman?", "Buyurtma sahifasida so'rovning holati ko'rinib turadi."],
      ]),
      ...faq("Buyurtma", [
        ["Ro'yxatdan o'tish shartmi?", "Yo'q. Ism va telefon raqami yetadi."],
        ["Buyurtma qilsam, do'konda kiyib ko'rsam bo'ladimi?", "Ha. Buyurtmada Do'kondan olamanni tanlang, kiyib ko'rib, keyin to'laysiz."],
        ["Buyurtmani bekor qilsam bo'ladimi?", "Ha. Operator buyurtmani tasdiqlash uchun qo'ng'iroq qilganda ayting yoki bizga o'zingiz yozing."],
        ["Sovg'a qilib o'rab berasizmi?", "Ha. Buyurtma berishda Sovg'a qilib o'rab bering degan joyni belgilang."],
        ["Kiyimni surat bo'yicha topsa bo'ladimi?", "Ha. Qidiruvdagi surat belgisini bosib, kiyim suratini yuklang. Sayt rangi va shakli o'xshashlarini ko'rsatadi."],
      ]),
      ...faq("Razmer", [
        ["Razmerimni qanday tanlayman?", "Razmer jadvalida ko'krak, bel va son o'lchami bor. Bo'y va o'lchamingizni yozsangiz, sayt mos razmerni o'zi aytadi."],
        ["Faqat menga mos kiyimlarni ko'rsam bo'ladimi?", "Ha. Katalogda Faqat mening razmerim tugmasini yoqing va razmeringizni bir marta belgilang."],
        ["Razmerim tugagan bo'lsa-chi?", "Tovar sahifasida tugagan razmerni bosib, telefoningizni qoldiring. Kelsa, operator qo'ng'iroq qiladi."],
      ]),
      ...faq("Kabinet", [
        ["Kabinetga qanday kiraman?", "Telegram orqali, parol kerak emas. Shundan keyin buyurtmalaringiz hamma qurilmangizda ko'rinadi."],
        ["Savatim boshqa telefonda nega ko'rinmaydi?", "Savat, sevimlilar va manzillar shu qurilmaning o'zida saqlanadi."],
        ["Ma'lumotlarimni qanday o'chiraman?", "Kabinetdagi Ma'lumotlarim sahifasida shu qurilmadagi ma'lumotni o'chirasiz. Buyurtma ma'lumoti uchun bizga yozing."],
      ]),
      ...faq("Do'konlar", [
        ["Tovar qaysi do'konda borligini qanday bilaman?", "Tovar sahifasida razmerni tanlang, har do'kondagi soni chiqadi. Katalogda do'kon bo'yicha filtr ham bor."],
      ]),
    ],
  },
  parvarish: {
    name: "Kiyimni parvarish qilish", path: "/parvarish", kind: "list", help: "Umumiy maslahatlar. Aniq tovarning yuvilishi tovar sahifasida, ma'lumotlar qatorida yoziladi.",
    parts: list([
      ["Avval yorliqqa qarang", "Kiyimning ichidagi yorliqda yuvish harorati va dazmollash belgilari bor. Maslahatlarimiz yorliqdagidan farq qilsa, yorliqqa amal qiling."],
      ["Ranglarini ajrating", "Oq, rangli va to'q kiyimlarni alohida yuving. To'q rangli yangi kiyimni birinchi marta albatta alohida yuving."],
      ["Teskarisini ag'daring", "Gulli va to'q rangli kiyimni teskari ag'darib, tugma va zanjirini yopib yuvsangiz, rangi uzoqroq saqlanadi."],
      ["Trikotaj", "Iliq emas, salqin suvda, burab siqmasdan yuving. Osmang, tekis joyga yozib quriting, aks holda cho'ziladi."],
      ["Bolalar kiyimi", "Yangi kiyimni birinchi kiydirishdan oldin yuving va yaxshilab chaying."],
      ["Dog' tushsa", "Dog'ni qurishini kutmasdan salqin suvda yuving. Dog' ketkazuvchini avval ko'rinmaydigan joyida sinab ko'ring."],
    ]),
  },
  almashtirish: {
    name: "Almashtirish va qaytarish", path: "/almashtirish", kind: "fixed", labels: ["1-qadam", "2-qadam", "3-qadam", "Shartlar", "Pul qaytarish"], help: "Birinchi uchtasi qadamlar, keyingi ikkitasi shartlar. {kun} o'rniga almashtirish muddati chiqadi.",
    parts: list([
      ["So'rov yuboring", "Buyurtma sahifasida Almashtirish yoki qaytarish tugmasini bosing, kerakli razmerni tanlang."],
      ["Tovarni bering", "Tanlagan do'koningizga olib boring yoki kuryerga topshiring."],
      ["Yangisini oling", "Shu tovarning boshqa razmeri beriladi. Uning narxi boshqa bo'lsa, farqi oldindan ko'rinadi."],
      ["Qabul qilamiz", "{kun} kun ichida, kiyilmagan, yorlig'i olinmagan tovarni."],
      ["Pul qaytarish", "Do'kon tovarni ko'rib chiqqandan keyin naqd yoki kartaga qaytariladi."],
    ]),
  },
  yetkazish: {
    name: "Yetkazish va to'lov", path: "/yetkazish", kind: "fixed", help: "Hududlar jadvali Yetkazish hududlari bo'limidan olinadi, bu yerda uning ostidagi ikki matn.",
    parts: list([
      ["Do'kondan olish", "Bepul. Buyurtma tayyor bo'lgach, sahifangizda olib ketish kodi chiqadi. Do'konda kiyib ko'rib, keyin to'laysiz."],
      ["To'lov", "Pulni tovarni olganda to'laysiz: naqd yoki karta bilan. Narx buyurtma bergan paytdagidek qoladi."],
    ]),
  },
  ish: {
    name: "Ish joylari", path: "/ish", kind: "list", keep: 1, help: "Birinchi qism umumiy matn, qolganlari lavozimlar. Lavozim matniga talab va maoshni yozsangiz bo'ladi.",
    parts: list([
      ["Bizda ishlang", "Ariza qoldiring. Mos ish joyi ochilsa, sizga qo'ng'iroq qilamiz. Talablar va maoshni suhbatda aytamiz."],
      ["Sotuvchi-maslahatchi", ""], ["Kuryer", ""], ["Operator", ""],
    ]),
  },
  oferta: {
    name: "Ommaviy oferta", path: "/oferta", kind: "list", legal: true, help: "Rasmiy hujjat. {kun} o'rniga almashtirish muddati chiqadi.",
    parts: list([
      ["Umumiy qoidalar", "Bu hujjat Allmira do'konlari va saytdan buyurtma bergan xaridor o'rtasidagi kelishuv. Xaridor buyurtmani tasdiqlaganda shu qoidalarga rozi bo'ladi."],
      ["Buyurtma berish", "Buyurtma uchun ism va telefon raqami yetadi. Operator qo'ng'iroq qilib, tovar va manzilni aniqlaydi, shundan keyin buyurtma tasdiqlanadi."],
      ["Narx va to'lov", "Narx so'mda ko'rsatiladi va buyurtma bergan paytdagidek qoladi. To'lov tovarni olganda, naqd yoki karta bilan qilinadi."],
      ["Yetkazish", "Hududlar, narx va muddat Yetkazish va to'lov sahifasida yozilgan. Do'kondan olib ketish bepul."],
      ["Almashtirish va qaytarish", "Kiyilmagan va yorlig'i olinmagan tovar {kun} kun ichida almashtiriladi yoki qaytariladi. Pul do'kon tovarni ko'rib chiqqandan keyin qaytadi."],
      ["Tomonlarning javobgarligi", "Nizo chiqsa, avval kelishib hal qilinadi, kelishilmasa O'zbekiston Respublikasi qonunlari bo'yicha ko'riladi."],
      ["Rekvizitlar", "Yuridik nom, STIR, manzil va telefon bu yerga yoziladi."],
    ]),
  },
  maxfiylik: {
    name: "Shaxsiy ma'lumotlar", path: "/maxfiylik", kind: "list", legal: true, help: "Rasmiy hujjat. Sayt haqiqatda nima yig'sa, shu yozilsin.",
    parts: list([
      ["Nimalarni yig'amiz", "Buyurtma uchun ism, telefon, yetkazish manzili va buyurtmalar tarixi. Savol, sharh yoki xabar yozsangiz, uning matni. Telegram orqali kirsangiz, Telegram'dagi ismingiz, raqamingiz va hisob raqami."],
      ["Nima uchun", "Buyurtmani yetkazish, almashtirish va savolingizga javob berish uchun."],
      ["Kim ko'radi", "Do'kon xodimlari va shu buyurtmani olib boradigan kuryer. Kuryer faqat o'ziga berilgan buyurtmalarni ko'radi."],
      ["Qurilmangizda turadigani", "Savat, sevimlilar, ko'rilgan tovarlar, razmerlar, saqlangan manzil va buyurtmalaringiz havolasi shu brauzerda saqlanadi. Reklama havolasidan kirsangiz, qaysi reklama ekani ham yoziladi."],
      ["Tashriflar hisobi", "Sayt qaysi sahifa necha marta ochilgani, qurilma turi (telefon yoki kompyuter), til va qaysi saytdan kelganini sanaydi. Savatga qo'shilgan tovarlar va qidirilgan so'zlar ham sanaladi. Bu hisobga ism, telefon va IP manzil yozilmaydi, odamni undan tanib bo'lmaydi."],
      ["Kirgan qurilmalar", "Kabinetga kirsangiz, brauzer va qurilma nomi hamda kirgan vaqtingiz yoziladi. Ro'yxatni Kabinetda faqat siz ko'rasiz va boshqa qurilmalardan chiqa olasiz."],
      ["Bolalar ma'lumoti", "Bolaning faqat razmeri belgilanadi, ismi so'ralmaydi."],
      ["Qancha saqlaymiz", "Buyurtma ma'lumotini saqlash muddati yurist bilan kelishib yoziladi."],
      ["O'chirish", "Brauzerdagi ma'lumotni Kabinetdagi tugma bilan o'zingiz o'chirasiz. Buyurtma ma'lumotini o'chirish uchun Aloqa sahifasida yozing."],
    ]),
  },
} satisfies Record<string, Definition>;
export type PageTextId = keyof typeof PAGE_TEXTS;
export const pageDefinition = (id: PageTextId): Definition => PAGE_TEXTS[id];
export const isPageText = (id: string): id is PageTextId => Object.hasOwn(PAGE_TEXTS, id);

/** Bosh sahifa qismlari. Sarlavhasi bor qismning yozuvini ham o'zgartirsa bo'ladi. auto: nimasi o'zi yangilanadi */
export const HOME_SECTIONS = {
  hero: { name: "Banner, katalog va kun tovari", auto: "Banner qo'yilmagan bo'lsa, chegirma va yangi tovarlardan o'zi yig'iladi. Kun tovari har kuni almashadi." },
  perks: { name: "Afzalliklar qatori" },
  tiles: { name: "Bo'limlar suratlari", auto: "Bo'lim va to'plamlar o'zi chiqadi." },
  sale: { name: "Chegirmadagi tovarlar", title: "Bugungi narx", auto: "Chegirmasi kattasi birinchi. Chegirma tugasa, tovar o'zi olinadi." },
  promos: { name: "To'plamlar", auto: "Birinchi uchta to'plam. Muddati tugagani o'zi olinadi." },
  tabs: { name: "Yangi va ko'p sotilgan tovarlar", auto: "Yangi kelgan va oxirgi 90 kunda ko'p sotilganlar." },
  ages: { name: "Bola yoshi bo'yicha", title: "Bolangiz necha yoshda?", subtitle: "Yoshini bosing, faqat o'sha razmerdagi kiyimlar chiqadi", auto: "Razmeri bor bolalar kiyimlari." },
  look: { name: "Tayyor obraz", auto: "Bir nechta obraz yoqilgan bo'lsa, har kuni almashadi." },
  family: { name: "Ona-bola to'plamlari", title: "Ona va bola uchun", subtitle: "Bir xil uslubdagi kiyimlar, har birining razmeri alohida tanlanadi", auto: "Yoqilgan to'plamlar har kuni almashib turadi. Tovari tugagani chiqmaydi." },
  reviews: { name: "Xaridorlar sharhi", title: "Xaridorlar nima deydi", subtitle: "Sharhni faqat tovarni olgan mijoz yozadi", auto: "Eng yaxshi yangi sharhlar." },
  seen: { name: "Ko'rilgan tovarlar", auto: "Har xaridorga o'zi ko'rgan tovarlar." },
  stores: { name: "Do'konlar", title: "Do'konlarimiz", subtitle: "Saytda tanlang, do'konda kiyib ko'ring" },
} satisfies Record<string, { name: string; title?: string; subtitle?: string; auto?: string }>;
export type HomeSectionId = keyof typeof HOME_SECTIONS;
/** Xodim o'zi qo'shadigan qismlar: istalgancha bo'lishi mumkin */
export const HOME_EXTRAS = { qator: "Tovarlar qatori", elon: "E'lon" } as const;
export type HomeExtra = keyof typeof HOME_EXTRAS;
export type HomeSection = {
  id: string; kind: HomeSectionId | HomeExtra; show: boolean; title: string; subtitle: string;
  place: Place;
  /** Toshkent kuni, bo'sh bo'lsa cheklanmagan. until kuni ham kiradi */
  from: string; until: string;
  /** Qatorda: qaysi tovarlar. Bannerli qismda: qo'lda tanlangan kun tovari */
  source: string;
  href: string;
};

export const sectionDefinition = (kind: HomeSection["kind"]): { name: string; title?: string; subtitle?: string; auto?: string } => (kind in HOME_SECTIONS ? HOME_SECTIONS[kind as HomeSectionId] : { name: HOME_EXTRAS[kind as HomeExtra], title: "", subtitle: "" });
const isExtra = (kind: unknown): kind is HomeExtra => typeof kind === "string" && Object.hasOwn(HOME_EXTRAS, kind);

/** Saqlangan tartib. Dasturga keyin qo'shilgan qism ham yo'qolmaydi, oxirida chiqadi */
export function cleanSections(raw: unknown): HomeSection[] {
  const saved = Array.isArray(raw) ? (raw as Partial<HomeSection>[]) : [];
  const known = saved.filter((s, i) => typeof s?.id === "string" && (Object.hasOwn(HOME_SECTIONS, s.id) || isExtra(s.kind)) && saved.findIndex((x) => x?.id === s.id) === i);
  const rest = (Object.keys(HOME_SECTIONS) as HomeSectionId[]).filter((id) => !known.some((s) => s.id === id));
  return [...known, ...rest.map((id) => ({ id }) as Partial<HomeSection>)].map((s) => {
    const kind = isExtra(s.kind) ? s.kind : (s.id as HomeSectionId), own = sectionDefinition(kind);
    return {
      id: s.id!, kind, show: s.show !== false, title: s.title || (own.title ?? ""), subtitle: s.subtitle ?? own.subtitle ?? "",
      place: isPlaceOnSite(s.place) ? s.place : "hamma", from: s.from ?? "", until: s.until ?? "", source: s.source ?? "", href: s.href ?? "",
    };
  });
}

/** Bugun chiqadimi: "keyin" hali boshlanmagan, "tugagan" muddati o'tgan */
export const sectionState = (s: { from: string; until: string }, today: string) => (s.until && s.until < today ? "tugagan" : s.from && s.from > today ? "keyin" : "hozir");
