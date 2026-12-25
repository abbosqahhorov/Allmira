import Image from "next/image";
import Link from "next/link";
import { FileInput } from "@/components/admin/file-input";
import { ActionForm } from "@/components/admin/form";
import { ProductPicker } from "@/components/admin/product-picker";
import { getFamilySets, listFamilySets } from "@/server/family";
import { listProductsForAdmin } from "@/server/products";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";
import { dropFamily, editFamily } from "../../site-actions";

export const generateMetadata = async () => ({ title: (await getT())("Ona-bola to'plamlari") });
type Row = Awaited<ReturnType<typeof listFamilySets>>[number];

async function Fields({ row, products }: { row?: Row; products: { id: number; name: string }[] }) {
  const t = await getT();
  return (
    <>
      <label className="field"><span>{t("Nomi")}</span><input name="title" required maxLength={80} defaultValue={row?.title} placeholder={t("Baxmal ko'ylaklar: ona va qiz")} /></label>
      <label className="field"><span>{t("Izohi")}</span><input name="subtitle" maxLength={200} defaultValue={row?.subtitle} /></label>
      <ProductPicker products={products} start={row?.productIds ?? []} />
      <label className="field"><span>{row?.image ? t("Yangi surat (ixtiyoriy)") : t("Birga kiygan surati (ixtiyoriy)")}</span><FileInput name="image" accept="image/jpeg,image/png,image/webp" /></label>
      <label className="check"><input type="checkbox" name="isActive" defaultChecked={row?.isActive ?? true} /> {t("Saytda ko'rinsin")}</label>
    </>
  );
}

export default async function FamilyAdminPage() {
  const t = await getT();
  await requireRight("sayt");
  const [rows, all, shown] = await Promise.all([listFamilySets(), listProductsForAdmin(), getFamilySets()]);
  const products = all.map((p) => ({ id: p.id, name: p.name }));
  return (
    <>
      <div className="page-head"><h1>{t("Ona-bola to'plamlari")}</h1><Link className="button soft" href="/ona-bola" target="_blank">{t("Saytda ko'rish")}</Link></div>
      <p className="muted">{t("Ona va bolaning bir xil uslubdagi kiyimlari birga turadi, xaridor hammasini birdan savatga soladi. Bittasi tugasa, to'plam saytdan o'zi yashirinadi.")}</p>
      <div className="columns main-first">
        <div className="stack">
          {rows.map((r) => (
            <section key={r.id} className="panel stack">
              <div className="page-head">
                <span><b>{r.title}</b> <span className={`status ${shown.some((s) => s.id === r.id) ? "active" : "hidden"}`}>{!r.isActive ? t("Yashirin") : shown.some((s) => s.id === r.id) ? t("Saytda") : t("Tovari tugagan")}</span></span>
                <ActionForm action={dropFamily.bind(null, r.id)}><button className="link danger">{t("O'chirish")}</button></ActionForm>
              </div>
              {r.image && <Image className="collection-image" src={r.image} alt="" width={339} height={400} />}
              <p className="muted">{r.productIds.map((id) => products.find((p) => p.id === id)?.name ?? `#${id}`).join(", ")}</p>
              <details><summary className="link">{t("Tahrirlash")}</summary><ActionForm action={editFamily.bind(null, r.id)}><Fields row={r} products={products} /><button className="button">{t("Saqlash")}</button></ActionForm></details>
            </section>
          ))}
          {!rows.length && <div className="empty"><b>{t("Hali to'plam yo'q")}</b></div>}
        </div>
        <section className="panel">
          <h2>{t("Yangi to'plam")}</h2>
          <ActionForm key={rows.length} action={editFamily.bind(null, null)} resetOnOk><Fields products={products} /><button className="button">{t("Qo'shish")}</button></ActionForm>
        </section>
      </div>
    </>
  );
}
