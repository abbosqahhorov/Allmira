"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import { DEFECT, EXCHANGE_REASONS, type ExchangeRequest } from "@/lib/exchange";
import { lineTotal } from "@/lib/format";
import { settle } from "@/lib/offers";
import type { ExchangeOption } from "@/server/exchanges";
import { Icon } from "./icon";
import { useT } from "@/components/shop/i18n";

type Props = {
  items: ExchangeOption[];
  stores: { id: number; name: string; hours: string }[];
  /** Uyga yetkazilgan buyurtmada kuryer orqali almashtirsa ham bo'ladi */
  courier: boolean;
  submit: (input: ExchangeRequest) => Promise<{ error: string } | null>;
};

/** Mijoz ham, xodim ham shu oynadan almashtirish so'rovini ochadi */
export function ExchangeForm({ items, stores, courier, submit }: Props) {
  const t = useT();
  const [itemId, setItemId] = useState(items[0]?.id);
  const [refund, setRefund] = useState(false);
  const [reason, setReason] = useState("");
  const [qty, setQty] = useState(1);
  const [variantId, setVariantId] = useState<number | null>(null);
  const [storeId, setStoreId] = useState<number | null>(stores.length === 1 ? stores[0]!.id : null);
  const [byCourier, setByCourier] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const item = items.find((i) => i.id === itemId);
  if (!item) return <div className="panel"><b>{t("Almashtiradigan tovar yo'q")}</b><p className="muted">{t("Muddati o'tgan yoki so'rov allaqachon ochilgan.")}</p></div>;

  const defect = reason === DEFECT;
  const canRefund = item.policy === "exchange_and_refund" || defect;
  const back = refund && canRefund;
  const inStore = (free: Record<number, number>, id: number) => (free[id] ?? 0) >= qty;
  // Nuqsonli tovar xuddi shu razmerga ham almashadi
  const options = item.options.filter((o) => o.id !== item.variantId || defect);
  const option = back ? undefined : options.find((o) => o.id === variantId);
  const oldLine = lineTotal(item.price, qty, item.unit);
  const difference = option ? settle(item.sold, qty, oldLine, lineTotal(option.price, qty, item.unit)).difference : 0;
  const money = settle(item.sold, qty, oldLine, null);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    const problem = !reason ? t("Sababini tanlang") : !back && !option ? t("Yangi razmerni tanlang") : !storeId ? t("Do'konni tanlang") : "";
    setError(problem);
    if (problem) return;
    setSending(true);
    const result = await submit({ orderItemId: item!.id, qty, reason, newVariantId: back ? null : option!.id, storeId: storeId!, byCourier })
      .catch(() => ({ error: t("Internet uzildi. Qayta bosing") }));
    // Muvaffaqiyatli bo'lsa, server o'zi keyingi sahifaga o'tkazadi
    if (result?.error) { setError(result.error); setSending(false); }
  }

  return (
    <form className="checkout exchange" onSubmit={send}>
      <fieldset>
        <legend>{t("Qaysi tovar")}</legend>
        {items.map((i) => (
          <label key={i.id} className="choice">
            <input type="radio" name="item" checked={i.id === itemId} onChange={() => { setItemId(i.id); setVariantId(null); setQty(1); }} />
            {i.image ? <Image src={i.image} alt="" width={88} height={108} /> : null}
            <span><b>{i.name}</b>{i.label}, {t.som(i.price)}<br />{t("{day}gacha", { day: t.day(i.lastDay) })}</span>
          </label>
        ))}
        {item.left > 1 && (
          <label className="field"><span>{t("Nechta")}</span><select value={qty} onChange={(e) => setQty(Number(e.target.value))}>{Array.from({ length: Math.min(item.left, 99) }, (_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}</select></label>
        )}
      </fieldset>
      <fieldset>
        <legend>{t("Nima bo'ldi")}</legend>
        <label className="field"><span>{t("Sababi")}</span><select value={reason} onChange={(e) => setReason(e.target.value)}><option value="" disabled>{t("Tanlang")}</option>{EXCHANGE_REASONS.map((r) => <option key={r} value={r}>{t(r)}</option>)}</select></label>
        {canRefund && (
          <div className="two">
            <label className="choice"><input type="radio" name="kind" checked={!refund} onChange={() => setRefund(false)} /><Icon name="exchange" /><span><b>{t("Almashtirish")}</b>{t("Boshqa razmer yoki rang")}</span></label>
            <label className="choice"><input type="radio" name="kind" checked={refund} onChange={() => setRefund(true)} /><Icon name="wallet" /><span><b>{t("Pulni qaytarish")}</b>{t.som(-money.difference)}{money.bonusBack > 0 && `, ${t("yana {som} bonus", { som: t.som(money.bonusBack) })}`}</span></label>
          </div>
        )}
      </fieldset>
      {!back && (
        <fieldset>
          <legend>{t("Nimaga almashtiramiz")}</legend>
          <div className="three">
            {options.map((o) => {
              const available = stores.some((s) => inStore(o.free, s.id));
              const extra = o.price - item.price;
              return (
                <label key={o.id} className="choice">
                  <input type="radio" name="variant" checked={variantId === o.id} disabled={!available} onChange={() => { setVariantId(o.id); if (storeId && !inStore(o.free, storeId)) setStoreId(null); }} />
                  <span><b>{o.label}</b>{!available ? t("Tugagan") : extra ? `${extra > 0 ? "+" : "−"}${t.som(Math.abs(extra))}` : t("Qo'shimcha to'lovsiz")}</span>
                </label>
              );
            })}
          </div>
          {!options.length && <p className="muted">{t("Bu tovarning boshqa razmeri yo'q.")}</p>}
        </fieldset>
      )}
      <fieldset>
        <legend>{t("Qayerda")}</legend>
        <div className="three">
          {stores.map((s) => {
            const available = !option || inStore(option.free, s.id);
            return (
              <label key={s.id} className="choice">
                <input type="radio" name="store" checked={storeId === s.id} disabled={!available} onChange={() => setStoreId(s.id)} />
                <span><b>{s.name}</b>{available ? s.hours : t("Bu razmer yo'q")}</span>
              </label>
            );
          })}
        </div>
        {courier && (
          <label className="choice"><input type="checkbox" checked={byCourier} onChange={(e) => setByCourier(e.target.checked)} /><Icon name="truck" /><span><b>{t("Kuryer kelsin")}</b>{t("Narxi va vaqtini operator qo'ng'iroqda aytadi")}</span></label>
        )}
      </fieldset>
      <div className="panel">
        {difference !== 0 && <p><b>{difference > 0 ? t("Qo'shimcha to'lov: {som}", { som: t.som(difference) }) : t("Qaytariladi: {som}", { som: t.som(-difference) })}</b></p>}
        <p className="muted">{t("Tovar kiyilmagan, yorlig'i olinmagan bo'lsin. Do'kon tekshirib oladi.")}</p>
        {error && <p className="notice bad" role="alert">{error}</p>}
        <button className="button wide" disabled={sending}>{t("So'rovni yuborish")}</button>
      </div>
    </form>
  );
}
