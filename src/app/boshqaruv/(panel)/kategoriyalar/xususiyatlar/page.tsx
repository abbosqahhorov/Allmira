import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { Icon } from "@/components/icon";
import { swatchStyle } from "@/components/shop/card";
import { listAttributes } from "@/server/attributes";
import { requireStaff } from "@/server/session";
import { addAttribute, editValue } from "../../../setup-actions";

export const metadata = { title: "Rang, razmer va xususiyatlar" };

export default async function AttributesPage({ searchParams }: { searchParams: Promise<{ x?: string }> }) {
  await requireStaff("owner");
  const rows = await listAttributes();
  const { x } = await searchParams;
  const current = rows.find((r) => String(r.id) === x) ?? rows[0];
  return (
    <>
      <nav className="crumbs" aria-label="Yo'l"><Link href="/boshqaruv/kategoriyalar">Kategoriyalar</Link> / Xususiyatlar</nav>
      <h1>Rang, razmer va xususiyatlar</h1>
      <nav className="tabs" aria-label="Xususiyatlar">
        {rows.map((r) => <Link key={r.id} href={`?x=${r.id}`} aria-current={r.id === current?.id ? "page" : undefined}>{r.name} {r.type === "choice" && <span>{r.values.length}</span>}</Link>)}
      </nav>
      <div className="columns main-first">
        {current ? (
          <section key={current.id} className="panel stack">
            <div className="panel-head"><h2>{current.name}{current.unit && `, ${current.unit}`}</h2><span className="muted">{current.categories} ta turda</span></div>
            {current.type === "choice" ? (
              <>
                <ActionForm action={editValue.bind(null, current.id, null)} resetOnOk>
                  <div className="inline">
                    {current.isVisual && <label className="field color-field"><span>Rangi</span><input type="color" name="swatch" defaultValue="#5b3fa8" /></label>}
                    <label className="field"><span>Yangi qiymat</span><input name="value" required maxLength={60} placeholder={current.isVisual ? "Masalan: moviy" : "Masalan: 3XL"} /></label>
                    <button className="button">Qo'shish</button>
                  </div>
                </ActionForm>
                <ol className="history">
                  {current.values.map((v, i) => (
                    <li key={v.id}>
                      <details>
                        <summary className="zone-line">{current.isVisual && <i className="dot" style={swatchStyle(v.swatch)} />}<b>{v.value}</b><span>{v.products ? `${v.products} ta tovarda` : "Ishlatilmagan"}</span></summary>
                        <ActionForm action={editValue.bind(null, current.id, v.id)}>
                          <div className="inline">
                            {current.isVisual && <label className="field color-field"><span>Rangi</span><input type="color" name="swatch" defaultValue={v.swatch ?? "#cccccc"} /></label>}
                            <label className="field"><span>Nomi</span><input name="value" required maxLength={60} defaultValue={v.value} /></label>
                          </div>
                          <div className="buttons">
                            <button className="button" name="action" value="save">Saqlash</button>
                            <button className="button soft" name="action" value="up" disabled={!i} aria-label={`${v.value}, tepaga`}><Icon name="up" /></button>
                            <button className="button soft" name="action" value="down" disabled={i === current.values.length - 1} aria-label={`${v.value}, pastga`}><Icon name="down" /></button>
                            {!v.products && <button className="button danger" name="action" value="delete">O'chirish</button>}
                          </div>
                        </ActionForm>
                      </details>
                    </li>
                  ))}
                </ol>
                <p className="muted">Saytda va tovar qo'shishda shu tartibda chiqadi. Nomi o'zgarsa, hamma tovarda birdan o'zgaradi.</p>
              </>
            ) : <p>Bu xususiyat har tovarda matn bilan yoziladi.</p>}
          </section>
        ) : <div className="empty"><b>Hali xususiyat yo'q</b></div>}
        <section className="panel">
          <h2>Yangi xususiyat</h2>
          <ActionForm action={addAttribute} resetOnOk>
            <label className="field"><span>Nomi</span><input name="name" required maxLength={60} placeholder="Masalan: Hajmi" /></label>
            <label className="field"><span>Qanday to'ldiriladi</span><select name="type" defaultValue="choice"><option value="choice">Ro'yxatdan tanlanadi</option><option value="text">Matn bilan yoziladi</option></select></label>
            <label className="field"><span>O'lchov birligi (ixtiyoriy)</span><input name="unit" maxLength={20} placeholder="ml, sm, GB" /></label>
            <button className="button">Qo'shish</button>
          </ActionForm>
          <p className="muted note">Ro'yxatdan tanlanadigani filtrda chiqadi va xaridor tanlay oladi. Keyin uni <Link className="link" href="/boshqaruv/kategoriyalar">kerakli turda</Link> yoqasiz.</p>
        </section>
      </div>
    </>
  );
}
