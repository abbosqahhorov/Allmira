import { Listing } from "@/components/shop/listing";
import { Searched } from "@/components/shop/visit";
import type { SearchParams } from "@/lib/filters";
import { searchCards } from "@/server/catalog";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Qidiruv"), robots: { index: false } });

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const t = await getT();
  const params = await searchParams;
  const query = String([params.q ?? ""].flat()[0]).trim().slice(0, 80);
  const cards = await searchCards(query);
  return (
    <>
      <Searched query={query} found={cards.length > 0} />
      <Listing path="/qidiruv" title={query ? t("“{query}” bo'yicha", { query }) : t("Qidiruv")} cards={cards} params={params} emptyText={query ? t("Hech narsa topilmadi") : t("Qidiruvga so'z yozing")} />
    </>
  );
}
