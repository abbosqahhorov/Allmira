import Link from "next/link";
import { OrderTable } from "@/components/admin/order-table";
import { orderStatus } from "@/db/schema";
import { addDays, ORDER_STATUS, tashkentDay } from "@/lib/format";
import { isManager } from "@/server/actor";
import { countByStatus, listOrders } from "@/server/admin-orders";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Buyurtmalar" };
const PERIODS = { "1": "Bugun", "7": "7 kun", "30": "30 kun" };

type Search = { holat?: string; q?: string; dokon?: string; kun?: string };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requireStaff();
  const { holat, q, dokon, kun } = await searchParams;
  const status = orderStatus.enumValues.find((s) => s === holat);
  const query = typeof q === "string" ? q.slice(0, 80) : "";
  const manager = isManager(actor);
  const stores = manager ? await getStores() : [];
  const storeId = stores.find((s) => String(s.id) === dokon)?.id;
  const days = kun && kun in PERIODS ? Number(kun) : 0;
  const [orders, counts] = await Promise.all([
    listOrders(actor, { status, query, storeId, from: days ? addDays(tashkentDay(), 1 - days) : undefined }), countByStatus(actor),
  ]);
  const link = (s?: string) => `/boshqaruv/buyurtmalar?${new URLSearchParams(Object.entries({ holat: s, q: query, dokon: storeId && String(storeId), kun: days && String(days) }).flatMap(([k, v]) => (v ? [[k, String(v)]] : [])))}`;
  return (
    <>
      <div className="page-head">
        <h1>Buyurtmalar</h1>
        {manager && <div className="buttons"><a className="button soft" href="/boshqaruv/eksport/buyurtmalar" download>Excel'ga olish</a><Link className="button" href="/boshqaruv/buyurtmalar/yangi">Yangi buyurtma</Link></div>}
      </div>
      <nav className="tabs" aria-label="Holat">
        <Link href={link()} aria-current={status ? undefined : "page"}>Hammasi</Link>
        {orderStatus.enumValues.map((s) => <Link key={s} href={link(s)} aria-current={s === status ? "page" : undefined}>{ORDER_STATUS[s]} <span>{counts[s] ?? 0}</span></Link>)}
      </nav>
      <section className="panel flush">
        <form className="filters-row" role="search">
          {status && <input type="hidden" name="holat" value={status} />}
          <label className="field grow"><span>Qidirish</span><input name="q" type="search" defaultValue={query} placeholder="Raqam, ism, telefon yoki tovar" /></label>
          {manager && <label className="field"><span>Do'kon</span><select name="dokon" defaultValue={storeId ?? ""}><option value="">Hammasi</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
          <label className="field"><span>Qaysi kun</span><select name="kun" defaultValue={days || ""}><option value="">Hammasi</option>{Object.entries(PERIODS).map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
          <button className="button soft">Ko'rsatish</button>
        </form>
        <OrderTable orders={orders} empty="Bunday buyurtma yo'q" />
      </section>
    </>
  );
}
