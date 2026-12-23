"use client";

import Image from "next/image";
import Link from "next/link";
import { formatSom } from "@/lib/format";
import { Icon } from "../icon";
import { changeVariant, MAX_QTY, removeFromCart, restoreCart, setQty } from "./store";
import { toast } from "./toast";
import { sumLines, useQuote } from "./use-quote";

export const EmptyCart = () => (
  <div className="empty">
    <Icon name="bag" /><b>Savat bo'sh</b>
    <p>Yoqqan tovarni qo'shing, shu yerda kutib turadi.</p>
    <Link className="button" href="/katalog">Katalogga o'tish</Link>
  </div>
);
export const LoadFailed = () => <p className="notice bad" role="alert">Savat yuklanmadi. Internetni tekshirib, sahifani yangilang.</p>;

export function CartView() {
  const { items, lines, failed } = useQuote();
  if (failed) return <LoadFailed />;
  if (!lines) return <p className="muted" role="status">Yuklanmoqda</p>;
  if (!items.length) return <EmptyCart />;

  const gone = items.filter((i) => !lines.some((l) => l.variantId === i.variantId));
  const short = lines.some((l) => l.qty > l.available);
  const regular = lines.reduce((sum, l) => sum + Math.round((l.lineTotal * l.regularPrice) / l.price), 0);
  const total = sumLines(lines);
  return (
    <>
      {gone.length > 0 && (
        <p className="notice bad">
          {gone.length} ta tovar sotuvdan olingan.{" "}
          <button type="button" className="link" onClick={() => gone.forEach((g) => removeFromCart(g.variantId))}>Savatdan olib tashlash</button>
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
                {l.qty > l.available && <p className="error">{l.available > 0 ? `Faqat ${l.available} ta qoldi` : "Tugab qoldi"}</p>}
                <div className="cart-tools">
                  {l.sizes.length > 1 && (
                    <label>
                      Razmer{" "}
                      <select value={l.variantId} onChange={(e) => changeVariant(l.variantId, Number(e.target.value))}>
                        {l.sizes.map((s) => <option key={s.id} value={s.id} disabled={s.available <= 0 && s.id !== l.variantId}>{s.label}</option>)}
                      </select>
                    </label>
                  )}
                  <button
                    type="button" className="link muted"
                    onClick={() => { removeFromCart(l.variantId); toast({ text: `${l.productName} o'chirildi`, undo: () => restoreCart(items) }); }}
                  >
                    <Icon name="trash" /> O'chirish
                  </button>
                </div>
              </div>
              <div className="quantity">
                <button type="button" aria-label="Kamaytirish" disabled={l.qty <= 1} onClick={() => setQty(l.variantId, l.qty - 1)}>−</button>
                <b>{l.qty}</b>
                <button type="button" aria-label="Ko'paytirish" disabled={l.qty >= Math.min(MAX_QTY, l.available)} onClick={() => setQty(l.variantId, l.qty + 1)}>+</button>
              </div>
              <div className="cart-price">
                <b className={l.price < l.regularPrice ? "sale" : undefined}>{formatSom(l.lineTotal)}</b>
                {l.price < l.regularPrice && <s>{formatSom(l.regularPrice * l.qty)}</s>}
              </div>
            </div>
          ))}
        </div>
        <aside className="summary">
          <dl>
            <div><dt>Tovarlar, {lines.reduce((sum, l) => sum + l.qty, 0)} ta</dt><dd>{formatSom(regular)}</dd></div>
            {regular > total && <div className="sale"><dt>Chegirma</dt><dd>−{formatSom(regular - total)}</dd></div>}
            <div><dt>Yetkazish</dt><dd>Keyingi qadamda</dd></div>
            <div className="total"><dt>Jami</dt><dd>{formatSom(total)}</dd></div>
          </dl>
          {short || !lines.length
            ? <p className="error">Avval tugagan tovarni o'chiring yoki sonini kamaytiring</p>
            : <Link className="button wide" href="/buyurtma">Buyurtma berish</Link>}
          <p>Ro'yxatdan o'tish shart emas. Pulni tovarni olganda to'laysiz.</p>
        </aside>
      </div>
    </>
  );
}
