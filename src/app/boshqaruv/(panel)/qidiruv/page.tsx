import Image from "next/image";
import Link from "next/link";
import { OrderTable } from "@/components/admin/order-table";
import { formatPhone, formatSom, normalizeSearch, productCode } from "@/lib/format";
import { listOrders } from "@/server/admin-orders";
import { listCustomers } from "@/server/people";
import { listProductsForAdmin } from "@/server/products";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Qidiruv" };

export default async function AdminSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const actor = await requireStaff("owner", "operator");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const [orders, customers, products] = query
    ? await Promise.all([listOrders(actor, { query }, 20), listCustomers(query, 20), actor.role === "owner" ? listProductsForAdmin() : []])
    : [[], [], []];
  const found = products.filter((p) => normalizeSearch(`${p.name} ${productCode(p.id)}`).includes(normalizeSearch(query)));
  if (!orders.length && !customers.length && !found.length) {
    return <><h1>Qidiruv</h1><div className="empty"><b>{query ? `“${query}” topilmadi` : "Nimani qidiramiz?"}</b><p>Buyurtma raqami, mijoz ismi, telefoni yoki tovar nomini yozing.</p></div></>;
  }
  return (
    <>
      <h1>“{query}” bo'yicha topildi</h1>
      {orders.length > 0 && <section className="panel flush"><div className="panel-head"><h2>Buyurtmalar</h2></div><OrderTable orders={orders} /></section>}
      {customers.length > 0 && (
        <section className="panel">
          <h2>Mijozlar</h2>
          <ul className="history">{customers.map((c) => <li key={c.id}><Link className="link" href={`/boshqaruv/mijozlar/${c.id}`}>{c.name || "Ismi yozilmagan"}</Link> {formatPhone(c.phone)}<span>{c.orders} ta buyurtma, {formatSom(c.spent)}</span></li>)}</ul>
        </section>
      )}
      {found.length > 0 && (
        <section className="panel">
          <h2>Tovarlar</h2>
          <ul className="lines">{found.slice(0, 20).map((p) => <li key={p.id}>{p.image ? <Image className="thumb" src={p.image} alt="" width={112} height={136} /> : <span className="thumb" />}<Link href={`/boshqaruv/tovarlar/${p.id}`}><b>{p.name}</b><div className="muted">{productCode(p.id)}, {p.free} ta bor</div></Link><span>{formatSom(p.minPrice)}</span></li>)}</ul>
        </section>
      )}
    </>
  );
}
