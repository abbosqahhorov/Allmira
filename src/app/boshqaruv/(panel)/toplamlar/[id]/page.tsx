import { FileInput } from "@/components/admin/file-input";
import { DateInput } from "@/components/admin/date-input";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { RuleFields } from "@/components/admin/collection-rule";
import { tashkentDay } from "@/lib/format";
import { getRawCards, oneEach } from "@/server/catalog";
import { getCollectionForAdmin, lastDay, ruleOptions } from "@/server/marketing";
import { listProductsForAdmin } from "@/server/products";
import { requireRight } from "@/server/session";
import { collectionProduct, editCollection } from "../../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("To'plam") });

export default async function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  await requireRight("sayt");
  const id = Number((await params).id);
  const collection = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getCollectionForAdmin(id) : null;
  if (!collection) notFound();
  const [options, cards] = await Promise.all([ruleOptions(), getRawCards()]);
  const auto = oneEach(cards.filter((c) => c.collections.some((x) => x.id === id) && !collection.products.some((p) => p.id === c.productId)));
  const others = (await listProductsForAdmin()).filter((p) => !collection.products.some((x) => x.id === p.id));
  return (
    <>
      <div className="page-head"><h1>{collection.name}</h1>{collection.isActive && <Link className="button soft" href={`/toplam/${collection.slug}`} target="_blank">{t("Saytda ko'rish")}</Link>}</div>
      <div className="columns main-first">
        <section className="panel stack">
          <h2>{t("Ichidagi tovarlar")}</h2>
          {collection.products.length ? (
            <ul className="lines">
              {collection.products.map((p) => (
                <li key={p.id}>
                  {p.image ? <Image className="thumb" src={p.image} alt="" width={112} height={136} /> : <span className="thumb" />}
                  <div><b>{p.name}</b>{p.status !== "active" && <div className="muted">{t("Saytda ko'rinmaydi")}</div>}</div>
                  <ActionForm action={collectionProduct.bind(null, id)}><input type="hidden" name="productId" value={p.id} /><button className="link">{t("Olib tashlash")}</button></ActionForm>
                </li>
              ))}
            </ul>
          ) : <p className="muted">{t("Hali tovar yo'q. Pastdan qo'shing.")}</p>}
          {others.length > 0 && (
            <ActionForm action={collectionProduct.bind(null, id)}>
              <input type="hidden" name="action" value="add" />
              <div className="inline"><label className="field"><span>{t("Tovar qo'shish")}</span><select key={collection.products.length} name="productId" required defaultValue=""><option value="" disabled>{t("Tanlang")}</option>{others.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button className="button soft">{t("Qo'shish")}</button></div>
            </ActionForm>
          )}
          {auto.length > 0 && (
            <>
              <h2>{t("O'zi qo'shilganlari: {n} ta", { n: auto.length })}</h2>
              <ul className="lines">{auto.slice(0, 40).map((c) => <li key={c.key}>{c.photos[0] ? <Image className="thumb" src={c.photos[0]} alt="" width={112} height={136} /> : <span className="thumb" />}<div><b>{c.name}</b><div className="muted">{c.department.name}, {t.som(c.price)}</div></div></li>)}</ul>
            </>
          )}
        </section>
        <section className="panel">
          <h2>{t("Ko'rinishi")}</h2>
          {collection.image && <Image className="collection-image" src={collection.image} alt="" width={339} height={600} />}
          <ActionForm action={editCollection.bind(null, id)}>
            <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={120} defaultValue={collection.name} /></label>
            <label className="field"><span>{t("Tavsifi")}</span><input name="subtitle" maxLength={200} defaultValue={collection.subtitle} /></label>
            <label className="field"><span>{t("Yangi surat (ixtiyoriy)")}</span><FileInput name="image" accept="image/jpeg,image/png,image/webp" /></label>
            <div className="two">
              <label className="field"><span>{t("Qaysi kundan (ixtiyoriy)")}</span><DateInput name="from" defaultValue={collection.startsAt ? tashkentDay(collection.startsAt) : ""} /></label>
              <label className="field"><span>{t("Oxirgi kuni (ixtiyoriy)")}</span><DateInput name="until" defaultValue={collection.endsAt ? lastDay(collection.endsAt) : ""} /></label>
            </div>
            <h2>{t("O'zi qo'shiladigan tovarlar")}</h2>
            <RuleFields rule={collection.rule} options={options} />
            <label className="check"><input type="checkbox" name="isActive" defaultChecked={collection.isActive} /> {t("Saytda ko'rinsin")}</label>
            <button className="button">{t("Saqlash")}</button>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
