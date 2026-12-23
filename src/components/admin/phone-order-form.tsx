"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getCart, type PricedLine } from "@/app/(shop)/actions";
import { phoneOrder } from "@/app/boshqaruv/manage-actions";
import { addDays, formatDay, formatSom, normalizeSearch } from "@/lib/format";
import { Icon } from "../icon";

type Product = { key: string; name: string; image: string | null; variants: { id: number; label: string; stores: Record<number, number> }[] };
type Zone = { id: number; name: string; price: number; freeFrom: number | null; daysMin: number; daysMax: number };
type Props = { products: Product[]; zones: Zone[]; stores: { id: number; name: string }[]; today: string };

/** Operator mijoz bilan gaplashayotib to'ldiradi: avval tovar, keyin mijoz va manzil */
export function PhoneOrderForm({ products, zones, stores, today }: Props) {
  const [items, setItems] = useState<{ variantId: number; qty: number }[]>([]);
  const [lines, setLines] = useState<PricedLine[]>([]);
  const [find, setFind] = useState("");
  const [pickup, setPickup] = useState(!zones.length);
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? 0);
  const [storeId, setStoreId] = useState(0);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const key = useRef<string>(undefined);

  useEffect(() => {
    let current = true;
    getCart(items).then((next) => { if (current) setLines(next); }, () => { if (current) setError("Narx yuklanmadi. Internetni tekshiring"); });
    return () => { current = false; };
  }, [items]);

  const words = normalizeSearch(find);
  const found = words ? products.filter((p) => normalizeSearch(p.name).includes(words)).slice(0, 6) : [];
  const setQty = (variantId: number, qty: number) =>
    setItems(qty < 1 ? items.filter((i) => i.variantId !== variantId) : items.some((i) => i.variantId === variantId)
      ? items.map((i) => (i.variantId === variantId ? { ...i, qty } : i)) : [...items, { variantId, qty }]);
  const zone = zones.find((z) => z.id === zoneId);
  const ready = lines.length === items.length && lines.every((l) => items.some((i) => i.variantId === l.variantId && i.qty === l.qty));
  const itemsTotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  const delivery = pickup || !zone || (zone.freeFrom !== null && itemsTotal >= zone.freeFrom) ? 0 : zone.price;
  const hasAll = (id: number) => lines.every((l) => (l.availableByStore[id] ?? 0) >= l.qty);
  const days = zone ? Array.from({ length: zone.daysMax - zone.daysMin + 1 }, (_, i) => addDays(today, zone.daysMin + i)) : [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "");
    if (!items.length) return setError("Kamida bitta tovar qo'shing");
    key.current ??= crypto.randomUUID();
    setSending(true);
    setError("");
    const result = await phoneOrder({
      checkoutKey: key.current, items, name: text("name"), phone: text("phone"), deliveryType: pickup ? "pickup" : "delivery",
      zoneId: pickup ? null : zoneId, address: text("address"), landmark: text("landmark"), deliveryDate: pickup ? null : text("deliveryDate") || null,
      storeId: pickup ? storeId || null : null, paymentMethod: text("paymentMethod") === "card" ? "card" : "cash", comment: text("comment"),
      expectedTotal: itemsTotal + delivery,
    }).catch((e: unknown) => {
      // Muvaffaqiyatli bo'lsa, Next sahifani o'zi almashtiradi va shu yerga qaytmaydi
      if (e instanceof Error && e.message.startsWith("NEXT_")) throw e;
      return { error: "Internet uzildi. Qayta bosing, buyurtma ikki marta ochilmaydi" };
    });
    if (!result?.error) return;
    setError(result.error);
    setItems([...items]);
    setSending(false);
  }

  return (
    <form className="columns main-first" onSubmit={submit}>
      <div className="stack">
        <section className="panel stack">
          <h2>Tovarlar</h2>
          <label className="field"><span>Tovarni toping va razmerini bosing</span><input type="search" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder="Masalan: palto" /></label>
          {words && !found.length && <p className="muted">Bunday tovar yo'q yoki tugagan.</p>}
          {found.map((p) => (
            <div key={p.key} className="pick-product">
              {p.image ? <Image className="thumb" src={p.image} alt="" width={88} height={108} /> : <span className="thumb" />}
              <div>
                <b>{p.name}</b>
                <div className="options">
                  {p.variants.map((v) => {
                    const picked = items.some((i) => i.variantId === v.id);
                    return <button key={v.id} type="button" aria-pressed={picked} onClick={() => setQty(v.id, picked ? 0 : 1)}>{v.label || "Qo'shish"}</button>;
                  })}
                </div>
              </div>
            </div>
          ))}
          {lines.length > 0 && (
            <ul className="lines">
              {lines.map((l) => (
                <li key={l.variantId}>
                  {l.image ? <Image className="thumb" src={l.image} alt="" width={112} height={136} /> : <span className="thumb" />}
                  <div>
                    <b>{l.productName}</b><div>{l.label}</div>
                    <span className="stepper inline-stepper">
                      <button type="button" aria-label="Kamaytirish" onClick={() => setQty(l.variantId, l.qty - 1)}>−</button><output>{l.qty}</output>
                      <button type="button" aria-label="Ko'paytirish" disabled={l.qty >= l.available} onClick={() => setQty(l.variantId, l.qty + 1)}>+</button>
                    </span>
                    {l.qty > l.available && <p className="error">Faqat {l.available} ta bor</p>}
                  </div>
                  <b className="nowrap">{formatSom(l.lineTotal)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel stack">
          <h2>Mijoz</h2>
          <div className="two">
            <label className="field"><span>Telefon</span><input name="phone" type="tel" required placeholder="+998 90 123 45 67" /></label>
            <label className="field"><span>Ismi</span><input name="name" required maxLength={80} /></label>
          </div>
        </section>
        <section className="panel stack">
          <h2>Qanday oladi</h2>
          <div className="segments" role="group" aria-label="Qanday oladi">
            <button type="button" aria-pressed={!pickup} disabled={!zones.length} onClick={() => setPickup(false)}>Uyga yetkazish</button>
            <button type="button" aria-pressed={pickup} onClick={() => setPickup(true)}>Do'kondan oladi</button>
          </div>
          {pickup ? (
            <label className="field"><span>Do'kon</span><select required value={storeId || ""} onChange={(e) => setStoreId(Number(e.target.value))}><option value="" disabled>Tanlang</option>{stores.map((s) => <option key={s.id} value={s.id} disabled={!hasAll(s.id)}>{s.name}{!hasAll(s.id) && ", hammasi yo'q"}</option>)}</select></label>
          ) : (
            <>
              <div className="two">
                <label className="field"><span>Hudud</span><select value={zoneId} onChange={(e) => setZoneId(Number(e.target.value))}>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}, {formatSom(z.price)}</option>)}</select></label>
                <label className="field"><span>Kuni</span><select key={zoneId} name="deliveryDate">{days.map((d) => <option key={d} value={d}>{formatDay(d)}</option>)}</select></label>
              </div>
              <label className="field"><span>Ko'cha, uy, xonadon</span><input name="address" required maxLength={300} /></label>
              <label className="field"><span>Mo'ljal (ixtiyoriy)</span><input name="landmark" maxLength={200} /></label>
            </>
          )}
          <label className="field"><span>To'lov</span><select name="paymentMethod"><option value="cash">Naqd, olganda</option><option value="card">Karta, olganda</option></select></label>
          <label className="field"><span>Izoh (ixtiyoriy)</span><textarea name="comment" rows={2} maxLength={1000} /></label>
        </section>
      </div>
      <aside className="panel stack sticky">
        <h2>Hisob</h2>
        <dl className="pairs">
          <div><dt>Tovarlar, {items.reduce((n, i) => n + i.qty, 0)} ta</dt><dd>{formatSom(itemsTotal)}</dd></div>
          <div><dt>Yetkazish</dt><dd>{delivery ? formatSom(delivery) : "Bepul"}</dd></div>
          <div><dt>Jami</dt><dd><b>{formatSom(itemsTotal + delivery)}</b></dd></div>
        </dl>
        {error && <p className="notice bad" role="alert">{error}</p>}
        <button className="button wide" disabled={sending || !ready}>{sending ? "Ochilmoqda" : "Buyurtmani ochish"}</button>
      </aside>
    </form>
  );
}
