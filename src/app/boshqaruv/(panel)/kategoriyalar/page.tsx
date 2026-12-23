import { ActionForm } from "@/components/admin/form";
import { listCategoriesForAdmin } from "@/server/marketing";
import { requireStaff } from "@/server/session";
import { addCategory, editCategory } from "../../manage-actions";

export const metadata = { title: "Kategoriyalar" };
const POLICY = { exchange_and_refund: "Almashtiriladi va puli qaytariladi", exchange_only: "Faqat almashtiriladi", defect_only: "Faqat nuqsoni bo'lsa" };

export default async function CategoriesPage() {
  await requireStaff("owner");
  const rows = await listCategoriesForAdmin();
  const roots = rows.filter((r) => r.c.parentId === null);
  return (
    <>
      <h1>Kategoriyalar</h1>
      <div className="columns main-first">
        <div className="stack">
          {roots.map((root) => (
            <section key={root.c.id} className="panel">
              <h2>{root.c.name}</h2>
              <ul className="history">
                {[root, ...rows.filter((r) => r.c.parentId === root.c.id)].map(({ c, products, axes }) => (
                  <li key={c.id}>
                    <details>
                      <summary className="zone-line"><b>{c.id === root.c.id ? "Bo'limning o'zi" : c.name}</b><span>{products} ta tovar{axes && `. Tanlanadi: ${axes.toLowerCase()}`}</span>{!c.isActive && <span className="status hidden">Yashirin</span>}</summary>
                      <ActionForm action={editCategory.bind(null, c.id)}>
                        <label className="field"><span>Nomi</span><input name="name" required maxLength={120} defaultValue={c.name} /></label>
                        <div className="two">
                          <label className="field"><span>Qaytarish qoidasi</span><select name="returnPolicy" defaultValue={c.returnPolicy}>{Object.entries(POLICY).map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
                          <label className="field"><span>Muddati, kun</span><input name="returnDays" inputMode="numeric" required defaultValue={c.returnDays} /></label>
                        </div>
                        <label className="check"><input type="checkbox" name="isActive" defaultChecked={c.isActive} /> Saytda ko'rinsin</label>
                        <button className="button">Saqlash</button>
                      </ActionForm>
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <section className="panel">
          <h2>Yangi tur qo'shish</h2>
          <ActionForm action={addCategory} resetOnOk>
            <label className="field"><span>Nomi</span><input name="name" required maxLength={120} placeholder="Poyabzal" /></label>
            <label className="field"><span>Qaysi bo'limda</span><select name="parentId" required defaultValue=""><option value="" disabled>Tanlang</option>{roots.map(({ c }) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="field"><span>Qaysi turga o'xshaydi</span><select name="likeId" required defaultValue=""><option value="" disabled>Tanlang</option>{roots.map((r) => <optgroup key={r.c.id} label={r.c.name}>{rows.filter((x) => x.c.parentId === r.c.id).map(({ c }) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></label>
            <button className="button">Qo'shish</button>
          </ActionForm>
          <p className="muted note">Razmer va rang tanlash, filtrlar va qaytarish qoidasi o'xshash turdan olinadi.</p>
        </section>
      </div>
    </>
  );
}
