import { Hint } from "@/components/shop/stars";
import { InfoPage } from "@/components/shop/page";
import { StoreGrid } from "@/components/shop/stores";

export const metadata = { title: "Do'konlar" };

export default function StoresPage() {
  return (
    <InfoPage title="Do'konlarimiz">
      <StoreGrid />
      <Hint>Tovar sahifasida razmerni tanlasangiz, qaysi do'konda nechta borligi chiqadi. Buyurtmani do'kondan olib ketish bepul.</Hint>
    </InfoPage>
  );
}
