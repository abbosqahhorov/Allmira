import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/shop/json-ld";
import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { listingText } from "@/lib/listing-text";
import { breadcrumbs, itemList } from "@/lib/seo";
import { getAllCards, getCategories, withDescendants } from "@/server/catalog";
import { pageMeta } from "@/server/seo";
import { getT } from "@/server/i18n";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

async function find(params: Props["params"]) {
  const { slug } = await params;
  const categories = await getCategories();
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();
  const parent = categories.find((c) => c.id === category.parentId);
  return { categories, category, parent, title: parent ? `${parent.name}: ${category.name.toLowerCase()}` : category.name };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getT();
  const [{ categories, category, title }, cards] = await Promise.all([find(params), getAllCards()]);
  const ids = withDescendants(categories, category.id);
  const own = cards.filter((c) => ids.has(c.category.id));
  return pageMeta({ path: `/katalog/${category.slug}`, title, description: listingText(t, own, category.description || title), image: category.image ?? own[0]?.photos[0] });
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const t = await getT();
  const { categories, category, parent, title } = await find(params);
  const ids = withDescendants(categories, category.id);
  const cards = (await getAllCards()).filter((c) => ids.has(c.category.id));
  const root = parent ?? category;
  const tabs = [root, ...categories.filter((c) => c.parentId === root.id)].map((c) => ({
    href: `/katalog/${c.slug}`, name: c === root ? t("Hammasi") : c.name, current: c === category,
  }));
  const trail: [string, string][] = [...(parent ? [[parent.name, `/katalog/${parent.slug}`] as [string, string]] : []), [category.name, `/katalog/${category.slug}`]];
  return (
    <>
      <JsonLd data={[breadcrumbs(trail, t("Asosiy")), itemList(title, cards)]} />
      <Listing path={`/katalog/${category.slug}`} title={title} cards={cards} params={await searchParams} tabs={tabs} about={category.description} faq />
    </>
  );
}
