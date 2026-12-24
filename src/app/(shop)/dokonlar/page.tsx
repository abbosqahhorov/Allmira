import { Hint } from "@/components/shop/stars";
import { InfoPage } from "@/components/shop/page";
import { StoreGrid } from "@/components/shop/stores";
import { hasAddress } from "@/lib/seo";
import { getStores } from "@/server/catalog";
import { pageMeta } from "@/server/seo";
import { getT } from "@/server/i18n";

export async function generateMetadata() {
  const t = await getT();
  const stores = await getStores();
  return pageMeta({ path: "/dokonlar", title: t("Do'konlar"), description: t("{n} ta do'kon: {join}", { n: stores.length, join: stores.map((s) => [s.name, hasAddress(s) && s.address].filter(Boolean).join(", ")).join("; ") }) });
}

export default async function StoresPage() {
  const t = await getT();
  return (
    <InfoPage title={t("Do'konlarimiz")}>
      <StoreGrid />
      <Hint>{t("Tovar sahifasida razmerni tanlasangiz, qaysi do'konda nechta borligi chiqadi. Buyurtmani do'kondan olib ketish bepul.")}</Hint>
    </InfoPage>
  );
}
