import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { Icon } from "@/components/icon";
import { listCategoriesForAdmin } from "@/server/marketing";
import { requireStaff } from "@/server/session";
import { addCategory } from "../../manage-actions";

export const metadata = { title: "Kategoriyalar" };

export default async function CategoriesPage() {
  await requireStaff("owner");
  const rows = await listCategoriesForAdmin();
  const roots = rows.filter((r) => r.c.parentId === null);
  return (
    <>
      <div className="page-head">
        <h1>Kategoriyalar</h1>
        <div className="buttons"><Link className="button soft" href="/boshqaruv/kategoriyalar/xususiyatlar">Rang, razmer va xususiyatlar</Link><Link className="button soft" href="/boshqaruv/kategoriyalar/brendlar">Brendlar</Link></div>
      </div>
      <div className="columns main-first">
        <div className="stack">
          {roots.map((root) => {
            const children = rows.filter((r) => r.c.parentId === root.c.id);
            return (
              <section key={root.c.id} className="panel">
                <h2>{root.c.name}</h2>
                <ul className="history">
                  {[root, ...children].map(({ c, products, axes }) => (
                    <li key={c.id}>
                      <Link className="zone-line" href={`/boshqaruv/kategoriyalar/${c.id}`}>
                        <b>{c.id === root.c.id ? "Bo'limning o'zi" : c.name}</b>
                        <span>{c.id === root.c.id && children.length ? `${children.length} ta tur` : `${products} ta tovar${axes ? `. Tanlanadi: ${axes.toLowerCase()}` : ""}`}</span>
                        {!c.isActive && <span className="status hidden">Yashirin</span>}<Icon name="right" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        <section className="panel">
          <h2>Yangi qo'shish</h2>
          <ActionForm action={addCategory} resetOnOk>
            <label className="field"><span>Nomi</span><input name="name" required maxLength={120} placeholder="Poyabzal" /></label>
            <label className="field"><span>Qayerda turadi</span><select name="parentId" defaultValue=""><option value="">Yangi bo'lim</option>{roots.map(({ c }) => <option key={c.id} value={c.id}>{c.name} ichida</option>)}</select></label>
            <label className="field"><span>Qaysi turga o'xshaydi</span><select name="likeId" defaultValue=""><option value="">Hech qaysi, o'zim sozlayman</option>{roots.map((r) => <optgroup key={r.c.id} label={r.c.name}>{rows.filter((x) => x.c.parentId === r.c.id).map(({ c }) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></label>
            <button className="button">Qo'shish</button>
          </ActionForm>
          <p className="muted note">Razmer va rang tanlash, filtrlar va qaytarish qoidasi o'xshash turdan olinadi. Keyin turni ochib, o'zgartirsangiz bo'ladi.</p>
        </section>
      </div>
    </>
  );
}
