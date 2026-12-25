import { desc, eq } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileInput } from "@/components/admin/file-input";
import { ActionForm } from "@/components/admin/form";
import { VideoForm } from "@/components/admin/video-form";
import { AutoSelect } from "@/components/admin/auto-select";
import { Completeness, CopyForm, MeasureTable, ModelForm } from "@/components/admin/product-info";
import { PhotoForm } from "@/components/admin/photo-form";
import { swatchStyle } from "@/components/shop/card";
import { db } from "@/db";
import { priceHistory, productVariants, staff } from "@/db/schema";
import { formatNumber } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { getProductForAdmin, listProductsForAdmin } from "@/server/products";
import { getProductInfo, productChecks } from "@/server/product-info";
import { getProductSetup } from "@/server/product-setup";
import { VIEWS } from "@/lib/product-details";
import { can } from "@/server/actor";
import { requireRight } from "@/server/session";
import { correctStock, publishProduct, removePhoto, saveProduct, uploadPhotos } from "../../../actions";
import { addProductVariants, editCompanion, editDetails, editPhotoView, showVariant } from "../../../setup-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Tovar") });

export default async function ProductAdminPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const actor = await requireRight("tovar_korish"), edits = can(actor, "tovar_ozgartirish");
  const id = Number((await params).id);
  const product = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await getProductForAdmin(id) : null;
  if (!product) notFound();
  const [stores, setup, info, checks, all, history] = await Promise.all([
    getStores(),
    getProductSetup(id, product.categoryId),
    getProductInfo(id, product.categoryId),
    productChecks([id]),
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
  const shownPrice = (price: number, sale: number | null) => (sale ? t("{som} (chegirmasiz {som2})", { som: t.som(sale), som2: t.som(price) }) : t.som(price));
  const prices = can(actor, "narx");
  const live = product.status === "active";

  return (
    <>
      <div className="page-head">
        <h1>{product.name}</h1>
        <div className="buttons">
          <Link className="button soft" href={`/boshqaruv/tovarlar/yorliq?tovar=${id}`}>{t("Yorliq")}</Link>
          {live && <Link className="button soft" href={`/tovar/${product.slug}`} target="_blank">{t("Saytda ko'rish")}</Link>}
          {edits && <ActionForm action={publishProduct.bind(null, id, live ? "hidden" : "active")}><button className={`button ${live ? "danger" : ""}`}>{live ? t("Yashirish") : t("Saytga chiqarish")}</button></ActionForm>}
        </div>
      </div>

      <Completeness {...checks.get(id)!} />

      {/* Faqat ko'rish huquqi borda hamma maydon va tugma o'chiq turadi */}
      <fieldset className="plain stack" disabled={!edits}>
      <CopyForm product={product} info={info} />
      <section className="panel stack" id="suratlar">
        <h2>{t("Suratlar")}</h2>
        <p className="muted">{t("Tartibi: oldi, orqasi, kiygan holati, mato yaqindan, muhim joyi. Saytda ham shu tartibda chiqadi.")}</p>
        {product.media.length > 0 && (
          <div className="photo-list">
            {product.media.map((m) => (
              <figure key={m.id}>
                {m.kind === "video" ? <video src={m.path} controls playsInline preload="metadata" /> : <Image src={m.path} alt="" width={220} height={280} />}
                <figcaption>{product.colors.find((c) => c.id === m.valueId)?.name}</figcaption>
                {m.kind === "photo" && <ActionForm action={editPhotoView.bind(null, id, m.id)}><AutoSelect name="view" defaultValue={m.view ?? ""} aria-label={t("Suratda nima")}><option value="">{t("Belgilanmagan")}</option>{Object.entries(VIEWS).map(([key, name]) => <option key={key} value={key}>{t.say(name)}</option>)}</AutoSelect></ActionForm>}
                <ActionForm action={removePhoto.bind(null, id, m.id)}><button>{t("Olib tashlash")}</button></ActionForm>
              </figure>
            ))}
          </div>
        )}
        <PhotoForm action={uploadPhotos.bind(null, id)}>
          <div className="inline">
            {product.colors.length > 0 && <label className="field"><span>{t("Rangi")}</span><select name="colorId">{product.colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
            <label className="field"><span>{t("Suratlar (JPG, PNG, WebP)")}</span><FileInput name="photos" accept="image/jpeg,image/png,image/webp" multiple required /></label>
            <label className="field"><span>{t("Suratda nima")}</span><select name="view" defaultValue=""><option value="">{t("Keyin belgilayman")}</option>{Object.entries(VIEWS).map(([key, name]) => <option key={key} value={key}>{t.say(name)}</option>)}</select></label>
            <button className="button soft">{t("Yuklash")}</button>
          </div>
        </PhotoForm>
        <VideoForm productId={id} colors={product.colors} />
      </section>

      <section className="panel" id="nomi">
        <h2>{t("Nomi va narxlari")}</h2>
        <ActionForm action={saveProduct.bind(null, id)}>
          <label className="field"><span>{t("Nomi")}</span><input name="name" defaultValue={product.name} required maxLength={120} /></label>
          <label className="field"><span>{t("Tavsifi")}</span><textarea name="description" defaultValue={product.description} rows={4} maxLength={3000} placeholder={t("Birinchi gapda: bu nima va qachon kiyiladi. Keyin bichimi, qulay joylari va nima bilan kiyish.")} /></label>
          <p className="muted note">{t("Mato, o'lcham va yuvishni bu yerga yozmang: ular pastdagi maydonlardan hamma tovarda bir xil tartibda chiqadi.")}</p>
          <div className="scroll-x">
            <table className="table compact">
              <thead><tr><th>{t("Variant")}</th><th>{t("Narxi, so'm")}</th><th>{t("Chegirma narxi")}</th><th>{t("Shtrix-kod")}</th></tr></thead>
              <tbody>
                {product.variants.map((v) => (
                  <tr key={v.id}>
                    <td>{v.label}<input type="hidden" name="variantId" value={v.id} /></td>
                    <td><input name={`price-${v.id}`} defaultValue={formatNumber(v.price)} inputMode="numeric" required readOnly={!prices} aria-label={t("{label}, narxi", { label: v.label })} /></td>
                    <td><input name={`sale-${v.id}`} defaultValue={v.salePrice ? formatNumber(v.salePrice) : ""} inputMode="numeric" placeholder={t("Yo'q")} readOnly={!prices} aria-label={t("{label}, chegirma narxi", { label: v.label })} /></td>
                    <td><input name={`barcode-${v.id}`} defaultValue={v.barcode ?? ""} aria-label={t("{label}, shtrix-kod", { label: v.label })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="button">{t("Saqlash")}</button>
        </ActionForm>
      </section>

      <section className="panel stack">
        <h2>{t("Rang va razmerlar")}</h2>
        <ul className="history">
          {product.variants.map((v) => (
            <li key={v.id} className="sort-line">
              <span><b>{v.label}</b>{!v.isActive && <span className="status hidden">{t("Yashirin")}</span>}</span>
              {(product.variants.length > 1 || !v.isActive) && <ActionForm action={showVariant.bind(null, id, v.id, !v.isActive)}><button className="link" aria-label={`${v.label}: ${v.isActive ? t("yashirish") : t("saytga qaytarish")}`}>{v.isActive ? t("Yashirish") : t("Saytga qaytarish")}</button></ActionForm>}
            </li>
          ))}
        </ul>
        {setup.axes.length > 0 && (
          <details>
            <summary className="link">{t("Yangi rang yoki razmer qo'shish")}</summary>
            <ActionForm action={addProductVariants.bind(null, id)} resetOnOk>
              {setup.axes.map((axis) => (
                <div key={axis.attributeId} role="group" aria-label={axis.name}>
                  <p className="options-title">{axis.name}</p>
                  <div className="options">{axis.values.map((v) => <label key={v.id}><input type="checkbox" name="valueId" value={v.id} />{axis.isVisual && <i style={swatchStyle(v.swatch)} />}{v.value}</label>)}</div>
                </div>
              ))}
              <div className="inline"><label className="field"><span>{t("Sotuv narxi, so'm")}</span><input name="price" inputMode="numeric" required defaultValue={formatNumber(product.variants[0]?.price ?? 0)} /></label><button className="button">{t("Qo'shish")}</button></div>
              <p className="muted">{t("Belgilangan har rang va razmer juftligi ochiladi. Bor juftliklar takrorlanmaydi.")} <Link className="link" href="/boshqaruv/kategoriyalar/xususiyatlar">{t("Ro'yxatda yo'q rangni qo'shish")}</Link></p>
            </ActionForm>
          </details>
        )}
        <p className="muted">{t("Yashirilgan variant saytda chiqmaydi, eski buyurtmalarda qoladi.")}</p>
      </section>

      <MeasureTable product={product} info={info} />
      <ModelForm product={product} info={info} />

      <section className="panel" id="xususiyat">
        <h2>{t("Turi va xususiyatlari")}</h2>
        <ActionForm action={editDetails.bind(null, id)}>
          <div className="two">
            <label className="field"><span>{t("Turi")}</span><select name="categoryId" defaultValue={product.categoryId}>{setup.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label className="field"><span>{t("Brendi")}</span><select name="brandId" defaultValue={product.brandId ?? ""}><option value="">{t("Brendsiz")}</option>{setup.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          </div>
          {setup.facts.map((f) => (
            <div key={f.id} role="group" aria-label={f.name}>
              <input type="hidden" name="factId" value={f.id} />
              {f.isChoice ? (
                <>
                  <p className="options-title">{f.name}{f.isRequired && <span className="muted">{`, ${t("majburiy")}`}</span>}</p>
                  <div className="options">{f.values.map((v) => <label key={v.id}><input type="checkbox" name={`fact-${f.id}`} value={v.id} defaultChecked={f.picked.includes(v.id)} />{v.value}</label>)}</div>
                </>
              ) : <label className="field"><span>{f.name}{f.unit && `, ${f.unit}`}{f.isRequired && `, ${t("majburiy")}`}</span><input name={`text-${f.id}`} maxLength={200} defaultValue={f.text} /></label>}
            </div>
          ))}
          <button className="button">{t("Saqlash")}</button>
          <p className="muted">{t.rich("Qaysi xususiyat so'ralishini {link} belgilaysiz.", { link: <Link key="link" className="link" href={`/boshqaruv/kategoriyalar/${product.categoryId}`}>{t("tur sozlamasida")}</Link> })}</p>
        </ActionForm>
      </section>

      <section className="panel stack">
        <h2>{t("Birga olsangiz")}</h2>
        <p>{t("Tovar sahifasida va savatda shu tovarlar taklif qilinadi.")}</p>
        {setup.companions.map((c) => (
          <div key={c.id} className="sort-line">
            <span><Link href={`/boshqaruv/tovarlar/${c.id}`}><b>{c.name}</b></Link>{c.status !== "active" && <span className="status hidden">{t("Saytda yo'q")}</span>}</span>
            <ActionForm action={editCompanion.bind(null, id)}><input type="hidden" name="companionId" value={c.id} /><button className="link" name="action" value="remove" aria-label={t("{name}: olib tashlash", { name: c.name })}>{t("Olib tashlash")}</button></ActionForm>
          </div>
        ))}
        <ActionForm action={editCompanion.bind(null, id)} resetOnOk>
          <div className="inline">
            <label className="field"><span>{t("Tovar qo'shish")}</span><select name="companionId" required defaultValue=""><option value="" disabled>{t("Tanlang")}</option>{all.filter((p) => p.id !== id && !setup.companions.some((c) => c.id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <button className="button soft" name="action" value="add">{t("Qo'shish")}</button>
          </div>
        </ActionForm>
      </section>

      </fieldset>

      <section className="panel">
        <div className="page-head"><h2>{t("Qoldiq")}</h2>{can(actor, "kirim") && <Link className="link" href="/boshqaruv/kirim/yangi">{t("Kirim qilish")}</Link>}</div>
        <div className="scroll-x">
          <table className="table">
            <thead><tr><th>{t("Variant")}</th>{stores.map((s) => <th key={s.id} className="number">{s.name}</th>)}</tr></thead>
            <tbody>
              {product.variants.map((v) => (
                <tr key={v.id}>
                  <td>{v.label}</td>
                  {stores.map((s) => {
                    const row = v.stock.find((x) => x.storeId === s.id);
                    return <td key={s.id} className="number">{row?.onHand ?? 0}{row?.reserved ? <span className="muted">{`, ${t("{reserved} band", { reserved: row.reserved })}`}</span> : null}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {can(actor, "sanoq_tasdiq") && <details>
          <summary className="link">{t("Sonini qo'lda tuzatish")}</summary>
          <div className="stack">
            {product.variants.map((v) => stores.map((s) => (
              <ActionForm key={`${v.id}-${s.id}`} action={correctStock.bind(null, v.id, s.id)}>
                <div className="inline">
                  <label className="field"><span>{t("{label}, {name}: haqiqiy soni", { label: v.label, name: s.name })}</span><input name="onHand" inputMode="numeric" required defaultValue={v.stock.find((x) => x.storeId === s.id)?.onHand ?? 0} /></label>
                  <label className="field"><span>{t("Sababi")}</span><input name="note" required maxLength={200} placeholder={t("Masalan: do'konda sotilgan")} /></label>
                  <button className="button soft">{t("Tuzatish")}</button>
                </div>
              </ActionForm>
            )))}
          </div>
        </details>}
      </section>

      <section className="panel">
        <h2>{t("Narxlar tarixi")}</h2>
        <ul className="history">
          {history.map(({ h, staff }) => (
            <li key={h.id}>
              {label(h.variantId)}: {h.oldPrice !== null && `${shownPrice(h.oldPrice, h.oldSalePrice)} → `}<b>{shownPrice(h.newPrice, h.newSalePrice)}</b>
              <span>{t.dateTime(h.createdAt)}{staff && `, ${staff}`}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
