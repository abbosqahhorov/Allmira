import Link from "next/link";
import { OrderTable } from "@/components/admin/order-table";
import { orderStatus } from "@/db/schema";
import { ORDER_STATUS } from "@/lib/format";
import { countByStatus, listOrders } from "@/server/admin-orders";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Buyurtmalar" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ holat?: string; q?: string }> }) {
  const actor = await requireStaff();
  const { holat, q } = await searchParams;
  const status = orderStatus.enumValues.find((s) => s === holat);
  const query = typeof q === "string" ? q.slice(0, 80) : "";
  const [orders, counts] = await Promise.all([listOrders(actor, { status, query }), countByStatus(actor)]);
  return (
    <>
      <div className="page-head">
        <h1>Buyurtmalar</h1>
        <form className="search-form" role="search"><input name="q" type="search" defaultValue={query} placeholder="Raqam, telefon yoki ism" aria-label="Buyurtma qidirish" /><button className="button">Topish</button></form>
      </div>
      <nav className="tabs" aria-label="Holat">
        <Link href="/boshqaruv/buyurtmalar" aria-current={status ? undefined : "page"}>Hammasi</Link>
        {orderStatus.enumValues.map((s) => (
          <Link key={s} href={`/boshqaruv/buyurtmalar?holat=${s}`} aria-current={s === status ? "page" : undefined}>{ORDER_STATUS[s]} {counts[s] ?? 0}</Link>
        ))}
      </nav>
      <OrderTable orders={orders} />
    </>
  );
}
