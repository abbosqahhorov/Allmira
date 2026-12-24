import { FavoritesView } from "@/components/shop/favorites-view";
import { PopularRail } from "@/components/shop/listing";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Sevimlilar"), robots: { index: false } });

export default async function FavoritesPage() {
  const t = await getT();
  return (
    <>
      <div className="wrap section"><h1 className="listing-title">{t("Sevimlilar")}</h1><FavoritesView /></div>
      <PopularRail />
    </>
  );
}
