import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { getAllCards, getCategories } from "@/server/catalog";
import { listingText } from "@/lib/listing-text";
import { pageMeta } from "@/server/seo";

export async function generateMetadata() {
  const [cards, categories] = await Promise.all([getAllCards(), getCategories()]);
  return pageMeta({ path: "/katalog", title: "Barcha tovarlar", description: listingText(cards, `Bo'limlar: ${categories.filter((c) => c.parentId === null).map((c) => c.name).join(", ")}`) });
}

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [cards, categories, params] = await Promise.all([getAllCards(), getCategories(), searchParams]);
  const tabs = categories.filter((c) => c.parentId === null).map((c) => ({ href: `/katalog/${c.slug}`, name: c.name, current: false }));
  return <Listing title="Barcha tovarlar" cards={cards} params={params} tabs={tabs} />;
}
