import { priceText } from "@/lib/i18n/core";
import { getReturnDays, getZones } from "./content";
import { inStock, type Card, type getProductDetails, type getStores } from "./catalog";
import type { getT } from "./i18n";
import { lastDay } from "./marketing";
import type { Review } from "./reviews";
import { getShownText } from "./site";

type T = Awaited<ReturnType<typeof getT>>;
type Store = Awaited<ReturnType<typeof getStores>>[number];
type Product = NonNullable<Awaited<ReturnType<typeof getProductDetails>>>;
export type Question = { title: string; text: string };

/** Shuncha xaridor razmerini baholamaguncha foiz yozilmaydi: ikki kishidan 50% chiqishi chalg'itadi */
const FIT_MIN = 3;
const unique = (list: string[]) => [...new Set(list)];
const storesOf = (cards: Card[], stores: Store[]) => stores.filter((s) => cards.some((c) => c.variants.some((v) => (v.stores[s.id] ?? 0) > 0)));
const sizesOf = (cards: Card[]) => {
  const values = cards.flatMap((c) => c.variants.filter((v) => v.available > 0).flatMap((v) => v.values)).sort((a, b) => a.sort - b.sort || a.valueId - b.valueId);
  return unique(values.map((x) => x.value));
};
/** Xususiyatni egasi o'z qo'li bilan qo'shadi, shuning uchun nomining boshiga qaraladi: "mato", "x-yuvish" */
const factOf = (product: Product, word: RegExp) => product.facts.find((x) => word.test(x.slug))?.value;

/** Tovar sahifasidagi tayyor javoblar. Hammasi bazadagi hozirgi ma'lumotdan, bilinmagan narsa haqida savol chiqmaydi */
export async function productFaq(t: T, { product, own, reviews, stores, exchangeDays }: { product: Product; own: Card[]; reviews: Review[]; stores: Store[]; exchangeDays: number }) {
  const zones = await getZones();
  const sizes = unique(own.flatMap((c) => c.variants.filter((v) => v.available > 0 && v.label).map((v) => v.label)));
  const cheapest = Math.min(...own.map((c) => c.price));
  const shops = storesOf(own, stores);
  const colors = unique(own.filter(inStock).flatMap((c) => (c.color ? [c.color.name] : [])));
  const fits = reviews.filter((r) => r.fit);
  const percent = (fit: string) => Math.round((fits.filter((r) => r.fit === fit).length / fits.length) * 100);
  const sale = own.find((c) => c.onSale && c.saleUntil);
  const [wash, fabric, season] = [factOf(product, /yuv|parvarish/), factOf(product, /mato|tarkib/), factOf(product, /fasl|mavsum/)];
  const policy = product.category.returnPolicy;
  const list: (Question | false | "" | undefined)[] = [
    {
      title: t("{name} narxi qancha?", { name: product.name }),
      text: `${priceText(t, cheapest, own.some((c) => c.priceVaries || c.price !== cheapest))}. ${sizes.length ? t("Hozir bor razmerlar: {join}.", { join: sizes.join(", ") }) : own.some(inStock) ? t("Hozir sotuvda bor.") : t("Hozir tugagan.")}`,
    },
    sale && { title: t("Chegirma qachongacha?"), text: t("{day}gacha. Keyin narxi {som} bo'ladi.", { day: t.day(lastDay(new Date(sale.saleUntil!))), som: t.som(sale.regularPrice) }) },
    shops.length > 0 && { title: t("Qaysi do'konda bor?"), text: t("Hozir shu do'konlarda bor: {list}. Razmerni tanlasangiz, har do'konda nechta borligi chiqadi.", { list: shops.map((s) => s.name).join(", ") }) },
    colors.length > 1 && { title: t("Qanday ranglari bor?"), text: t("Hozir bor ranglar: {list}.", { list: colors.join(", ").toLowerCase() }) },
    fits.length >= FIT_MIN && {
      title: t("Razmeri mos keladimi?"),
      text: t("Razmerni baholagan {n} ta xaridorning {same}% i aynan mos, {small}% i kichik, {large}% i katta keldi degan.", { n: fits.length, same: percent("true"), small: percent("small"), large: percent("large") }),
    },
    fabric && { title: t("Matosi qanday?"), text: `${fabric}.` },
    wash && { title: t("Qanday yuviladi?"), text: `${wash}. ${t("Kiyimning ichidagi yorliqqa ham qarang.")}` },
    season && { title: t("Qaysi faslga mos?"), text: `${season}.` },
    own.some((c) => c.variants.some((v) => v.available <= 0)) && {
      title: t("Menga keragi tugagan bo'lsa-chi?"), text: t("Tugagan razmerni bosib, telefoningizni qoldiring. Kelsa, operator qo'ng'iroq qiladi."),
    },
    zones.length > 0 && { title: t("Yetkazish qancha turadi?"), text: t("Hududga qarab {som}dan. Do'kondan olib ketish bepul.", { som: t.som(Math.min(...zones.map((z) => z.price))) }) },
    { title: t("Buyurtma qilsam, do'konda kiyib ko'rsam bo'ladimi?"), text: t("Ha. Buyurtmada Do'kondan olamanni tanlang, kiyib ko'rib, keyin to'laysiz.") },
    exchangeDays > 0 && { title: t("Razmeri to'g'ri kelmasa nima qilaman?"), text: t("{n} kun ichida boshqa razmerga almashtirasiz. Buyurtma sahifasidagi Almashtirish tugmasini bosing.", { n: exchangeDays }) },
    policy === "exchange_only" && { title: t("Pulini qaytarib olsam bo'ladimi?"), text: t("Bu tovar faqat boshqa razmerga almashtiriladi.") },
    policy === "defect_only" && { title: t("Almashtirsa yoki qaytarsa bo'ladimi?"), text: t("Bu tovar faqat nuqsoni bo'lsa qabul qilinadi.") },
  ];
  return list.filter((x): x is Question => Boolean(x));
}

