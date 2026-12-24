import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { formatPhone } from "@/lib/format";
import { requireRight } from "@/server/session";
import { listSuppliers } from "@/server/suppliers";
import { editSupplier } from "../../../setup-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Yetkazib beruvchilar") });

const Fields = async ({ s }: { s?: { name: string; phone: string; note: string } }) => {
  const t = await getT();
  return (
    <>
      <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={120} defaultValue={s?.name} placeholder={t("Masalan: Tikuvchilik sexi")} /></label>
      <label className="field"><span>{t("Telefoni (ixtiyoriy)")}</span><input name="phone" type="tel" defaultValue={s?.phone && formatPhone(s.phone)} placeholder="+998 90 123 45 67" /></label>
      <label className="field"><span>{t("Izoh (ixtiyoriy)")}</span><textarea name="note" rows={2} maxLength={500} defaultValue={s?.note} placeholder={t("Manzili, to'lov sharti")} /></label>
    </>
  );
};

export default async function SuppliersPage() {
  const t = await getT();
  await requireRight("kirim");
  const rows = await listSuppliers();
  return (
    <>
      <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/boshqaruv/kirim">{t("Kirimlar")}</Link> / {t("Yetkazib beruvchilar")}</nav>
      <h1>{t("Yetkazib beruvchilar")}</h1>
      <div className="columns main-first">
        <div className="stack">
          {rows.map(({ s, receipts, last, cost, gives }) => (
            <section key={s.id} className="panel stack">
              <div className="page-head"><h2>{s.name}</h2>{s.phone && <a className="link" href={`tel:${s.phone}`}>{formatPhone(s.phone)}</a>}</div>
              <p>{receipts ? t.rich("{n} ta kirim, jami {som}. Oxirgisi: {day}", { n: receipts, som: <b key="som">{t.som(cost)}</b>, day: t.day(last!) }) : t("Hali kirim yo'q")}</p>
              {gives && <p className="muted">{t("Olib keladi: {gives}", { gives })}</p>}
              {s.note && <p className="muted">{s.note}</p>}
              {receipts > 0 && <p><Link className="link" href={`/boshqaruv/kirim?kimdan=${s.id}`}>{t("Kirimlarini ko'rish")}</Link></p>}
              <details>
                <summary className="link">{t("O'zgartirish")}</summary>
                <ActionForm action={editSupplier.bind(null, s.id)}><Fields s={s} /><button className="button">{t("Saqlash")}</button></ActionForm>
              </details>
            </section>
          ))}
          {!rows.length && <div className="empty"><b>{t("Hali yetkazib beruvchi yo'q")}</b><p>{t("Kirim qilganda yozilgan nom ham shu ro'yxatga tushadi.")}</p></div>}
        </div>
        <section className="panel">
          <h2>{t("Yangi yetkazib beruvchi")}</h2>
          <ActionForm action={editSupplier.bind(null, null)} resetOnOk><Fields /><button className="button">{t("Qo'shish")}</button></ActionForm>
        </section>
      </div>
    </>
  );
}
