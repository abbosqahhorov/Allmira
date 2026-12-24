import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { Icon } from "@/components/icon";
import { listCategoriesForAdmin } from "@/server/marketing";
import { requireRight } from "@/server/session";
import { addCategory } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Kategoriyalar") });

export default async function CategoriesPage() {
  const t = await getT();
  await requireRight("tovar_ozgartirish");
  const rows = await listCategoriesForAdmin();
  const roots = rows.filter((r) => r.c.parentId === null);
  return (
    <>
      <div className="page-head">
        <h1>{t("Kategoriyalar")}</h1>
        <div className="buttons"><Link className="button soft" href="/boshqaruv/kategoriyalar/xususiyatlar">{t("Rang, razmer va xususiyatlar")}</Link><Link className="button soft" href="/boshqaruv/kategoriyalar/brendlar">{t("Brendlar")}</Link></div>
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
                        <b>{c.id === root.c.id ? t("Bo'limning o'zi") : c.name}</b>
                        <span>{c.id === root.c.id && children.length ? t("{n} ta tur", { n: children.length }) : [t("{n} ta tovar", { n: products }), axes && t("Tanlanadi: {axes}", { axes: axes.toLowerCase() })].filter(Boolean).join(". ")}</span>
                        {!c.isActive && <span className="status hidden">{t("Yashirin")}</span>}<Icon name="right" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        <section className="panel">
          <h2>{t("Yangi qo'shish")}</h2>
          <ActionForm action={addCategory} resetOnOk>
            <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={120} placeholder={t("Poyabzal")} /></label>
            <label className="field"><span>{t("Qayerda turadi")}</span><select name="parentId" defaultValue=""><option value="">{t("Yangi bo'lim")}</option>{roots.map(({ c }) => <option key={c.id} value={c.id}>{t("{name} ichida", { name: c.name })}</option>)}</select></label>
            <label className="field"><span>{t("Qaysi turga o'xshaydi")}</span><select name="likeId" defaultValue=""><option value="">{t("Hech qaysi, o'zim sozlayman")}</option>{roots.map((r) => <optgroup key={r.c.id} label={r.c.name}>{rows.filter((x) => x.c.parentId === r.c.id).map(({ c }) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}</select></label>
            <button className="button">{t("Qo'shish")}</button>
          </ActionForm>
          <p className="muted note">{t("Razmer va rang tanlash, filtrlar va qaytarish qoidasi o'xshash turdan olinadi. Keyin turni ochib, o'zgartirsangiz bo'ladi.")}</p>
        </section>
      </div>
    </>
  );
}
