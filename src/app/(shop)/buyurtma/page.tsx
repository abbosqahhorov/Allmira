import Link from "next/link";
import { CheckoutForm } from "@/components/shop/checkout-form";
import { tashkentDay } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { getZones } from "@/server/content";

export const metadata = { title: "Buyurtma berish", robots: { index: false } };

export default async function CheckoutPage() {
  const [zones, stores] = await Promise.all([getZones(), getStores()]);
  return (
    <div className="wrap section">
      <nav className="crumbs" aria-label="Yo'l"><Link href="/savat">Savat</Link> / Buyurtma</nav>
      <h1 className="listing-title">Buyurtma berish</h1>
      <CheckoutForm zones={zones} stores={stores.map(({ id, name, hours }) => ({ id, name, hours }))} today={tashkentDay()} />
    </div>
  );
}
