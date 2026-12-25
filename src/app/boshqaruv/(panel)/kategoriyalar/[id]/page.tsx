import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryFields } from "@/components/admin/category-fields";
import { ActionForm } from "@/components/admin/form";
import { getCategoryForAdmin, listAttributes } from "@/server/attributes";
import { MEASURES } from "@/lib/product-details";
import { requireRight } from "@/server/session";
import { editCategory } from "../../../manage-actions";
import { editCategoryAttributes, editCategoryMeasures } from "../../../setup-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Kategoriya sozlamasi") });

export default async function CategorySettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  await requireRight("tovar_ozgartirish");
  const id = Number((await params).id);
  const category = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getCategoryForAdmin(id) : null;
  if (!category) notFound();
  const own = new Map(category.attributes.map((a) => [a.attributeId, a]));
  const place = (attributeId: number) => own.get(attributeId)?.sort ?? 1000;
  const rows = (await listAttributes()).sort((a, b) => place(a.id) - place(b.id));
  const locked = category.products > 0;
  return (
    <>
      <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/boshqaruv/kategoriyalar">{t("Kategoriyalar")}</Link> / {category.parent ? `${category.parent} / ` : ""}{category.name}</nav>
      <h1>{category.name}</h1>
      <div className="columns main-first">
        {category.children ? (
          <section className="panel"><h2>{t("Xususiyatlari")}</h2><p>{t("Bu bo'lim. Rang, razmer va xususiyatlar uning ichidagi har turda alohida sozlanadi.")}</p></section>
        ) : (
          <section className="panel flush">
            <div className="panel-head"><h2>{t("Xususiyatlari")}</h2><Link className="link" href="/boshqaruv/kategoriyalar/xususiyatlar">{t("Ro'yxatni o'zgartirish")}</Link></div>
            <ActionForm action={editCategoryAttributes.bind(null, id)}>
              <table className="table cards setup">
                <thead><tr><th>{t("Xususiyat")}</th><th>{t("Vazifasi")}</th><th>{t("Filtrda")}</th><th>{t("Majburiy")}</th></tr></thead>
                <tbody>
                  {rows.map((a) => {
                    const mine = own.get(a.id);
                    const role = !mine ? "none" : mine.isVariant ? "variant" : "fact";
                    const fixed = locked && role === "variant";
                    return (
                      <tr key={a.id}>
                        <td><b>{a.name}</b>{a.type === "choice" && a.values.length > 0 && <div className="muted">{a.values.slice(0, 5).map((v) => v.value).join(", ")}{a.values.length > 5 && "…"}</div>}<input type="hidden" name="attributeId" value={a.id} /></td>
                        <td data-label={t("Vazifasi")}>
                          {fixed ? <><input type="hidden" name={`role-${a.id}`} value="variant" />{t("Xaridor tanlaydi")}</> : (
                            <select name={`role-${a.id}`} defaultValue={role} aria-label={t("{name}, vazifasi", { name: a.name })}>
                              <option value="none">{t("Kerak emas")}</option>
                              {a.type === "choice" && (!locked || role === "variant") && <option value="variant">{t("Xaridor tanlaydi")}</option>}
                              <option value="fact">{t("Tovar haqida ma'lumot")}</option>
                            </select>
                          )}
                        </td>
                        <td data-label={a.type === "choice" ? t("Filtrda") : undefined}>{a.type === "choice" ? <label className="check"><input type="checkbox" name={`filter-${a.id}`} defaultChecked={mine?.isFilter} aria-label={t("{name}, filtrda chiqsin", { name: a.name })} /></label> : null}</td>
                        <td data-label={t("Majburiy")}>{fixed ? <span className="muted">{t("Doim")}</span> : <label className="check"><input type="checkbox" name={`required-${a.id}`} defaultChecked={mine?.isRequired} aria-label={t("{name}, majburiy", { name: a.name })} /></label>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="panel-foot"><button className="button">{t("Saqlash")}</button></div>
            </ActionForm>
          </section>
        )}
        <div className="stack">
          <section className="panel">
            <h2>{t("Nomi va qaytarish qoidasi")}</h2>
            <ActionForm action={editCategory.bind(null, id)}><CategoryFields category={category} /></ActionForm>
          </section>
          {!category.children && (
            <section className="panel" id="olcham">
              <h2>{t("Razmer o'lchamlari")}</h2>
              <ActionForm action={editCategoryMeasures.bind(null, id)}>
                <p className="muted">{t("Shu turdagi kiyimning qayerlari o'lchanadi? Belgilanganlari har tovarda so'raladi va saytda jadval bo'lib chiqadi.")}</p>
                <div className="options">{Object.entries(MEASURES).map(([key, name]) => <label key={key}><input type="checkbox" name="measure" value={key} defaultChecked={category.measures.some((m) => m === key)} />{t.say(name)}</label>)}</div>
                <button className="button">{t("Saqlash")}</button>
              </ActionForm>
            </section>
          )}
          <section className="panel">
            <h2>{t("Qanday ishlaydi")}</h2>
            <p><b>{t("Xaridor tanlaydi:")}</b> {t("razmer yoki rang kabi. Har biriga alohida qoldiq yuritiladi.")}</p>
            <p><b>{t("Tovar haqida ma'lumot:")}</b> {t("mato yoki mavsum kabi. Tovar sahifasida yoziladi.")}</p>
            <p><b>{t("Majburiy:")}</b> {t("yozilmaguncha tovar saytga chiqmaydi.")}</p>
            {locked && <p className="muted">{t("Bu turda {n} ta tovar bor, shuning uchun xaridor tanlaydigan xususiyatlar o'zgarmaydi.", { n: category.products })}</p>}
          </section>
        </div>
      </div>
    </>
  );
}
