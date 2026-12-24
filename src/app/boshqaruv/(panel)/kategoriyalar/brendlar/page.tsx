import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { listBrands } from "@/server/attributes";
import { requireRight } from "@/server/session";
import { editBrand } from "../../../setup-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Brendlar") });

export default async function BrandsPage() {
  const t = await getT();
  await requireRight("tovar_ozgartirish");
  const rows = await listBrands();
  return (
    <>
      <nav className="crumbs" aria-label={t("Yo'l")}><Link href="/boshqaruv/kategoriyalar">{t("Kategoriyalar")}</Link> / {t("Brendlar")}</nav>
      <h1>{t("Brendlar")}</h1>
      <div className="columns main-first">
        <section className="panel">
          {rows.length ? (
            <ul className="history">
              {rows.map((b) => (
                <li key={b.id}>
                  <details>
                    <summary className="zone-line"><b>{b.name}</b><span>{t("{n} ta tovar", { n: b.products })}</span></summary>
                    <ActionForm action={editBrand.bind(null, b.id)}>
                      <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={80} defaultValue={b.name} /></label>
                      <div className="buttons"><button className="button" name="action" value="save">{t("Saqlash")}</button>{!b.products && <button className="button danger" name="action" value="delete">{t("O'chirish")}</button>}</div>
                    </ActionForm>
                  </details>
                </li>
              ))}
            </ul>
          ) : <div className="empty"><b>{t("Hali brend yo'q")}</b><p>{t("Brend qo'shilsa, tovar sahifasida nomi yoziladi.")}</p></div>}
        </section>
        <section className="panel">
          <h2>{t("Brend qo'shish")}</h2>
          <ActionForm action={editBrand.bind(null, null)} resetOnOk>
            <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={80} /></label>
            <button className="button">{t("Qo'shish")}</button>
          </ActionForm>
          <p className="muted note">{t("Tovarga brendni uning sahifasidagi “Turi va xususiyatlari” qismida tanlaysiz.")}</p>
        </section>
      </div>
    </>
  );
}
