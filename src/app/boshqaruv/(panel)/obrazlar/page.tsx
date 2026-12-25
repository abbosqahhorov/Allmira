import Image from "next/image";
import Link from "next/link";
import { FileInput } from "@/components/admin/file-input";
import { ActionForm } from "@/components/admin/form";
import { listLooks } from "@/server/looks";
import { requireRight } from "@/server/session";
import { editLook } from "../../site-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Obrazlar") });

export default async function LooksPage() {
  const t = await getT();
  await requireRight("sayt");
  const rows = await listLooks();
  return (
    <>
      <h1>{t("Obrazlar")}</h1>
      <p className="muted">{t("Bitta suratdagi hamma kiyimni xaridor birdan savatga soladi. Bosh sahifada bitta obraz turadi, bir nechtasi yoqilsa, har kuni almashadi.")}</p>
      <div className="columns main-first">
        <div className="tile-grid">
          {rows.map((l) => (
            <Link key={l.id} className="panel tile" href={`/boshqaruv/obrazlar/${l.id}`}>
              <Image src={l.image} alt="" width={340} height={440} />
              <span><b>{l.title}</b><span className="muted">{t("{n} ta tovar", { n: l.points.length })}</span>{l.isActive && <span className="status active">{t("Bosh sahifada")}</span>}</span>
            </Link>
          ))}
          {!rows.length && <div className="empty"><b>{t("Hali obraz yo'q")}</b></div>}
        </div>
        <section className="panel">
          <h2>{t("Yangi obraz")}</h2>
          <ActionForm action={editLook.bind(null, null)}>
            <label className="field"><span>{t("Sarlavhasi")}</span><input name="title" required maxLength={80} placeholder={t("Qishki sayr uchun")} /></label>
            <label className="field"><span>{t("Izohi")}</span><input name="subtitle" maxLength={200} /></label>
            <label className="field"><span>{t("Surati")}</span><FileInput name="image" accept="image/jpeg,image/png,image/webp" required /></label>
            <button className="button">{t("Davom etish")}</button>
          </ActionForm>
          <p className="muted note">{t("Keyin suratda har kiyimni bosib, tovarini tanlaysiz.")}</p>
        </section>
      </div>
    </>
  );
}
