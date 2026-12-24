import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { Icon } from "@/components/icon";
import { swatchStyle } from "@/components/shop/card";
import { listAttributes } from "@/server/attributes";
import { requireRight } from "@/server/session";
import { addAttribute, editValue } from "../../../setup-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Rang, razmer va xususiyatlar") });

export default async function AttributesPage({ searchParams }: { searchParams: Promise<{ x?: string }> }) {
  const t = await getT();
  await requireRight("tovar_ozgartirish");
  const rows = await listAttributes();
  const { x } = await searchParams;
  const current = rows.find((r) => String(r.id) === x) ?? rows[0];
  return (
    <>
      <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/boshqaruv/kategoriyalar">{t("Kategoriyalar")}</Link> / {t("Xususiyatlar")}</nav>
      <h1>{t("Rang, razmer va xususiyatlar")}</h1>
      <nav className="tabs" aria-label={t("Xususiyatlar")}>
        {rows.map((r) => <Link key={r.id} href={`?x=${r.id}`} aria-current={r.id === current?.id ? "page" : undefined}>{r.name} {r.type === "choice" && <span>{r.values.length}</span>}</Link>)}
      </nav>
      <div className="columns main-first">
        {current ? (
          <section key={current.id} className="panel stack">
            <div className="panel-head"><h2>{current.name}{current.unit && `, ${current.unit}`}</h2><span className="muted">{t("{n} ta turda", { n: current.categories })}</span></div>
            {current.type === "choice" ? (
              <>
                <ActionForm action={editValue.bind(null, current.id, null)} resetOnOk>
                  <div className="inline">
                    {current.isVisual && <label className="field color-field"><span>{t("Rangi")}</span><input type="color" name="swatch" defaultValue="#5b3fa8" /></label>}
                    <label className="field"><span>{t("Yangi qiymat")}</span><input name="value" required maxLength={60} placeholder={current.isVisual ? t("Masalan: moviy") : t("Masalan: 3XL")} /></label>
                    <button className="button">{t("Qo'shish")}</button>
                  </div>
                </ActionForm>
                <ol className="history">
                  {current.values.map((v, i) => (
                    <li key={v.id}>
                      <details>
                        <summary className="zone-line">{current.isVisual && <i className="dot" style={swatchStyle(v.swatch)} />}<b>{v.value}</b><span>{v.products ? t("{n} ta tovarda", { n: v.products }) : t("Ishlatilmagan")}</span></summary>
                        <ActionForm action={editValue.bind(null, current.id, v.id)}>
                          <div className="inline">
                            {current.isVisual && <label className="field color-field"><span>{t("Rangi")}</span><input type="color" name="swatch" defaultValue={v.swatch ?? "#cccccc"} /></label>}
                            <label className="field"><span>{t("Nomi")}</span><input name="value" required maxLength={60} defaultValue={v.value} /></label>
                          </div>
                          <div className="buttons">
                            <button className="button" name="action" value="save">{t("Saqlash")}</button>
                            <button className="button soft" name="action" value="up" disabled={!i} aria-label={t("{value}, tepaga", { value: v.value })}><Icon name="up" /></button>
                            <button className="button soft" name="action" value="down" disabled={i === current.values.length - 1} aria-label={t("{value}, pastga", { value: v.value })}><Icon name="down" /></button>
                            {!v.products && <button className="button danger" name="action" value="delete">{t("O'chirish")}</button>}
                          </div>
                        </ActionForm>
                      </details>
                    </li>
                  ))}
                </ol>
                <p className="muted">{t("Saytda va tovar qo'shishda shu tartibda chiqadi. Nomi o'zgarsa, hamma tovarda birdan o'zgaradi.")}</p>
              </>
            ) : <p>{t("Bu xususiyat har tovarda matn bilan yoziladi.")}</p>}
          </section>
        ) : <div className="empty"><b>{t("Hali xususiyat yo'q")}</b></div>}
        <section className="panel">
          <h2>{t("Yangi xususiyat")}</h2>
          <ActionForm action={addAttribute} resetOnOk>
            <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={60} placeholder={t("Masalan: Hajmi")} /></label>
            <label className="field"><span>{t("Qanday to'ldiriladi")}</span><select name="type" defaultValue="choice"><option value="choice">{t("Ro'yxatdan tanlanadi")}</option><option value="text">{t("Matn bilan yoziladi")}</option></select></label>
            <label className="field"><span>{t("O'lchov birligi (ixtiyoriy)")}</span><input name="unit" maxLength={20} placeholder={t("ml, sm, GB")} /></label>
            <button className="button">{t("Qo'shish")}</button>
          </ActionForm>
          <p className="muted note">{t.rich("Ro'yxatdan tanlanadigani filtrda chiqadi va xaridor tanlay oladi. Keyin uni {link} yoqasiz.", { link: <Link key="link" className="link" href="/boshqaruv/kategoriyalar">{t("kerakli turda")}</Link> })}</p>
        </section>
      </div>
    </>
  );
}
