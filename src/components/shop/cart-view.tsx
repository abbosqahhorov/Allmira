"use client";

import Image from "next/image";
import { Icon } from "../icon";
import { changeVariant, MAX_QTY, removeFromCart, restoreCart, setQty } from "./store";
import { toast } from "./toast";
import { sumLines, useQuote } from "./use-quote";
import { Link, useT } from "./i18n";

export const EmptyCart = () => {
  const t = useT();
  return (
    <div className="empty">
      <Icon name="bag" /><b>{t("Savat bo'sh")}</b>
      <p>{t("Yoqqan tovarni qo'shing, shu yerda kutib turadi.")}</p>
      <Link className="button" href="/katalog">{t("Katalogga o'tish")}</Link>
    </div>
  );
};
export const LoadFailed = () => {
  const t = useT();
  return <p className="notice bad" role="alert">{t("Savat yuklanmadi. Internetni tekshirib, sahifani yangilang.")}</p>;
};

export function CartView() {
  const t = useT();
  const { items, lines, failed } = useQuote();
  if (failed) return <LoadFailed />;
  if (!lines) return <p className="muted" role="status">{t("Yuklanmoqda")}</p>;
  if (!items.length) return <EmptyCart />;

  const gone = items.filter((i) => !lines.some((l) => l.variantId === i.variantId));
  const short = lines.some((l) => l.qty > l.available);
  const regular = lines.reduce((sum, l) => sum + Math.round((l.lineTotal * l.regularPrice) / l.price), 0);
  const total = sumLines(lines);
  return (
    <>
      {gone.length > 0 && (
        <p className="notice bad">
          {t("{n} ta tovar sotuvdan olingan.", { n: gone.length })}{" "}
          <button type="button" className="link" onClick={() => gone.forEach((g) => removeFromCart(g.variantId))}>{t("Savatdan olib tashlash")}</button>
        </p>
      )}
      <div className="with-summary">
        <div className="cart-list">
          {lines.map((l) => (
            <div key={l.variantId} className="cart-row">
              <Link href={l.href}>{l.image && <Image src={l.image} alt="" width={208} height={256} />}</Link>
              <div className="cart-info">
                <Link href={l.href}>{l.productName}</Link>
                <span>{l.label}</span>
                {l.qty > l.available && <p className="error">{l.available > 0 ? t("Faqat {n} ta qoldi", { n: l.available }) : t("Tugab qoldi")}</p>}
                <div className="cart-tools">
                  {l.sizes.length > 1 && (
                    <label>
                      {t("Razmer")}{" "}
                      <select value={l.variantId} onChange={(e) => changeVariant(l.variantId, Number(e.target.value))}>
                        {l.sizes.map((s) => <option key={s.id} value={s.id} disabled={s.available <= 0 && s.id !== l.variantId}>{s.label}</option>)}
                      </select>
                    </label>
                  )}
                  <button
                    type="button" className="link muted"
                    onClick={() => { removeFromCart(l.variantId); toast({ text: t("{productName} o'chirildi", { productName: l.productName }), undo: () => restoreCart(items) }); }}
                  >
                    <Icon name="trash" /> {t("O'chirish")}
                  </button>
                </div>
              </div>
              <div className="quantity">
                <button type="button" aria-label={t("Kamaytirish")} disabled={l.qty <= 1} onClick={() => setQty(l.variantId, l.qty - 1)}>−</button>
                <b>{l.qty}</b>
                <button type="button" aria-label={t("Ko'paytirish")} disabled={l.qty >= Math.min(MAX_QTY, l.available)} onClick={() => setQty(l.variantId, l.qty + 1)}>+</button>
              </div>
              <div className="cart-price">
                <b className={l.price < l.regularPrice ? "sale" : undefined}>{t.som(l.lineTotal)}</b>
                {l.price < l.regularPrice && <s>{t.som(l.regularPrice * l.qty)}</s>}
              </div>
            </div>
          ))}
        </div>
        <aside className="side"><div className="summary">
          <dl>
            <div><dt>{t("Tovarlar, {n} ta", { n: lines.reduce((sum, l) => sum + l.qty, 0) })}</dt><dd>{t.som(regular)}</dd></div>
            {regular > total && <div className="sale"><dt>{t("Chegirma")}</dt><dd>−{t.som(regular - total)}</dd></div>}
            <div><dt>{t("Yetkazish")}</dt><dd>{t("Keyingi qadamda")}</dd></div>
            <div className="total"><dt>{t("Jami")}</dt><dd>{t.som(total)}</dd></div>
          </dl>
          <p>{t("Ro'yxatdan o'tish shart emas. Pulni tovarni olganda to'laysiz.")}</p>
        </div>
        <div className="pay-bar">
          {short || !lines.length
            ? <p className="error">{t("Avval tugagan tovarni o'chiring yoki sonini kamaytiring")}</p>
            : <><span>{t("Jami")}<b>{t.som(total)}</b></span><Link className="button wide" href="/buyurtma">{t("Buyurtma berish")}</Link></>}
        </div></aside>
      </div>
    </>
  );
}
