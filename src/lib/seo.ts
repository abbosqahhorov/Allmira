import type { Card } from "@/server/catalog";
import type { Contacts } from "@/server/contacts";
import type { TextPart } from "./page-texts";

/**
 * Qidiruv tizimi va AI yordamchi o'qiydigan ma'lumot (schema.org).
 * Qoida: bu yerga faqat sahifada ko'rinib turgan va bazadan olingan narsa yoziladi.
 */
export const siteUrl = (path = "/") => new URL(path, process.env.SITE_URL ?? "http://localhost:3000").href;
/** Sinov sayti qidiruvga yopiq. NAMUNA olib tashlansa, sayt o'zi ochiladi */
export const isOpenToSearch = () => process.env.NAMUNA !== "1";

type Node = Record<string, unknown>;
const SCHEMA = "https://schema.org";
const ref = (path: string, id: string) => `${siteUrl(path)}#${id}`;

/** Tavsif: ortiqcha bo'shliqsiz, so'z o'rtasidan kesilmagan */
export function clip(text: string, max = 160) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max / 2)).replace(/[\s,.;:]+$/, "")}…`;
}

export const breadcrumbs = (items: [name: string, path: string][], home = "Asosiy"): Node => ({
  "@context": SCHEMA, "@type": "BreadcrumbList",
  itemListElement: [[home, "/"] as const, ...items].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: siteUrl(path) })),
});

export const faqPage = (items: Pick<TextPart, "title" | "text">[]): Node => ({
  "@context": SCHEMA, "@type": "FAQPage",
  mainEntity: items.map((q) => ({ "@type": "Question", name: q.title, acceptedAnswer: { "@type": "Answer", text: q.text } })),
});

export const itemList = (name: string, cards: Pick<Card, "slug" | "name" | "productId">[]): Node => ({
  "@context": SCHEMA, "@type": "ItemList", name,
  itemListElement: [...new Map(cards.map((c) => [c.productId, c])).values()].slice(0, 50)
    .map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, url: siteUrl(`/tovar/${c.slug}`) })),
});

export function organization(shop: { name: string; description: string; logo: string | null; contacts: Contacts }): Node[] {
  const { contacts } = shop;
  return [
    {
      "@context": SCHEMA, "@type": "OnlineStore", "@id": ref("/", "tashkilot"), name: shop.name, url: siteUrl(), description: shop.description,
      logo: siteUrl(shop.logo ?? "/icon"), sameAs: [contacts.telegram, contacts.instagram].filter(Boolean),
      ...(contacts.phone && { telephone: contacts.phone, contactPoint: { "@type": "ContactPoint", contactType: "customer service", telephone: contacts.phone, areaServed: "UZ" } }),
    },
    { "@context": SCHEMA, "@type": "WebSite", "@id": ref("/", "sayt"), name: shop.name, url: siteUrl(), inLanguage: "uz", publisher: { "@id": ref("/", "tashkilot") } },
  ];
}

type Store = { id: number; name: string; address: string; landmark: string; phone: string; hours: string; mapUrl: string };
/** Yangi do'kon ochilganda turadigan yozuv, haqiqiy manzil emas */
export const hasAddress = (s: Pick<Store, "address">) => Boolean(s.address) && !/kiritilmagan|не указан|not added/i.test(s.address);
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** "Har kuni 9:00–21:00" kabi aniq yozuvgina o'tadi, boshqasini taxmin qilmaymiz */
export function openingHours(hours: string) {
  const found = hours.trim().match(/^(?:har kuni|ежедневно|daily)\s+(\d{1,2}):(\d{2})\s*[–—-]\s*(\d{1,2}):(\d{2})$/i);
  if (!found) return undefined;
  const time = (h: string, m: string) => `${h.padStart(2, "0")}:${m}`;
  return { "@type": "OpeningHoursSpecification", dayOfWeek: DAYS, opens: time(found[1]!, found[2]!), closes: time(found[3]!, found[4]!) };
}

export const storeNode = (s: Store, shopName: string): Node | null => hasAddress(s) ? {
  "@context": SCHEMA, "@type": "ClothingStore", "@id": ref(`/dokonlar/${s.id}`, "dokon"), name: `${shopName}, ${s.name}`, url: siteUrl(`/dokonlar/${s.id}`), image: siteUrl("/og"),
  address: { "@type": "PostalAddress", streetAddress: s.address, addressCountry: "UZ" },
  telephone: s.phone || undefined, hasMap: s.mapUrl || undefined, openingHoursSpecification: openingHours(s.hours),
  currenciesAccepted: "UZS", parentOrganization: { "@id": ref("/", "tashkilot") },
} : null;

type Product = { id: number; slug: string; name: string; description: string; brand: string | null; code: string; category: string; facts: { name: string; value: string }[]; barcodes: Record<number, string> };
type ReviewLike = { rating: number; text: string; customerName: string; createdAt: Date; isSample: boolean };

/** Har rang va razmer alohida narx va qoldiq bilan. Namuna sharhlar hisobga kirmaydi */
export function productNode(p: Product, cards: Card[], reviews: ReviewLike[], exchangeDays: number, refunds: boolean): Node {
  const real = reviews.filter((r) => !r.isSample);
  const shared = {
    description: p.description || p.name, category: p.category,
    brand: p.brand ? { "@type": "Brand", name: p.brand } : undefined,
    additionalProperty: p.facts.filter((f) => f.value !== p.brand).map((f) => ({ "@type": "PropertyValue", name: f.name, value: f.value })),
    aggregateRating: real.length
      ? { "@type": "AggregateRating", ratingValue: Math.round((real.reduce((s, r) => s + r.rating, 0) / real.length) * 10) / 10, reviewCount: real.length }
      : undefined,
    review: real.length ? real.slice(0, 5).map((r) => ({
      "@type": "Review", author: { "@type": "Person", name: r.customerName }, datePublished: r.createdAt.toISOString().slice(0, 10),
      reviewBody: r.text || undefined, reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 },
    })) : undefined,
  };
  const policy = exchangeDays > 0 ? {
    "@type": "MerchantReturnPolicy", applicableCountry: "UZ", returnPolicyCategory: `${SCHEMA}/MerchantReturnFiniteReturnWindow`,
    merchantReturnDays: exchangeDays, refundType: `${SCHEMA}/${refunds ? "FullRefund" : "ExchangeRefund"}`, returnMethod: `${SCHEMA}/ReturnInStore`, merchantReturnLink: siteUrl("/almashtirish"),
  } : undefined;
  const variants = cards.flatMap((card) => card.variants.map((v) => ({
    "@type": "Product", name: [p.name, card.color?.name, v.label].filter(Boolean).join(", "), sku: `${p.code}-${v.id}`, gtin: p.barcodes[v.id],
    image: card.photos.map((x) => siteUrl(x)), color: card.color?.name, size: v.label || undefined,
    offers: {
      "@type": "Offer", url: siteUrl(card.href), priceCurrency: "UZS", price: v.price, itemCondition: `${SCHEMA}/NewCondition`,
      availability: `${SCHEMA}/${v.available > 0 ? "InStock" : "OutOfStock"}`,
      priceValidUntil: v.saleUntil?.slice(0, 10), hasMerchantReturnPolicy: policy, seller: { "@id": ref("/", "tashkilot") },
    },
  })));
  const own = { "@context": SCHEMA, "@id": ref(`/tovar/${p.slug}`, "tovar"), url: siteUrl(`/tovar/${p.slug}`) };
  if (variants.length === 1) return { ...variants[0], ...shared, ...own, name: p.name };
  const variesBy = [cards.length > 1 && `${SCHEMA}/color`, cards.some((c) => c.variants.length > 1) && `${SCHEMA}/size`].filter(Boolean);
  return { ...own, "@type": "ProductGroup", name: p.name, productGroupID: p.code, image: cards.flatMap((c) => c.photos.slice(0, 1)).map((x) => siteUrl(x)), ...shared, variesBy, hasVariant: variants };
}

/** Zavod shtrix-kodi. 20 bilan boshlanadigani do'konning ichki kodi, u tashqariga chiqmaydi */
export function isFactoryCode(code: string) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code) || (code.length === 13 && code.startsWith("2"))) return false;
  const digits = [...code].map(Number).reverse();
  return digits.reduce((sum, d, i) => sum + d * (i % 2 ? 3 : 1), 0) % 10 === 0;
}
