import { Listing } from "@/components/shop/listing";
import { isNew, type SearchParams } from "@/lib/filters";
import { listingText } from "@/lib/listing-text";
import { getAllCards } from "@/server/catalog";
import { getT } from "@/server/i18n";
import { pageMeta } from "@/server/seo";

const newCards = async () => (await getAllCards()).filter(isNew);

export async function generateMetadata() {
  const t = await getT();
  return pageMeta({ path: "/yangi", title: t("Yangi kelganlar"), description: listingText(t, await newCards(), t("Oxirgi 30 kunda kelgan kiyimlar")) });
}

export default async function NewPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const t = await getT();
  return <Listing path="/yangi" title={t("Yangi kelganlar")} cards={await newCards()} params={await searchParams} emptyText={t("Oxirgi 30 kunda yangi tovar kelmadi")} />;
}
