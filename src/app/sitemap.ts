import type { MetadataRoute } from "next";
import { hasAddress, isOpenToSearch, siteUrl } from "@/lib/seo";
import { getAllCards, getCategories, getCollections, getStores, withDescendants } from "@/server/catalog";

const PAGES = ["/", "/katalog", "/chegirmalar", "/toplamlar", "/dokonlar", "/yetkazish", "/almashtirish", "/razmerlar", "/savollar", "/haqimizda", "/aloqa", "/ish", "/oferta", "/maxfiylik"];

export const dynamic = "force-dynamic";

/** Bo'sh bo'lim va manzili yozilmagan do'kon kirmaydi. Tovar qo'shilsa yoki yashirilsa, xarita o'zi yangilanadi */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isOpenToSearch()) return [];
  const [cards, categories, collections, stores] = await Promise.all([getAllCards(), getCategories(), getCollections(), getStores()]);
  const full = categories.filter((c) => { const ids = withDescendants(categories, c.id); return cards.some((x) => ids.has(x.category.id)); });
  return [
    ...PAGES.map((path) => ({ url: siteUrl(path) })),
    ...full.map((c) => ({ url: siteUrl(`/katalog/${c.slug}`) })),
    ...collections.filter((c) => cards.some((x) => x.collections.some((y) => y.id === c.id))).map((c) => ({ url: siteUrl(`/toplam/${c.slug}`) })),
    ...stores.filter(hasAddress).map((s) => ({ url: siteUrl(`/dokonlar/${s.id}`) })),
    ...[...Map.groupBy(cards, (c) => c.slug)].map(([slug, own]) => ({
      url: siteUrl(`/tovar/${slug}`), images: [...new Set(own.flatMap((c) => c.photos))].slice(0, 20).map((x) => siteUrl(x)),
    })),
  ];
}
