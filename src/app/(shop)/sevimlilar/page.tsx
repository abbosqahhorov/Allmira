import { FavoritesView } from "@/components/shop/favorites-view";
import { PopularRail } from "@/components/shop/listing";

export const metadata = { title: "Sevimlilar", robots: { index: false } };

export default function FavoritesPage() {
  return (
    <>
      <div className="wrap section"><h1 className="listing-title">Sevimlilar</h1><FavoritesView /></div>
      <PopularRail />
    </>
  );
}
