import { Listing } from "@/components/shop/listing";
import type { SearchParams } from "@/lib/filters";
import { getAllCards } from "@/server/catalog";
import { listingText } from "@/lib/listing-text";
import { pageMeta } from "@/server/seo";
import { getT } from "@/server/i18n";

export async function generateMetadata() {
  const t = await getT();
  return pageMeta({ path: "/chegirmalar", title: t("Chegirmalar"), description: listingText(t, (await getAllCards()).filter((c) => c.onSale), t("Hozir chegirmadagi tovarlar")) });
}

export default async function SalePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const t = await getT();
  const cards = (await getAllCards()).filter((c) => c.onSale);
  return <Listing path="/chegirmalar" title={t("Chegirmalar")} cards={cards} params={await searchParams} emptyText={t("Hozir chegirma yo'q")} />;
}
