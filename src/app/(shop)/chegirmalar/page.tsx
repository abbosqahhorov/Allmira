import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { getAllCards } from "@/server/catalog";
import { listingText } from "@/lib/listing-text";
import { pageMeta } from "@/server/seo";

export async function generateMetadata() {
  return pageMeta({ path: "/chegirmalar", title: "Chegirmalar", description: listingText((await getAllCards()).filter((c) => c.onSale), "Hozir chegirmadagi tovarlar") });
}

export default async function SalePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const cards = (await getAllCards()).filter((c) => c.onSale);
  return <Listing title="Chegirmalar" cards={cards} params={await searchParams} emptyText="Hozir chegirma yo'q" />;
}
