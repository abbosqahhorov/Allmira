import type { MetadataRoute } from "next";
import { LANGS, localPath } from "@/lib/i18n/core";
import { hasAddress, isOpenToSearch, siteUrl } from "@/lib/seo";
import { getAllCards, getCategories, getCollections, getStores, withDescendants } from "@/server/catalog";

const PAGES = ["/", "/katalog", "/yangi", "/chegirmalar", "/toplamlar", "/sovgalar", "/ona-bola", "/dokonlar", "/yetkazish", "/almashtirish", "/razmerlar", "/parvarish", "/savollar", "/haqimizda", "/aloqa", "/ilova", "/ish", "/oferta", "/maxfiylik"];

export const dynamic = "force-dynamic";

/** Bo'sh bo'lim va manzili yozilmagan do'kon kirmaydi. Tovar qo'shilsa yoki yashirilsa, xarita o'zi yangilanadi */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isOpenToSearch()) return [];
  const [cards, categories, collections, stores] = await Promise.all([getAllCards(), getCategories(), getCollections(), getStores()]);
  const full = categories.filter((c) => { const ids = withDescendants(categories, c.id); return cards.some((x) => ids.has(x.category.id)); });
  const pages: { path: string; images?: string[] }[] = [
    ...PAGES.map((path) => ({ path })),
    ...full.map((c) => ({ path: `/katalog/${c.slug}` })),
    ...collections.filter((c) => cards.some((x) => x.collections.some((y) => y.id === c.id))).map((c) => ({ path: `/toplam/${c.slug}` })),
    ...stores.filter(hasAddress).map((s) => ({ path: `/dokonlar/${s.id}` })),
    ...[...Map.groupBy(cards, (c) => c.slug)].map(([slug, own]) => ({
      path: `/tovar/${slug}`, images: [...new Set(own.flatMap((c) => c.photos))].slice(0, 20).map((x) => siteUrl(x)),
    })),
  ];
  // Har sahifa har tilda alohida qatorda, yonida boshqa tillardagi manzili
  return LANGS.flatMap((lang) => pages.map(({ path, images }) => ({
    url: siteUrl(localPath(lang, path)), images,
    alternates: { languages: Object.fromEntries(LANGS.map((l) => [l, siteUrl(localPath(l, path))])) },
  })));
}
