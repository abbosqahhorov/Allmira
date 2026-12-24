import Link from "next/link";
import { OrderTable } from "@/components/admin/order-table";
import { orderStatus } from "@/db/schema";
import { addDays, ORDER_STATUS, tashkentDay } from "@/lib/format";
import { can, isManager } from "@/server/actor";
import { countByStatus, listOrders } from "@/server/admin-orders";
import { getStores } from "@/server/catalog";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Buyurtmalar") });
const PERIODS = { "1": "Bugun", "7": "7 kun", "30": "30 kun" };

type Search = { holat?: string; q?: string; dokon?: string; kun?: string };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Search> }) {
  const t = await getT();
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
        <h1>{t("Buyurtmalar")}</h1>
        <div className="buttons">{can(actor, "eksport") && <a className="button soft" href="/boshqaruv/eksport/buyurtmalar" download>{t("Excel'ga olish")}</a>}{can(actor, "buyurtma_ochish") && <Link className="button" href="/boshqaruv/buyurtmalar/yangi">{t("Yangi buyurtma")}</Link>}</div>
      </div>
      <nav className="tabs" aria-label={t("Holat")}>
        <Link href={link()} aria-current={status ? undefined : "page"}>{t("Hammasi")}</Link>
        {orderStatus.enumValues.map((s) => <Link key={s} href={link(s)} aria-current={s === status ? "page" : undefined}>{t.say(ORDER_STATUS[s])} <span>{counts[s] ?? 0}</span></Link>)}
      </nav>
      <section className="panel flush">
        <form className="filters-row" role="search">
          {status && <input type="hidden" name="holat" value={status} />}
          <label className="field grow"><span>{t("Qidirish")}</span><input name="q" type="search" defaultValue={query} placeholder={t("Raqam, ism, telefon yoki tovar")} /></label>
          {manager && <label className="field"><span>{t("Do'kon")}</span><select name="dokon" defaultValue={storeId ?? ""}><option value="">{t("Hammasi")}</option>{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
          <label className="field"><span>{t("Qaysi kun")}</span><select name="kun" defaultValue={days || ""}><option value="">{t("Hammasi")}</option>{Object.entries(PERIODS).map(([v, name]) => <option key={v} value={v}>{t.say(name)}</option>)}</select></label>
          <button className="button soft">{t("Ko'rsatish")}</button>
        </form>
        <OrderTable orders={orders} empty={t("Bunday buyurtma yo'q")} />
      </section>
    </>
  );
}
