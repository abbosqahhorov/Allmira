import { notFound } from "next/navigation";
import { Kpis } from "@/components/admin/charts";
import { ActionForm } from "@/components/admin/form";
import { OrderTable } from "@/components/admin/order-table";
import { Icon } from "@/components/icon";
import { formatDateTime, formatPhone, formatSom } from "@/lib/format";
import { listOrders } from "@/server/admin-orders";
import { getCustomer } from "@/server/people";
import { requireStaff } from "@/server/session";
import { noteCustomer } from "../../../manage-actions";

export const metadata = { title: "Mijoz" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff("owner", "operator");
  const id = Number((await params).id);
  const customer = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getCustomer(id) : null;
  if (!customer) notFound();
  const orders = await listOrders(actor, { customerId: id });
  const done = orders.filter((o) => o.status === "delivered");
  const spent = done.reduce((sum, o) => sum + o.total, 0);
  const address = orders.find((o) => o.address)?.address;
  return (
    <>
      <div className="page-head"><h1>{customer.name || "Ismi yozilmagan"}</h1><a className="button soft" href={`tel:${customer.phone}`}><Icon name="phone" /> Qo'ng'iroq</a></div>
      <Kpis items={[
        { name: "Buyurtmalar", value: `${orders.length} ta`, note: `${done.length} tasi topshirilgan` },
        { name: "Jami to'lagan", value: formatSom(spent), note: "Yetkazish bilan" },
        { name: "O'rtacha buyurtma", value: done.length ? formatSom(Math.round(spent / done.length)) : "Hali yo'q", note: "Topshirilganlari bo'yicha" },
      ]} />
      <div className="columns main-first">
        <section className="panel flush"><div className="panel-head"><h2>Buyurtmalari</h2></div><OrderTable orders={orders} /></section>
        <div className="stack">
          <section className="panel">
            <h2>Ma'lumotlari</h2>
            <dl className="pairs">
              <div><dt>Telefon</dt><dd>{formatPhone(customer.phone)}</dd></div>
              <div><dt>Oxirgi manzili</dt><dd>{address ?? "Yozilmagan"}</dd></div>
              <div><dt>Birinchi marta</dt><dd>{formatDateTime(customer.createdAt)}</dd></div>
            </dl>
          </section>
          <section className="panel">
            <h2>Ichki izoh</h2>
            <ActionForm action={noteCustomer.bind(null, id)}>
              <label className="field"><span>Faqat egasi va operator ko'radi</span><textarea name="note" rows={3} maxLength={1000} defaultValue={customer.staffNote} placeholder="Masalan: kechqurun qo'ng'iroq qilish qulay" /></label>
              <button className="button soft">Saqlash</button>
            </ActionForm>
          </section>
        </div>
      </div>
    </>
  );
}
