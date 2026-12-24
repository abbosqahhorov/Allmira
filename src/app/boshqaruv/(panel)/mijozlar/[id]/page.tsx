import { notFound } from "next/navigation";
import { Kpis } from "@/components/admin/charts";
import { ActionForm } from "@/components/admin/form";
import { OrderTable } from "@/components/admin/order-table";
import { Icon } from "@/components/icon";
import { formatPhone } from "@/lib/format";
import { listOrders } from "@/server/admin-orders";
import { getCustomer } from "@/server/people";
import { requireRight } from "@/server/session";
import { can } from "@/server/actor";
import { BONUS_KIND, bonusBalance, bonusHistory } from "@/server/bonus";
import { bonusFix, noteCustomer } from "../../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Mijoz") });

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const actor = await requireRight("mijozlar");
  const id = Number((await params).id);
  const customer = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getCustomer(id) : null;
  if (!customer) notFound();
  const [orders, balance, history] = await Promise.all([listOrders(actor, { customerId: id }), bonusBalance(id), bonusHistory(id)]);
  const done = orders.filter((o) => o.status === "delivered");
  const spent = done.reduce((sum, o) => sum + o.total, 0);
  const address = orders.find((o) => o.address)?.address;
  return (
    <>
      <div className="page-head"><h1>{customer.name || t("Ismi yozilmagan")}</h1><a className="button soft" href={`tel:${customer.phone}`}><Icon name="phone" /> {t("Qo'ng'iroq")}</a></div>
      <Kpis items={[
        { name: t("Buyurtmalar"), value: t("{n} ta", { n: orders.length }), note: t("{n} tasi topshirilgan", { n: done.length }) },
        { name: t("Jami to'lagan"), value: t.som(spent), note: t("Yetkazish bilan") },
        { name: t("O'rtacha buyurtma"), value: done.length ? t.som(Math.round(spent / done.length)) : t("Hali yo'q"), note: t("Topshirilganlari bo'yicha") },
        { name: t("Bonusi"), value: balance.toLocaleString("ru-RU"), note: t("1 bonus = 1 so'm") },
      ]} />
      <section className="panel flush"><div className="panel-head"><h2>{t("Buyurtmalari")}</h2></div><OrderTable orders={orders} /></section>
      <div className="halves">
          <section className="panel">
            <h2>{t("Ma'lumotlari")}</h2>
            <dl className="pairs">
              <div><dt>{t("Telefon")}</dt><dd>{formatPhone(customer.phone)}</dd></div>
              <div><dt>{t("Oxirgi manzili")}</dt><dd>{address ?? t("Yozilmagan")}</dd></div>
              <div><dt>{t("Birinchi marta")}</dt><dd>{t.dateTime(customer.createdAt)}</dd></div>
            </dl>
          </section>
          <section className="panel">
            <h2>{t("Ichki izoh")}</h2>
            <ActionForm action={noteCustomer.bind(null, id)}>
              <label className="field"><span>{t("Faqat egasi va operator ko'radi")}</span><textarea name="note" rows={3} maxLength={1000} defaultValue={customer.staffNote} placeholder={t("Masalan: kechqurun qo'ng'iroq qilish qulay")} /></label>
              <button className="button soft">{t("Saqlash")}</button>
            </ActionForm>
          </section>
          <section className="panel">
            <h2>{t("Bonus tarixi")}</h2>
            {history.length ? <ul className="bonus-log">{history.map(({ entry, staff }) => (
              <li key={entry.id}><span><b>{t.say(BONUS_KIND[entry.kind])}</b><small>{[t.dateTime(entry.createdAt), entry.orderId && t("buyurtma № {id}", { id: entry.orderId }), staff, entry.note].filter(Boolean).join(", ")}</small></span><b className={entry.amount < 0 ? "minus" : "plus"}>{entry.amount > 0 ? "+" : "−"}{Math.abs(entry.amount).toLocaleString("ru-RU")}</b></li>
            ))}</ul> : <p className="muted">{t("Hali bonus yozuvi yo'q.")}</p>}
          </section>
          {can(actor, "bonus") && (
            <section className="panel">
              <h2>{t("Qo'lda bonus berish yoki ayirish")}</h2>
              <ActionForm action={bonusFix.bind(null, id)} resetOnOk>
                <label className="field"><span>{t("Bonus")}</span><input name="amount" inputMode="numeric" required placeholder="10 000" /></label>
                <label className="field"><span>{t("Sababi")}</span><input name="note" required maxLength={200} placeholder={t("Masalan: kechikkan yetkazish uchun")} /></label>
                <div className="buttons"><button className="button" name="action" value="give">{t("Berish")}</button><button className="button soft" name="action" value="take">{t("Ayirish")}</button></div>
              </ActionForm>
            </section>
          )}
      </div>
    </>
  );
}
