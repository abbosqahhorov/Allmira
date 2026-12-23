import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { getCollectionCards, getCollections } from "@/server/catalog";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParams> };

async function find(params: Props["params"]) {
  const { slug } = await params;
  return (await getCollections()).find((c) => c.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await find(params)).name };
}

export default async function CollectionPage({ params, searchParams }: Props) {
  const collection = await find(params);
  return <Listing title={collection.name} cards={await getCollectionCards(collection.id)} params={await searchParams} />;
}
