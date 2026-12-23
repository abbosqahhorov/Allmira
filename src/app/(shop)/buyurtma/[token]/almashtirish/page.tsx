import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExchangeForm } from "@/components/exchange-form";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { getStores } from "@/server/catalog";
import { getExchangeOptions } from "@/server/exchanges";
import { askExchange } from "../../../actions";

export const metadata = { title: "Almashtirish yoki qaytarish", robots: { index: false }, referrer: "no-referrer" as const };

export default async function ExchangeRequestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const [order] = await db.select().from(orders).where(eq(orders.token, token));
  if (!order || order.status !== "delivered") notFound();
  const [items, stores] = await Promise.all([getExchangeOptions(order), getStores()]);
  return (
    <div className="wrap section order-page">
      <div>
        <Link className="link" href={`/buyurtma/${token}`}>Buyurtma № {order.id}</Link>
        <h1>Almashtirish yoki qaytarish</h1>
      </div>
      <ExchangeForm items={items} stores={stores} courier={order.deliveryType === "delivery"} submit={askExchange.bind(null, token)} />
    </div>
  );
}
