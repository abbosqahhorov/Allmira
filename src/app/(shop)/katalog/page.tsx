import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { getAllCards, getCategories } from "@/server/catalog";

export const metadata = { title: "Barcha tovarlar" };

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [cards, categories, params] = await Promise.all([getAllCards(), getCategories(), searchParams]);
  const tabs = categories.filter((c) => c.parentId === null).map((c) => ({ href: `/katalog/${c.slug}`, name: c.name, current: false }));
  return <Listing title="Barcha tovarlar" cards={cards} params={params} tabs={tabs} />;
}
