import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { searchCards } from "@/server/catalog";

export const metadata = { title: "Qidiruv", robots: { index: false } };

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const query = String([params.q ?? ""].flat()[0]).trim().slice(0, 80);
  return (
    <Listing title={query ? `“${query}” bo'yicha` : "Qidiruv"} cards={await searchCards(query)} params={params} emptyText={query ? "Hech narsa topilmadi" : "Qidiruvga so'z yozing"} />
  );
}
