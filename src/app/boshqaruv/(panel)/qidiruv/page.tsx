import Image from "next/image";
import Link from "next/link";
import { OrderTable } from "@/components/admin/order-table";
import { formatPhone, normalizeSearch, productCode } from "@/lib/format";
import { listOrders } from "@/server/admin-orders";
import { listCustomers } from "@/server/people";
import { listProductsForAdmin } from "@/server/products";
import { can } from "@/server/actor";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Qidiruv") });

export default async function AdminSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const t = await getT();
  const actor = await requireRight("mijozlar");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const [orders, customers, products] = query
    ? await Promise.all([listOrders(actor, { query }, 20), listCustomers(query, 20), can(actor, "tovar_korish") ? listProductsForAdmin() : []])
    : [[], [], []];
  const found = products.filter((p) => normalizeSearch(`${p.name} ${productCode(p.id)}`).includes(normalizeSearch(query)));
  if (!orders.length && !customers.length && !found.length) {
    return <><h1>{t("Qidiruv")}</h1><div className="empty"><b>{query ? t("“{query}” topilmadi", { query }) : t("Nimani qidiramiz?")}</b><p>{t("Buyurtma raqami, mijoz ismi, telefoni yoki tovar nomini yozing.")}</p></div></>;
  }
  return (
    <>
      <h1>{t("“{query}” bo'yicha topildi", { query })}</h1>
      {orders.length > 0 && <section className="panel flush"><div className="panel-head"><h2>{t("Buyurtmalar")}</h2></div><OrderTable orders={orders} /></section>}
      {customers.length > 0 && (
        <section className="panel">
          <h2>{t("Mijozlar")}</h2>
          <ul className="history">{customers.map((c) => <li key={c.id}><Link className="link" href={`/boshqaruv/mijozlar/${c.id}`}>{c.name || t("Ismi yozilmagan")}</Link> {formatPhone(c.phone)}<span>{t("{n} ta buyurtma, {som}", { n: c.orders, som: t.som(c.spent) })}</span></li>)}</ul>
        </section>
      )}
      {found.length > 0 && (
        <section className="panel">
          <h2>{t("Tovarlar")}</h2>
          <ul className="lines">{found.slice(0, 20).map((p) => <li key={p.id}>{p.image ? <Image className="thumb" src={p.image} alt="" width={112} height={136} /> : <span className="thumb" />}<Link href={`/boshqaruv/tovarlar/${p.id}`}><b>{p.name}</b><div className="muted">{t("{id}, {n} ta bor", { id: productCode(p.id), n: p.free })}</div></Link><span>{t.som(p.minPrice)}</span></li>)}</ul>
        </section>
      )}
    </>
  );
}