/** Bo'lim va do'kon sahifasi ostidagi savollar: narx, razmer, qayerda borligi */
export async function listingFaq(t: T, title: string, cards: Card[], stores: Store[]) {
  const shown = cards.filter(inStock);
  if (!shown.length) return [];
  const [zones, days] = await Promise.all([getZones(), getReturnDays()]);
  const prices = shown.map((c) => c.price), sizes = sizesOf(shown), shops = storesOf(shown, stores);
  const onSale = new Set(shown.filter((c) => c.onSale).map((c) => c.productId)).size;
  const list: (Question | false)[] = [
    { title: t("{title}: narxi qancha?", { title }), text: t("{from}dan {to}gacha. Hozir {n} ta tovar bor.", { from: t.som(Math.min(...prices)), to: t.som(Math.max(...prices)), n: new Set(shown.map((c) => c.productId)).size }) },
    sizes.length > 1 && { title: t("Qaysi razmerlar bor?"), text: t("Hozir bor razmerlar: {join}.", { join: sizes.join(", ") }) },
    onSale > 0 && { title: t("Hozir chegirma bormi?"), text: t("Ha, {n} ta tovar chegirmada.", { n: onSale }) },
    shops.length > 1 && { title: t("Qayerda kiyib ko'rsa bo'ladi?"), text: t("Shu do'konlarda: {list}. Buyurtmada Do'kondan olamanni tanlang, kiyib ko'rib, keyin to'laysiz.", { list: shops.map((s) => s.name).join(", ") }) },
    zones.length > 0 && { title: t("Yetkazish qancha turadi?"), text: t("Hududga qarab {som}dan. Do'kondan olib ketish bepul.", { som: t.som(Math.min(...zones.map((z) => z.price))) }) },
    days > 0 && { title: t("Razmeri to'g'ri kelmasa nima qilaman?"), text: t("{n} kun ichida boshqa razmerga almashtirasiz. Buyurtma sahifasidagi Almashtirish tugmasini bosing.", { n: days }) },
  ];
  return list.filter((x): x is Question => Boolean(x));
}

/** "Savollar" sahifasidan bitta mavzu. Egasi mavzuni o'chirsa yoki nomini o'zgartirsa, bo'sh keladi */
export const faqTopic = async (topic: string) => (await getShownText("savollar")).parts.filter((p) => p.topic === topic);
