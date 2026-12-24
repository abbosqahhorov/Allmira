"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getCart, type PricedLine } from "@/app/(shop)/actions";
import { phoneOffers, phoneOrder } from "@/app/boshqaruv/manage-actions";
import type { Place } from "@/lib/regions";
import { addDays, normalizePhone, normalizeSearch } from "@/lib/format";
import { Icon } from "../icon";
import { OfferFields, OfferRows, PlaceFields, useOffers } from "../offers";
import { useT } from "./i18n";

type Product = { key: string; name: string; image: string | null; variants: { id: number; label: string; stores: Record<number, number> }[] };
type Zone = { id: number; name: string; region: string; district: string; price: number; freeFrom: number | null; daysMin: number; daysMax: number };
type Props = { products: Product[]; zones: Zone[]; stores: { id: number; name: string }[]; today: string };

/** Operator mijoz bilan gaplashayotib to'ldiradi: avval tovar, keyin mijoz va manzil */
export function PhoneOrderForm({ products, zones, stores, today }: Props) {
  const t = useT();
  const [items, setItems] = useState<{ variantId: number; qty: number }[]>([]);
  const [lines, setLines] = useState<PricedLine[]>([]);
  const [find, setFind] = useState("");
  const [pickup, setPickup] = useState(!zones.length);
  const [zoneId, setZoneId] = useState(zones[0]?.id ?? 0);
  const [storeId, setStoreId] = useState(0);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const key = useRef<string>(undefined);
  const [place, setPlace] = useState<Place>({ region: "", district: "" });
  const [phone, setPhone] = useState("");
  const offers = useOffers(`${JSON.stringify(items)}|${phone}`, (code) => phoneOffers(items, code, phone));

  useEffect(() => {
    let current = true;
    getCart(items).then((next) => { if (current) setLines(next); }, () => { if (current) setError(t("Narx yuklanmadi. Internetni tekshiring")); });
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
  const total = itemsTotal - offers.off + delivery;
  const hasAll = (id: number) => lines.every((l) => (l.availableByStore[id] ?? 0) >= l.qty);
  const days = zone ? Array.from({ length: zone.daysMax - zone.daysMin + 1 }, (_, i) => addDays(today, zone.daysMin + i)) : [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "");
    if (!items.length) return setError(t("Kamida bitta tovar qo'shing"));
    key.current ??= crypto.randomUUID();
    setSending(true);
    setError("");
    const result = await phoneOrder({
      checkoutKey: key.current, items, name: text("name"), phone: text("phone"), deliveryType: pickup ? "pickup" : "delivery",
      zoneId: pickup ? null : zoneId, ...(pickup ? {} : place), ...offers.input, address: text("address"), landmark: text("landmark"), deliveryDate: pickup ? null : text("deliveryDate") || null,
      storeId: pickup ? storeId || null : null, paymentMethod: text("paymentMethod") === "card" ? "card" : "cash", comment: text("comment"),
      expectedTotal: total,
    }).catch((e: unknown) => {
      // Muvaffaqiyatli bo'lsa, Next sahifani o'zi almashtiradi va shu yerga qaytmaydi
      if (e instanceof Error && e.message.startsWith("NEXT_")) throw e;
      return { error: t("Internet uzildi. Qayta bosing, buyurtma ikki marta ochilmaydi") };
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
          <h2>{t("Tovarlar")}</h2>
          <label className="field"><span>{t("Tovarni toping va razmerini bosing")}</span><input type="search" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder={t("Masalan: palto")} /></label>
          {words && !found.length && <p className="muted">{t("Bunday tovar yo'q yoki tugagan.")}</p>}
          {found.map((p) => (
            <div key={p.key} className="pick-product">
              {p.image ? <Image className="thumb" src={p.image} alt="" width={88} height={108} /> : <span className="thumb" />}
              <div>
                <b>{p.name}</b>
                <div className="options">
                  {p.variants.map((v) => {
                    const picked = items.some((i) => i.variantId === v.id);
                    return <button key={v.id} type="button" aria-pressed={picked} onClick={() => setQty(v.id, picked ? 0 : 1)}>{v.label || t("Qo'shish")}</button>;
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
                      <button type="button" aria-label={t("Kamaytirish")} onClick={() => setQty(l.variantId, l.qty - 1)}>−</button><output>{l.qty}</output>
                      <button type="button" aria-label={t("Ko'paytirish")} disabled={l.qty >= l.available} onClick={() => setQty(l.variantId, l.qty + 1)}>+</button>
                    </span>
                    {l.qty > l.available && <p className="error">{t("Faqat {n} ta bor", { n: l.available })}</p>}
                  </div>
                  <b className="nowrap">{t.som(l.lineTotal)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel stack">
          <h2>{t("Mijoz")}</h2>
          <div className="two">
            <label className="field"><span>{t("Telefon")}</span><input name="phone" type="tel" required placeholder="+998 90 123 45 67" onChange={(e) => setPhone(normalizePhone(e.target.value) ?? "")} /></label>
            <label className="field"><span>{t("Ismi")}</span><input name="name" required maxLength={80} /></label>
          </div>
        </section>
        <section className="panel stack">
          <h2>{t("Qanday oladi")}</h2>
          <div className="segments" role="group" aria-label={t("Qanday oladi")}>
            <button type="button" aria-pressed={!pickup} disabled={!zones.length} onClick={() => setPickup(false)}>{t("Uyga yetkazish")}</button>
            <button type="button" aria-pressed={pickup} onClick={() => setPickup(true)}>{t("Do'kondan oladi")}</button>
          </div>
          {pickup ? (
            <label className="field"><span>{t("Do'kon")}</span><select required value={storeId || ""} onChange={(e) => setStoreId(Number(e.target.value))}><option value="" disabled>{t("Tanlang")}</option>{stores.map((s) => <option key={s.id} value={s.id} disabled={!hasAll(s.id)}>{s.name}{!hasAll(s.id) && `, ${t("hammasi yo'q")}`}</option>)}</select></label>
          ) : (
            <>
              <div className="two">
                <label className="field"><span>{t("Hudud")}</span><select value={zoneId} onChange={(e) => setZoneId(Number(e.target.value))}>{zones.map((z) => <option key={z.id} value={z.id}>{z.name}, {t.som(z.price)}</option>)}</select></label>
                <label className="field"><span>{t("Kuni")}</span><select key={zoneId} name="deliveryDate">{days.map((d) => <option key={d} value={d}>{t.day(d)}</option>)}</select></label>
              </div>
              <PlaceFields zone={zone} value={place} onChange={setPlace} />
              <label className="field"><span>{t("Ko'cha, uy, xonadon")}</span><input name="address" required maxLength={300} /></label>
              <label className="field"><span>{t("Mo'ljal (ixtiyoriy)")}</span><input name="landmark" maxLength={200} /></label>
            </>
          )}
          <label className="field"><span>{t("To'lov")}</span><select name="paymentMethod"><option value="cash">{t("Naqd, olganda")}</option><option value="card">{t("Karta, olganda")}</option></select></label>
          <label className="field"><span>{t("Izoh (ixtiyoriy)")}</span><textarea name="comment" rows={2} maxLength={1000} /></label>
        </section>
      </div>
      <aside className="panel stack sticky">
        <h2>{t("Hisob")}</h2>
        <dl className="pairs">
          <div><dt>{t("Tovarlar, {n} ta", { n: items.reduce((n, i) => n + i.qty, 0) })}</dt><dd>{t.som(itemsTotal)}</dd></div>
          <div><dt>{t("Yetkazish")}</dt><dd>{delivery ? t.som(delivery) : t("Bepul")}</dd></div>
          <OfferRows promo={offers.promo} bonus={offers.bonus} code={offers.offers?.code} />
          <div><dt>{t("Jami")}</dt><dd><b>{t.som(total)}</b></dd></div>
        </dl>
        <OfferFields state={offers} bonusNote={phone ? undefined : t("Telefon yozilsa, mijozning bonusi chiqadi.")} />
        {error && <p className="notice bad" role="alert">{error}</p>}
        <button className="button wide" disabled={sending || !ready || !offers.ready}>{sending ? t("Ochilmoqda") : t("Buyurtmani ochish")}</button>
      </aside>
    </form>
  );
}
