import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { getAllCards, getCategories } from "@/server/catalog";
import { listingText } from "@/lib/listing-text";
import { pageMeta } from "@/server/seo";
import { getT } from "@/server/i18n";

export async function generateMetadata() {
  const t = await getT();
  const [cards, categories] = await Promise.all([getAllCards(), getCategories()]);
  return pageMeta({ path: "/katalog", title: t("Barcha tovarlar"), description: listingText(t, cards, t("Bo'limlar: {join}", { join: categories.filter((c) => c.parentId === null).map((c) => c.name).join(", ") })) });
}

export default async function CatalogPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const t = await getT();
  const [cards, categories, params] = await Promise.all([getAllCards(), getCategories(), searchParams]);
  const tabs = categories.filter((c) => c.parentId === null).map((c) => ({ href: `/katalog/${c.slug}`, name: c.name, current: false }));
  return <Listing path="/katalog" title={t("Barcha tovarlar")} cards={cards} params={params} tabs={tabs} />;
}
