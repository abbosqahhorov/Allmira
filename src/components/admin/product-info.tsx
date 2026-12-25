import Link from "next/link";
import { copyFrom, editMeasures, editModels } from "@/app/boshqaruv/setup-actions";
import { MEASURES, type Fit, type Measures, type Models } from "@/lib/product-details";
import type { Check, getProductInfo } from "@/server/product-info";
import { getT } from "@/server/staff-i18n";
import { ActionForm } from "./form";

type Product = { id: number; categoryId: number; measures: Measures; models: Models; fit: Fit | null };
type Info = Awaited<ReturnType<typeof getProductInfo>>;

/** Yetishmagan ma'lumotlar ro'yxati: bosilsa, o'sha joyga o'tadi */
export async function Completeness({ percent, list }: { percent: number; list: Check[] }) {
  const t = await getT();
  const missing = list.filter((x) => !x.done);
  return (
    <section className="panel completeness">
      <div className="panel-head"><h2>{t("Ma'lumot to'liqligi")}</h2><b>{percent}%</b></div>
      <div className="fill-bar" role="img" aria-label={`${percent}%`}><i style={{ width: `${percent}%` }} /></div>
      {missing.length
        ? <><p className="muted">{t("Shular yozilsa, xaridor savol bermasdan tanlaydi:")}</p><div className="pills">{missing.map((x) => <a key={x.name} href={`#${x.part}`}>{t.say(x.name)}</a>)}</div></>
        : <p className="muted">{t("Hammasi yozilgan.")}</p>}
    </section>
  );
}

export async function MeasureTable({ product, info }: { product: Product; info: Info }) {
  const t = await getT();
  return (
    <section className="panel stack" id="olcham">
      <h2>{t("Razmer o'lchamlari")}</h2>
      {info.asked.length ? (
        <ActionForm action={editMeasures.bind(null, product.id)}>
          <p className="muted">{t("Kiyimni tekis yoyib o'lchang, santimetrda yozing. Hamma rangga bir xil.")}</p>
          <div className="scroll-x">
            <table className="table compact measures">
              <thead><tr><th>{t("Razmer")}</th>{info.asked.map((m) => <th key={m}>{t.say(MEASURES[m])}</th>)}</tr></thead>
              <tbody>
                {info.sizes.map(({ key, label }) => (
                  <tr key={key}>
                    <td>{label || t("Bitta variant")}</td>
                    {info.asked.map((m) => <td key={m}><input name={`olcham-${key}:${m}`} defaultValue={product.measures[key]?.[m] ?? ""} inputMode="decimal" maxLength={8} autoComplete="off" aria-label={`${label} ${t.say(MEASURES[m])}`} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="button">{t("Saqlash")}</button>
        </ActionForm>
      ) : <p>{t.rich("Bu turda qaysi o'lchamlar so'ralishi belgilanmagan. {link} belgilang.", { link: <Link key="link" className="link" href={`/boshqaruv/kategoriyalar/${product.categoryId}#olcham`}>{t("Tur sozlamasida")}</Link> })}</p>}
    </section>
  );
}

export async function ModelForm({ product, info }: { product: Product; info: Info }) {
  const t = await getT();
  const sized = info.sizes.some((s) => s.label);
  return (
    <section className="panel stack" id="model">
      <h2>{t("Suratdagi model va razmer maslahati")}</h2>
      <ActionForm action={editModels.bind(null, product.id)}>
        {info.colors.map(({ key, name }) => (
          <div key={key} className="inline">
            <input type="hidden" name="color" value={key} />
            <label className="field"><span>{[name, t("modelning bo'yi, sm")].filter(Boolean).join(": ")}</span><input name={`height-${key}`} defaultValue={product.models[key]?.height ?? ""} inputMode="numeric" maxLength={3} autoComplete="off" /></label>
            {sized && <label className="field"><span>{t("Kiygan razmeri")}</span><select name={`size-${key}`} defaultValue={product.models[key]?.size ?? ""}><option value="">{t("Yozilmagan")}</option>{info.sizes.map((s) => <option key={s.key} value={s.label}>{s.label}</option>)}</select></label>}
          </div>
        ))}
        {sized && (
          <label className="field"><span>{t("Razmer maslahati")}</span>
            <select name="fit" defaultValue={product.fit ?? ""}>
              <option value="">{t("Sharhlardan o'zi chiqsin")}</option>
              <option value="small">{t("Kichikroq keladi: bir razmer katta oling")}</option>
              <option value="true">{t("Razmeriga mos keladi")}</option>
              <option value="large">{t("Kattaroq keladi: bir razmer kichik oling")}</option>
            </select>
          </label>
        )}
        <button className="button">{t("Saqlash")}</button>
      </ActionForm>
    </section>
  );
}

export async function CopyForm({ product, info }: { product: Product; info: Info }) {
  const t = await getT();
  if (!info.twins.length) return null;
  return (
    <details className="panel">
      <summary className="link">{t("Ma'lumotni o'xshash tovardan ko'chirish")}</summary>
      <ActionForm action={copyFrom.bind(null, product.id)}>
        <p className="muted">{t("Xususiyatlar, o'lchamlar, brend va razmer maslahati ko'chiriladi. Bu tovarda yozilgani o'zgarmaydi.")}</p>
        <div className="inline">
          <label className="field"><span>{t("Qaysi tovardan")}</span><select name="fromId" required defaultValue=""><option value="" disabled>{t("Tanlang")}</option>{info.twins.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <button className="button soft">{t("Ko'chirish")}</button>
        </div>
      </ActionForm>
    </details>
  );
}
