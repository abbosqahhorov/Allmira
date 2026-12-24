import { CheckoutForm } from "@/components/shop/checkout-form";
import { tashkentDay } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { currentCustomer } from "@/server/customer-session";
import { getZones } from "@/server/content";
import { getMyZone } from "@/server/prefs";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Buyurtma berish"), robots: { index: false } });

export default async function CheckoutPage() {
  const t = await getT();
  const [zones, stores, myZone, customer] = await Promise.all([getZones(), getStores(), getMyZone(), currentCustomer()]);
  return (
    <div className="wrap section">
      <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/savat">{t("Savat")}</Link> / {t("Buyurtma")}</nav>
      <h1 className="listing-title">{t("Buyurtma berish")}</h1>
      <CheckoutForm zones={zones} stores={stores.map(({ id, name, hours }) => ({ id, name, hours }))} today={tashkentDay()} myZoneId={myZone?.id ?? null} signedIn={customer !== null} />
    </div>
  );
}
