import { desc, eq } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { PhotoForm } from "@/components/admin/photo-form";
import { db } from "@/db";
import { priceHistory, productVariants, staff } from "@/db/schema";
import { formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { getProductForAdmin } from "@/server/products";
import { requireStaff } from "@/server/session";
import { correctStock, publishProduct, removePhoto, saveProduct, uploadPhotos } from "../../../actions";

export const metadata = { title: "Tovar" };

export default async function ProductAdminPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("owner");
  const id = Number((await params).id);
  const product = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getProductForAdmin(id) : null;
  if (!product) notFound();
  const [stores, history] = await Promise.all([
    getStores(),
    db
      .select({ h: priceHistory, staff: staff.fullName })
      .from(priceHistory)
      .innerJoin(productVariants, eq(productVariants.id, priceHistory.variantId))
      .leftJoin(staff, eq(staff.id, priceHistory.staffId))
      .where(eq(productVariants.productId, id))
      .orderBy(desc(priceHistory.id))
      .limit(30),
  ]);
  const label = (variantId: number) => product.variants.find((v) => v.id === variantId)?.label;
  const shownPrice = (price: number, sale: number | null) => (sale ? `${formatSom(sale)} (chegirmasiz ${formatSom(price)})` : formatSom(price));
  const live = product.status === "active";

  return (
    <>
      <div className="page-head">
        <h1>{product.name}</h1>
        <div className="buttons">
          <Link className="button soft" href={`/boshqaruv/tovarlar/yorliq?tovar=${id}`}>Yorliq</Link>
          {live && <Link className="button soft" href={`/tovar/${product.slug}`} target="_blank">Saytda ko'rish</Link>}
          <ActionForm action={publishProduct.bind(null, id, live ? "hidden" : "active")}><button className={`button ${live ? "danger" : ""}`}>{live ? "Yashirish" : "Saytga chiqarish"}</button></ActionForm>
        </div>
      </div>

      <section className="panel stack">
        <h2>Suratlar</h2>
        {product.media.length > 0 && (
          <div className="photo-list">
            {product.media.map((m) => (
              <figure key={m.id}>
                <Image src={m.path} alt="" width={220} height={280} />
                <figcaption>{product.colors.find((c) => c.id === m.valueId)?.name}</figcaption>
                <ActionForm action={removePhoto.bind(null, id, m.id)}><button>Olib tashlash</button></ActionForm>
              </figure>
            ))}
          </div>
        )}
        <PhotoForm action={uploadPhotos.bind(null, id)}>
          <div className="inline">
            {product.colors.length > 0 && <label className="field"><span>Rangi</span><select name="colorId">{product.colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
            <label className="field"><span>Suratlar (JPG, PNG, WebP)</span><input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple required style={{ paddingBlock: 12 }} /></label>
            <button className="button soft">Yuklash</button>
          </div>
        </PhotoForm>
      </section>

      <section className="panel">
        <h2>Nomi va narxlari</h2>
        <ActionForm action={saveProduct.bind(null, id)}>
          <label className="field"><span>Nomi</span><input name="name" defaultValue={product.name} required maxLength={120} /></label>
          <label className="field"><span>Tavsifi</span><textarea name="description" defaultValue={product.description} rows={3} maxLength={3000} /></label>
          <div className="scroll-x">
            <table className="table compact">
              <thead><tr><th>Variant</th><th>Narxi, so'm</th><th>Chegirma narxi</th><th>Shtrix-kod</th></tr></thead>
              <tbody>
                {product.variants.map((v) => (
                  <tr key={v.id}>
                    <td>{v.label}<input type="hidden" name="variantId" value={v.id} /></td>
                    <td><input name={`price-${v.id}`} defaultValue={formatNumber(v.price)} inputMode="numeric" required aria-label={`${v.label}, narxi`} /></td>
                    <td><input name={`sale-${v.id}`} defaultValue={v.salePrice ? formatNumber(v.salePrice) : ""} inputMode="numeric" placeholder="Yo'q" aria-label={`${v.label}, chegirma narxi`} /></td>
                    <td><input name={`barcode-${v.id}`} defaultValue={v.barcode ?? ""} aria-label={`${v.label}, shtrix-kod`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="button">Saqlash</button>
        </ActionForm>
      </section>

      <section className="panel">
        <div className="page-head"><h2>Qoldiq</h2><Link className="link" href="/boshqaruv/kirim">Kirim qilish</Link></div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>Variant</th>{stores.map((s) => <th key={s.id} className="number">{s.name}</th>)}</tr></thead>
            <tbody>
              {product.variants.map((v) => (
                <tr key={v.id}>
                  <td>{v.label}</td>
                  {stores.map((s) => {
                    const row = v.stock.find((x) => x.storeId === s.id);
                    return <td key={s.id} className="number">{row?.onHand ?? 0}{row?.reserved ? <span className="muted">, {row.reserved} band</span> : null}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details>
          <summary className="link">Sonini qo'lda tuzatish</summary>
          <div className="stack">
            {product.variants.map((v) => stores.map((s) => (
              <ActionForm key={`${v.id}-${s.id}`} action={correctStock.bind(null, v.id, s.id)}>
                <div className="inline">
                  <label className="field"><span>{v.label}, {s.name}: haqiqiy soni</span><input name="onHand" inputMode="numeric" required defaultValue={v.stock.find((x) => x.storeId === s.id)?.onHand ?? 0} /></label>
                  <label className="field"><span>Sababi</span><input name="note" required maxLength={200} placeholder="Masalan: do'konda sotilgan" /></label>
                  <button className="button soft">Tuzatish</button>
                </div>
              </ActionForm>
            )))}
          </div>
        </details>
      </section>

      <section className="panel">
        <h2>Narxlar tarixi</h2>
        <ul className="history">
          {history.map(({ h, staff }) => (
            <li key={h.id}>
              {label(h.variantId)}: {h.oldPrice !== null && `${shownPrice(h.oldPrice, h.oldSalePrice)} o'rniga `}<b>{shownPrice(h.newPrice, h.newSalePrice)}</b>
              <span>{formatDateTime(h.createdAt)}{staff && `, ${staff}`}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
