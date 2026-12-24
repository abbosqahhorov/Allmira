import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { listCollections } from "@/server/marketing";
import { requireStaff } from "@/server/session";
import { editCollection } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("To'plamlar") });

export default async function CollectionsPage() {
  const t = await getT();
  await requireStaff("owner");
  const rows = await listCollections();
  return (
    <>
      <h1>{t("To'plamlar")}</h1>
      <div className="columns main-first">
        <div className="tile-grid">
          {rows.map(({ c, products }) => (
            <Link key={c.id} className="panel tile" href={`/boshqaruv/toplamlar/${c.id}`}>
              {c.image ? <Image src={c.image} alt="" width={170} height={300} /> : <span className="thumb" />}
              <span><b>{c.name}</b><span className="muted">{t("{n} ta tovar", { n: products })}</span><span className={`status ${c.isActive ? "active" : "hidden"}`}>{c.isActive ? t("Saytda") : t("Yashirin")}</span></span>
            </Link>
          ))}
          {!rows.length && <div className="empty"><b>{t("Hali to'plam yo'q")}</b></div>}
        </div>
        <section className="panel">
          <h2>{t("Yangi to'plam")}</h2>
          <ActionForm action={editCollection.bind(null, null)}>
            <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={120} placeholder={t("Yangi yil to'plami")} /></label>
            <label className="field"><span>{t("Tavsifi")}</span><input name="subtitle" maxLength={200} /></label>
            <label className="field"><span>{t("Surati (ixtiyoriy)")}</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="file" /></label>
            <button className="button">{t("Ochish")}</button>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
