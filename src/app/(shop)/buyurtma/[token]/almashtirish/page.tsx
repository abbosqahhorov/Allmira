import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { ExchangeForm } from "@/components/exchange-form";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { getStores } from "@/server/catalog";
import { getExchangeOptions } from "@/server/exchanges";
import { askExchange } from "../../../actions";
import { Link } from "@/components/shop/i18n";
import { getT, getTr, trLabel } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Almashtirish yoki qaytarish"), robots: { index: false }, referrer: "no-referrer" as const });

export default async function ExchangeRequestPage({ params }: { params: Promise<{ token: string }> }) {
  const t = await getT();
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const [order] = await db.select().from(orders).where(eq(orders.token, token));
  if (!order || order.status !== "delivered") notFound();
  const [items, stores] = await Promise.all([getExchangeOptions(order), getStores()]);
  const tr = await getTr();
  const shown = items.map((i) => ({ ...i, name: tr(i.name), label: trLabel(tr, i.label), options: i.options.map((o) => ({ ...o, label: trLabel(tr, o.label) })) }));
  return (
    <div className="wrap section order-page">
      <div>
        <Link className="link" href={`/buyurtma/${token}`}>{t("Buyurtma № {id}", { id: order.id })}</Link>
        <h1>{t("Almashtirish yoki qaytarish")}</h1>
      </div>
      <ExchangeForm items={shown} stores={stores} courier={order.deliveryType === "delivery"} submit={askExchange.bind(null, token)} />
    </div>
  );
}
