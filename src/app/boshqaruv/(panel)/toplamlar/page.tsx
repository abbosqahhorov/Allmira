import Image from "next/image";
import Link from "next/link";
import { FileInput } from "@/components/admin/file-input";
import { ActionForm } from "@/components/admin/form";
import { listCollections } from "@/server/marketing";
import { requireRight } from "@/server/session";
import { Icon } from "@/components/icon";
import { tashkentDay } from "@/lib/format";
import { getRawCards } from "@/server/catalog";
import { editCollection, orderCollection } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("To'plamlar") });

export default async function CollectionsPage() {
  const t = await getT();
  await requireRight("sayt");
  const [rows, cards] = await Promise.all([listCollections(), getRawCards()]);
  const now = new Date();
  return (
    <>
      <h1>{t("To'plamlar")}</h1>
      <p className="muted">{t("Bosh sahifada va menyuda birinchi uchtasi turadi. Tartibini strelka bilan o'zgartiring.")}</p>
      <div className="columns main-first">
        <div className="tile-grid">
          {rows.map((c, i) => {
            const ended = c.endsAt && c.endsAt <= now, early = c.startsAt && c.startsAt > now;
            return (
            <div key={c.id} className="tile-moved">
            <Link className="panel tile" href={`/boshqaruv/toplamlar/${c.id}`}>
              {c.image ? <Image src={c.image} alt="" width={170} height={300} /> : <span className="thumb" />}
              <span><b>{c.name}</b>{c.isActive && !ended && !early && <span className="muted">{t("{n} ta tovar", { n: new Set(cards.filter((x) => x.collections.some((y) => y.id === c.id)).map((x) => x.productId)).size })}</span>}<span className={`status ${c.isActive && !ended && !early ? "active" : "hidden"}`}>{!c.isActive ? t("Yashirin") : ended ? t("Muddati tugagan") : early ? t("{day}dan chiqadi", { day: t.day(tashkentDay(c.startsAt!)) }) : t("Saytda")}</span></span>
            </Link>
            <ActionForm action={orderCollection.bind(null, c.id)}>
              <span className="movers"><button name="step" value="-1" disabled={i === 0} aria-label={t("{name}, oldinga", { name: c.name })}><Icon name="left" /></button><button name="step" value="1" disabled={i === rows.length - 1} aria-label={t("{name}, orqaga", { name: c.name })}><Icon name="right" /></button></span>
            </ActionForm>
            </div>
            );
          })}
          {!rows.length && <div className="empty"><b>{t("Hali to'plam yo'q")}</b></div>}
        </div>
        <section className="panel">
          <h2>{t("Yangi to'plam")}</h2>
          <ActionForm action={editCollection.bind(null, null)}>
            <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={120} placeholder={t("Yangi yil to'plami")} /></label>
            <label className="field"><span>{t("Tavsifi")}</span><input name="subtitle" maxLength={200} /></label>
            <label className="field"><span>{t("Surati (ixtiyoriy)")}</span><FileInput name="image" accept="image/jpeg,image/png,image/webp" /></label>
            <button className="button">{t("Ochish")}</button>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
