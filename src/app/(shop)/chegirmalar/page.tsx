import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { getAllCards } from "@/server/catalog";

export const metadata = { title: "Chegirmalar" };

export default async function SalePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const cards = (await getAllCards()).filter((c) => c.onSale);
  return <Listing title="Chegirmalar" cards={cards} params={await searchParams} emptyText="Hozir chegirma yo'q" />;
}
