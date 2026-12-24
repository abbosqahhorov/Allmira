import { Hint } from "@/components/shop/stars";
import { InfoPage } from "@/components/shop/page";
import { StoreGrid } from "@/components/shop/stores";
import { hasAddress } from "@/lib/seo";
import { getStores } from "@/server/catalog";
import { pageMeta } from "@/server/seo";

export async function generateMetadata() {
  const stores = await getStores();
  return pageMeta({ path: "/dokonlar", title: "Do'konlar", description: `${stores.length} ta do'kon: ${stores.map((s) => [s.name, hasAddress(s) && s.address].filter(Boolean).join(", ")).join("; ")}` });
}

export default function StoresPage() {
  return (
    <InfoPage title="Do'konlarimiz">
      <StoreGrid />
      <Hint>Tovar sahifasida razmerni tanlasangiz, qaysi do'konda nechta borligi chiqadi. Buyurtmani do'kondan olib ketish bepul.</Hint>
    </InfoPage>
  );
}
