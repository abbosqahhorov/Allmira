import { CartView } from "@/components/shop/cart-view";
import { PopularRail } from "@/components/shop/listing";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Savat"), robots: { index: false } });

export default async function CartPage() {
  const t = await getT();
  return (
    <>
      <div className="wrap section"><h1 className="listing-title">{t("Savat")}</h1><CartView /></div>
      <PopularRail title={t("Bular ham mos keladi")} />
    </>
  );
}
