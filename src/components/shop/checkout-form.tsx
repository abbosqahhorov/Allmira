"use client";

import Image from "next/image";
import { Fragment, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import { getOffers, submitOrder } from "@/app/(shop)/actions";
import { OfferFields, OfferRows, PlaceFields, useOffers } from "../offers";
import type { Place } from "@/lib/regions";
import { addDays, formatPhone, normalizePhone } from "@/lib/format";
import { Icon } from "../icon";
import { EmptyCart, LoadFailed } from "./cart-view";
import { clearCart, rememberOrder, savePlace, saveProfile, useAddresses, usePlace, useProfile } from "./store";
import { inTelegram } from "./telegram";
import { sumLines, useQuote } from "./use-quote";
import { Link, useRouter, useT } from "./i18n";

type Zone = { id: number; name: string; region: string; district: string; price: number; freeFrom: number | null; daysMin: number; daysMax: number };
type Store = { id: number; name: string; hours: string };

export function CheckoutForm({ zones, stores, today, myZoneId, signedIn }: { zones: Zone[]; stores: Store[]; today: string; myZoneId: number | null; signedIn: boolean }) {
  const t = useT();
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const { items, lines, failed } = useQuote(attempt);
  const checkoutKey = useRef<string>(undefined);
  const form = useRef<HTMLFormElement>(null);
  const [pickup, setPickup] = useState(!zones.length);
  const profile = useProfile();
  const saved = useAddresses().filter((a) => zones.some((z) => z.id === a.zoneId));
  const [pickedZone, setZoneId] = useState<number | null>(null);
  const [address, setAddress] = useState(0);
  const home = saved[address];
  const zoneId = pickedZone ?? home?.zoneId ?? myZoneId;
  const [storeId, setStoreId] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const lastPlace = usePlace();
  const [pickedPlace, setPlace] = useState<Place | null>(null);
  const place = pickedPlace ?? lastPlace;
  const offers = useOffers(`${JSON.stringify(items)}|${attempt}`, (code) => getOffers(items, code));

  if (done) return <p role="status">{t("Buyurtma ochilmoqda")}</p>;
  if (failed) return <LoadFailed />;
  if (!lines) return <p className="muted" role="status">{t("Yuklanmoqda")}</p>;
  if (!items.length) return <EmptyCart />;

  const zone = zones.find((z) => z.id === zoneId);
  const itemsTotal = sumLines(lines);
  const delivery = pickup || !zone || (zone.freeFrom !== null && itemsTotal >= zone.freeFrom) ? 0 : zone.price;
  const total = itemsTotal - offers.off + delivery;
  const hasAll = (id: number) => lines.every((l) => (l.availableByStore[id] ?? 0) >= l.qty);
  const days = zone ? Array.from({ length: zone.daysMax - zone.daysMin + 1 }, (_, i) => addDays(today, zone.daysMin + i)) : [];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "");
    checkoutKey.current ??= crypto.randomUUID();
    setSending(true);
    setMessage("");
    const result = await submitOrder({
      checkoutKey: checkoutKey.current,
      items,
      name: text("name"),
      phone: text("phone"),
      deliveryType: pickup ? "pickup" : "delivery",
      zoneId: pickup ? null : zoneId,
      ...(pickup ? {} : place),
      address: text("address"),
      landmark: text("landmark"),
      deliveryDate: pickup ? null : text("deliveryDate") || null,
      storeId: pickup ? storeId : null,
      paymentMethod: text("paymentMethod") === "card" ? "card" : "cash",
      giftWrap: data.has("giftWrap"),
      comment: text("comment"),
      ...offers.input,
      expectedTotal: total,
    }, inTelegram()).catch(() => ({ error: t("Internet uzildi. Qayta bosing, buyurtma ikki marta ochilmaydi"), fields: undefined }));
    if ("token" in result) {
      setDone(true);
      rememberOrder(result.token);
      if (!pickup) savePlace(place);
      saveProfile({ name: text("name").trim(), phone: text("phone").trim() });
      clearCart();
      router.replace(`/buyurtma/${result.token}?yangi=1`);
      return;
    }
    setSending(false);
    setErrors(result.fields ?? {});
    setMessage(result.error);
    setAttempt((n) => n + 1);
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  }

  /** Xaridor joyni to'g'rilashi bilan qizil yozuv ketadi */
  const clearError = (name: string) => {
    if (!(name in errors)) return;
    const { [name]: _, ...rest } = errors;
    setErrors(rest);
    if (!Object.keys(rest).length) setMessage("");
  };

  const field = (name: string, label: string, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="field">
      <span>{label}</span>
      <input name={name} aria-invalid={name in errors} aria-describedby={name in errors ? `${name}-error` : undefined} {...props} />
      {errors[name] && <em id={`${name}-error`} className="error" style={{ fontStyle: "normal" }}>{errors[name]}</em>}
    </label>
  );

  return (
    <form ref={form} className="with-summary" onSubmit={submit} onInput={(e) => clearError((e.target as HTMLInputElement).name)} noValidate>
      <div className="checkout">
        <fieldset>
          <legend>{t("Kimga")}</legend>
          <div className="two">
            {field("name", t("Ismingiz"), { autoComplete: "given-name", maxLength: 80, defaultValue: profile?.name })}
            {field("phone", t("Telefon raqamingiz"), {
              type: "tel", autoComplete: "tel", placeholder: "+998 90 123 45 67", defaultValue: profile?.phone,
              onBlur: (e) => { const phone = normalizePhone(e.target.value); if (phone) e.target.value = formatPhone(phone); },
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("Qanday olasiz")}</legend>
          <div className="two">
            {zones.length > 0 && (
              <label className="choice"><input type="radio" name="deliveryType" checked={!pickup} onChange={() => setPickup(false)} /><Icon name="truck" /><span><b>{t("Uyga yetkazish")}</b>{zone && t.som(zone.price)}</span></label>
            )}
            <label className="choice"><input type="radio" name="deliveryType" checked={pickup} onChange={() => setPickup(true)} /><Icon name="store" /><span><b>{t("Do'kondan olaman")}</b>{t("Bepul, kiyib ko'rasiz")}</span></label>
          </div>
          {pickup ? (
            <>
              <div className="three">
                {stores.map((s) => (
                  <label key={s.id} className="choice">
                    <input type="radio" name="storeId" checked={storeId === s.id} disabled={!hasAll(s.id)} onChange={() => setStoreId(s.id)} />
                    <span><b>{s.name}</b>{hasAll(s.id) ? s.hours : t("Hammasi yo'q")}</span>
                  </label>
                ))}
              </div>
              {errors.storeId && <p className="error">{errors.storeId}</p>}
            </>
          ) : (
            // key: saqlangan manzil almashsa, maydonlar yangidan to'ladi
            <Fragment key={address}>
              {saved.length > 1 && (
                <div className="pills" role="group" aria-label={t("Saqlangan manzillar")}>
                  {saved.map((a, i) => <button key={i} type="button" aria-pressed={i === address} onClick={() => { setAddress(i); setZoneId(null); }}>{a.title}</button>)}
                </div>
              )}
              <div className="two">
                <label className="field">
                  <span>{t("Hudud")}</span>
                  <select value={zoneId ?? ""} onChange={(e) => setZoneId(Number(e.target.value))}>
                    {zones.map((z) => <option key={z.id} value={z.id}>{z.name}, {t.som(z.price)}</option>)}
                  </select>
                </label>
                {field("address", t("Ko'cha, uy, xonadon"), { autoComplete: "street-address", maxLength: 300, defaultValue: home?.address })}
              </div>
              <PlaceFields zone={zone} value={place} onChange={setPlace} />
              {field("landmark", t("Mo'ljal (ixtiyoriy)"), { maxLength: 200, placeholder: t("Masalan: maktab ro'parasi"), defaultValue: home?.landmark })}
              <p><b>{t("Qaysi kuni kelsin?")}</b></p>
              <div className="three">
                {days.map((day, i) => (
                  <label key={`${zoneId}-${day}`} className="choice">
                    <input type="radio" name="deliveryDate" value={day} defaultChecked={i === 0} />
                    <span><b>{day === addDays(today, 1) ? t("Ertaga") : t.day(day)}</b>{day === addDays(today, 1) && t.day(day)}</span>
                  </label>
                ))}
              </div>
              {errors.deliveryDate && <p className="error">{errors.deliveryDate}</p>}
            </Fragment>
          )}
        </fieldset>
        <fieldset>
          <legend>{t("To'lov")}</legend>
          <div className="two">
            <label className="choice"><input type="radio" name="paymentMethod" value="cash" defaultChecked /><Icon name="wallet" /><span><b>{t("Naqd pul")}</b>{t("Tovarni olganda")}</span></label>
            <label className="choice"><input type="radio" name="paymentMethod" value="card" /><Icon name="wallet" /><span><b>{t("Karta")}</b>{t("Tovarni olganda")}</span></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>{t("Sovg'a va izoh")}</legend>
          <label className="choice"><input type="checkbox" name="giftWrap" /><Icon name="gift" /><span><b>{t("Sovg'a qilib o'rab bering")}</b></span></label>
          <label className="field"><span>{t("Buyurtmaga izoh (ixtiyoriy)")}</span><textarea name="comment" rows={3} maxLength={1000} placeholder={t("Masalan: soat 18:00 dan keyin keling")} /></label>
        </fieldset>
      </div>
      <aside className="side"><div className="summary">
        <ul className="summary-lines">
          {lines.map((l) => (
            <li key={l.variantId}>
              {l.image && <Image src={l.image} alt="" width={116} height={144} />}
              <span><b>{l.productName}</b>{l.label}, {t("{n} ta", { n: l.qty })}</span>
              <span>{t.som(l.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <Link className="link" href="/savat">{t("Savatni o'zgartirish")}</Link>
        <dl>
          <div><dt>{t("Tovarlar")}</dt><dd>{t.som(itemsTotal)}</dd></div>
          <div><dt>{pickup ? t("Do'kondan olish") : t("Yetkazish")}</dt><dd>{delivery ? t.som(delivery) : t("Bepul")}</dd></div>
          <OfferRows promo={offers.promo} bonus={offers.bonus} code={offers.offers?.code} />
          <div className="total"><dt>{t("Jami")}</dt><dd>{t.som(total)}</dd></div>
        </dl>
        <OfferFields state={offers} bonusNote={signedIn ? undefined : t("Bonusdan to'lash uchun kabinetingizga kiring.")} />
        {offers.offers?.bonusOn && offers.offers.earn > 0 && <p className="earn">{t("Tovarni olgach, {n} bonus yig'asiz", { n: t.som(offers.offers.earn).replace(/\D+$/, "") })}</p>}
        <p>{t("Operator qo'ng'iroq qilib, buyurtmani tasdiqlaydi.")}</p>
      </div>
      <div className="pay-bar">
        {message && <p className="notice bad error" role="alert">{message}</p>}
        <span>{t("Jami")}<b>{t.som(total)}</b></span>
        <button className="button wide" disabled={sending || !offers.ready}>{sending ? t("Yuborilmoqda") : t("Buyurtmani tasdiqlash")}</button>
      </div></aside>
    </form>
  );
}
