import { desc, eq } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/admin/form";
import { PhotoForm } from "@/components/admin/photo-form";
import { swatchStyle } from "@/components/shop/card";
import { db } from "@/db";
import { priceHistory, productVariants, staff } from "@/db/schema";
import { formatDateTime, formatNumber, formatSom } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { getProductForAdmin, listProductsForAdmin } from "@/server/products";
import { getProductSetup } from "@/server/product-setup";
import { requireStaff } from "@/server/session";
import { correctStock, publishProduct, removePhoto, saveProduct, uploadPhotos } from "../../../actions";
import { addProductVariants, editCompanion, editDetails, showVariant } from "../../../setup-actions";

export const metadata = { title: "Tovar" };

export default async function ProductAdminPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("owner");
  const id = Number((await params).id);
  const product = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getProductForAdmin(id) : null;
  if (!product) notFound();
  const [stores, setup, all, history] = await Promise.all([
    getStores(),
    getProductSetup(id, product.categoryId),
    listProductsForAdmin(),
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

      <section className="panel stack">
        <h2>Rang va razmerlar</h2>
        <ul className="history">
          {product.variants.map((v) => (
            <li key={v.id} className="sort-line">
              <span><b>{v.label}</b>{!v.isActive && <span className="status hidden">Yashirin</span>}</span>
              {(product.variants.length > 1 || !v.isActive) && <ActionForm action={showVariant.bind(null, id, v.id, !v.isActive)}><button className="link" aria-label={`${v.label}: ${v.isActive ? "yashirish" : "saytga qaytarish"}`}>{v.isActive ? "Yashirish" : "Saytga qaytarish"}</button></ActionForm>}
            </li>
          ))}
        </ul>
        {setup.axes.length > 0 && (
          <details>
            <summary className="link">Yangi rang yoki razmer qo'shish</summary>
            <ActionForm action={addProductVariants.bind(null, id)} resetOnOk>
              {setup.axes.map((axis) => (
                <div key={axis.attributeId} role="group" aria-label={axis.name}>
                  <p className="options-title">{axis.name}</p>
                  <div className="options">{axis.values.map((v) => <label key={v.id}><input type="checkbox" name="valueId" value={v.id} />{axis.isVisual && <i style={swatchStyle(v.swatch)} />}{v.value}</label>)}</div>
                </div>
              ))}
              <div className="inline"><label className="field"><span>Sotuv narxi, so'm</span><input name="price" inputMode="numeric" required defaultValue={formatNumber(product.variants[0]?.price ?? 0)} /></label><button className="button">Qo'shish</button></div>
              <p className="muted">Belgilangan har rang va razmer juftligi ochiladi. Bor juftliklar takrorlanmaydi. <Link className="link" href="/boshqaruv/kategoriyalar/xususiyatlar">Ro'yxatda yo'q rangni qo'shish</Link></p>
            </ActionForm>
          </details>
        )}
        <p className="muted">Yashirilgan variant saytda chiqmaydi, eski buyurtmalarda qoladi.</p>
      </section>

      <section className="panel">
        <h2>Turi va xususiyatlari</h2>
        <ActionForm action={editDetails.bind(null, id)}>
          <div className="two">
            <label className="field"><span>Turi</span><select name="categoryId" defaultValue={product.categoryId}>{setup.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="field"><span>Brendi</span><select name="brandId" defaultValue={product.brandId ?? ""}><option value="">Brendsiz</option>{setup.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          </div>
          {setup.facts.map((f) => (
            <div key={f.id} role="group" aria-label={f.name}>
              <input type="hidden" name="factId" value={f.id} />
              {f.isChoice ? (
                <>
                  <p className="options-title">{f.name}{f.isRequired && <span className="muted">, majburiy</span>}</p>
                  <div className="options">{f.values.map((v) => <label key={v.id}><input type="checkbox" name={`fact-${f.id}`} value={v.id} defaultChecked={f.picked.includes(v.id)} />{v.value}</label>)}</div>
                </>
              ) : <label className="field"><span>{f.name}{f.unit && `, ${f.unit}`}{f.isRequired && ", majburiy"}</span><input name={`text-${f.id}`} maxLength={200} defaultValue={f.text} /></label>}
            </div>
          ))}
          <button className="button">Saqlash</button>
          <p className="muted">Qaysi xususiyat so'ralishini <Link className="link" href={`/boshqaruv/kategoriyalar/${product.categoryId}`}>tur sozlamasida</Link> belgilaysiz.</p>
        </ActionForm>
      </section>

      <section className="panel stack">
        <h2>Birga olsangiz</h2>
        <p>Tovar sahifasida va savatda shu tovarlar taklif qilinadi.</p>
        {setup.companions.map((c) => (
          <div key={c.id} className="sort-line">
            <span><Link href={`/boshqaruv/tovarlar/${c.id}`}><b>{c.name}</b></Link>{c.status !== "active" && <span className="status hidden">Saytda yo'q</span>}</span>
            <ActionForm action={editCompanion.bind(null, id)}><input type="hidden" name="companionId" value={c.id} /><button className="link" name="action" value="remove" aria-label={`${c.name}: olib tashlash`}>Olib tashlash</button></ActionForm>
          </div>
        ))}
        <ActionForm action={editCompanion.bind(null, id)} resetOnOk>
          <div className="inline">
            <label className="field"><span>Tovar qo'shish</span><select name="companionId" required defaultValue=""><option value="" disabled>Tanlang</option>{all.filter((p) => p.id !== id && !setup.companions.some((c) => c.id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <button className="button soft" name="action" value="add">Qo'shish</button>
          </div>
        </ActionForm>
      </section>

      <section className="panel">
        <div className="page-head"><h2>Qoldiq</h2><Link className="link" href="/boshqaruv/kirim/yangi">Kirim qilish</Link></div>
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
