import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { getAllCards, getCategories, withDescendants } from "@/server/catalog";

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
  return { title: (await find(params)).title };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { categories, category, parent, title } = await find(params);
  const ids = withDescendants(categories, category.id);
  const cards = (await getAllCards()).filter((c) => ids.has(c.category.id));
  const root = parent ?? category;
  const tabs = [root, ...categories.filter((c) => c.parentId === root.id)].map((c) => ({
    href: `/katalog/${c.slug}`, name: c === root ? "Hammasi" : c.name, current: c === category,
  }));
  return <Listing title={title} cards={cards} params={await searchParams} tabs={tabs} />;
}
