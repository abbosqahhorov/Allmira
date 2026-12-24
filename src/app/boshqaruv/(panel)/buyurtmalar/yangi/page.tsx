import { PhoneOrderForm } from "@/components/admin/phone-order-form";
import { tashkentDay } from "@/lib/format";
import { getAllCards, getStores } from "@/server/catalog";
import { getZones } from "@/server/content";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Telefon orqali buyurtma") });

export default async function PhoneOrderPage() {
  const t = await getT();
  await requireStaff("owner", "operator");
  const [cards, zones, stores] = await Promise.all([getAllCards(), getZones(), getStores()]);
  const products = cards.flatMap((c) => {
    const variants = c.variants.filter((v) => v.available > 0).map((v) => ({ id: v.id, label: v.label, stores: v.stores }));
    return variants.length ? [{ key: c.key, name: c.color ? `${c.name}, ${c.color.name.toLowerCase()}` : c.name, image: c.photos[0] ?? null, variants }] : [];
  });
  return (
    <>
      <h1>{t("Telefon orqali buyurtma")}</h1>
      <PhoneOrderForm products={products} zones={zones} stores={stores.map((s) => ({ id: s.id, name: s.name }))} today={tashkentDay()} />
    </>
  );
}
