import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { formatDay, formatPhone, formatSom } from "@/lib/format";
import { requireStaff } from "@/server/session";
import { listSuppliers } from "@/server/suppliers";
import { editSupplier } from "../../../setup-actions";

export const metadata = { title: "Yetkazib beruvchilar" };

const Fields = ({ s }: { s?: { name: string; phone: string; note: string } }) => (
  <>
    <label className="field"><span>Nomi</span><input name="name" required maxLength={120} defaultValue={s?.name} placeholder="Masalan: Tikuvchilik sexi" /></label>
    <label className="field"><span>Telefoni (ixtiyoriy)</span><input name="phone" type="tel" defaultValue={s?.phone && formatPhone(s.phone)} placeholder="+998 90 123 45 67" /></label>
    <label className="field"><span>Izoh (ixtiyoriy)</span><textarea name="note" rows={2} maxLength={500} defaultValue={s?.note} placeholder="Manzili, to'lov sharti" /></label>
  </>
);

export default async function SuppliersPage() {
  await requireStaff("owner");
  const rows = await listSuppliers();
  return (
    <>
      <nav className="crumbs" aria-label="Yo'l"><Link href="/boshqaruv/kirim">Kirimlar</Link> / Yetkazib beruvchilar</nav>
      <h1>Yetkazib beruvchilar</h1>
      <div className="columns main-first">
        <div className="stack">
          {rows.map(({ s, receipts, last, cost, gives }) => (
            <section key={s.id} className="panel stack">
              <div className="page-head"><h2>{s.name}</h2>{s.phone && <a className="link" href={`tel:${s.phone}`}>{formatPhone(s.phone)}</a>}</div>
              <p>{receipts ? <>{receipts} ta kirim, jami <b>{formatSom(cost)}</b>. Oxirgisi: {formatDay(last!)}</> : "Hali kirim yo'q"}</p>
              {gives && <p className="muted">Olib keladi: {gives}</p>}
              {s.note && <p className="muted">{s.note}</p>}
              {receipts > 0 && <p><Link className="link" href={`/boshqaruv/kirim?kimdan=${s.id}`}>Kirimlarini ko'rish</Link></p>}
              <details>
                <summary className="link">O'zgartirish</summary>
                <ActionForm action={editSupplier.bind(null, s.id)}><Fields s={s} /><button className="button">Saqlash</button></ActionForm>
              </details>
            </section>
          ))}
          {!rows.length && <div className="empty"><b>Hali yetkazib beruvchi yo'q</b><p>Kirim qilganda yozilgan nom ham shu ro'yxatga tushadi.</p></div>}
        </div>
        <section className="panel">
          <h2>Yangi yetkazib beruvchi</h2>
          <ActionForm action={editSupplier.bind(null, null)} resetOnOk><Fields /><button className="button">Qo'shish</button></ActionForm>
        </section>
      </div>
    </>
  );
}
