import Link from "next/link";
import { notFound } from "next/navigation";
import { CategoryFields } from "@/components/admin/category-fields";
import { ActionForm } from "@/components/admin/form";
import { getCategoryForAdmin, listAttributes } from "@/server/attributes";
import { requireStaff } from "@/server/session";
import { editCategory } from "../../../manage-actions";
import { editCategoryAttributes } from "../../../setup-actions";

export const metadata = { title: "Kategoriya sozlamasi" };

export default async function CategorySettingsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("owner");
  const id = Number((await params).id);
  const category = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getCategoryForAdmin(id) : null;
  if (!category) notFound();
  const own = new Map(category.attributes.map((a) => [a.attributeId, a]));
  const place = (attributeId: number) => own.get(attributeId)?.sort ?? 1000;
  const rows = (await listAttributes()).sort((a, b) => place(a.id) - place(b.id));
  const locked = category.products > 0;
  return (
    <>
      <nav className="crumbs" aria-label="Yo'l"><Link href="/boshqaruv/kategoriyalar">Kategoriyalar</Link> / {category.parent ? `${category.parent} / ` : ""}{category.name}</nav>
      <h1>{category.name}</h1>
      <div className="columns main-first">
        {category.children ? (
          <section className="panel"><h2>Xususiyatlari</h2><p>Bu bo'lim. Rang, razmer va xususiyatlar uning ichidagi har turda alohida sozlanadi.</p></section>
        ) : (
          <section className="panel flush">
            <div className="panel-head"><h2>Xususiyatlari</h2><Link className="link" href="/boshqaruv/kategoriyalar/xususiyatlar">Ro'yxatni o'zgartirish</Link></div>
            <ActionForm action={editCategoryAttributes.bind(null, id)}>
              <table className="table cards setup">
                <thead><tr><th>Xususiyat</th><th>Vazifasi</th><th>Filtrda</th><th>Majburiy</th></tr></thead>
                <tbody>
                  {rows.map((a) => {
                    const mine = own.get(a.id);
                    const role = !mine ? "none" : mine.isVariant ? "variant" : "fact";
                    const fixed = locked && role === "variant";
                    return (
                      <tr key={a.id}>
                        <td><b>{a.name}</b>{a.type === "choice" && a.values.length > 0 && <div className="muted">{a.values.slice(0, 5).map((v) => v.value).join(", ")}{a.values.length > 5 && "…"}</div>}<input type="hidden" name="attributeId" value={a.id} /></td>
                        <td data-label="Vazifasi">
                          {fixed ? <><input type="hidden" name={`role-${a.id}`} value="variant" />Xaridor tanlaydi</> : (
                            <select name={`role-${a.id}`} defaultValue={role} aria-label={`${a.name}, vazifasi`}>
                              <option value="none">Kerak emas</option>
                              {a.type === "choice" && (!locked || role === "variant") && <option value="variant">Xaridor tanlaydi</option>}
                              <option value="fact">Tovar haqida ma'lumot</option>
                            </select>
                          )}
                        </td>
                        <td data-label={a.type === "choice" ? "Filtrda" : undefined}>{a.type === "choice" ? <label className="check"><input type="checkbox" name={`filter-${a.id}`} defaultChecked={mine?.isFilter} aria-label={`${a.name}, filtrda chiqsin`} /></label> : null}</td>
                        <td data-label="Majburiy">{fixed ? <span className="muted">Doim</span> : <label className="check"><input type="checkbox" name={`required-${a.id}`} defaultChecked={mine?.isRequired} aria-label={`${a.name}, majburiy`} /></label>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="panel-foot"><button className="button">Saqlash</button></div>
            </ActionForm>
          </section>
        )}
        <div className="stack">
          <section className="panel">
            <h2>Nomi va qaytarish qoidasi</h2>
            <ActionForm action={editCategory.bind(null, id)}><CategoryFields category={category} /></ActionForm>
          </section>
          <section className="panel">
            <h2>Qanday ishlaydi</h2>
            <p><b>Xaridor tanlaydi:</b> razmer yoki rang kabi. Har biriga alohida qoldiq yuritiladi.</p>
            <p><b>Tovar haqida ma'lumot:</b> mato yoki mavsum kabi. Tovar sahifasida yoziladi.</p>
            <p><b>Majburiy:</b> yozilmaguncha tovar saytga chiqmaydi.</p>
            {locked && <p className="muted">Bu turda {category.products} ta tovar bor, shuning uchun xaridor tanlaydigan xususiyatlar o'zgarmaydi.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
