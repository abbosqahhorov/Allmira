"use client";

import { useEffect, useState } from "react";
import { REGIONS, type Place } from "@/lib/regions";
import type { Offers } from "@/server/promo";
import { useT } from "./shop/i18n";

/** key almashsa (savat, telefon), hisob serverdan yangidan so'raladi. ready bo'lmaguncha buyurtma yuborilmaydi */
export function useOffers(key: string, load: (code: string) => Promise<Offers>) {
  const [code, setCode] = useState("");
  const [wantsBonus, setWantsBonus] = useState(false);
  const [found, setFound] = useState<(Offers & { key: string }) | null>(null);
  const wanted = `${key}|${code}`;
  useEffect(() => {
    let current = true;
    load(code).then((next) => { if (current) setFound({ ...next, key: wanted }); }, () => { if (current) setFound(null); });
    return () => { current = false; };
    // load har chizishda yangi funksiya, uning o'rniga kalit kuzatiladi
  }, [wanted]);
  const ready = found?.key === wanted;
  const promo = found?.promo ?? 0, bonus = wantsBonus ? found?.bonus ?? 0 : 0;
  return { offers: found, ready, code, setCode, wantsBonus, setWantsBonus, promo, bonus, off: promo + bonus, input: { promoCode: found?.code ?? "", useBonus: bonus > 0 } };
}
export type OfferState = ReturnType<typeof useOffers>;

/** Forma ichida turadi, shuning uchun o'zi form emas: Enter buyurtmani yuborib qo'ymaydi */
export function OfferFields({ state, bonusNote }: { state: OfferState; bonusNote?: string }) {
  const t = useT();
  const { offers, code, setCode, wantsBonus, setWantsBonus, ready } = state;
  const [draft, setDraft] = useState("");
  const [open, setOpen] = useState(false);
  const apply = () => setCode(draft.trim());
  return (
    <div className="offers">
      {offers?.bonusOn && offers.balance > 0 && (
        <label className="offer-bonus">
          <input type="checkbox" checked={wantsBonus && offers.bonus > 0} disabled={!offers.bonus} onChange={(e) => setWantsBonus(e.target.checked)} />
          <span><b>{offers.bonus ? t("{som} bonusdan to'lash", { som: t.som(offers.bonus) }) : t("Bonus bu xaridga yetmaydi")}</b>{t("Balansda {n} bonus", { n: offers.balance.toLocaleString("ru-RU") })}</span>
        </label>
      )}
      {bonusNote && offers?.bonusOn && <p className="muted">{bonusNote}</p>}
      {offers?.code && code ? (
        <p className="offer-code"><b>{offers.code}</b> <button type="button" className="link" onClick={() => { setCode(""); setDraft(""); }}>{t("Kodni olib tashlash")}</button></p>
      ) : !open ? <button type="button" className="link" onClick={() => setOpen(true)}>{t("Promo-kod bormi?")}</button> : (
        <div className="offer-line">
          <label className="field">
            <span>{t("Promo-kod")}</span>
            <input value={draft} maxLength={40} autoCapitalize="characters" autoComplete="off" autoFocus aria-invalid={Boolean(ready && offers?.promoError)}
              onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } }} />
          </label>
          <button type="button" className="button soft" disabled={!draft.trim() || !ready} onClick={apply}>{t("Qo'llash")}</button>
        </div>
      )}
      {ready && code && offers?.promoError && <p className="error" role="alert">{offers.promoError}</p>}
    </div>
  );
}

export function OfferRows({ promo, bonus, code }: { promo: number; bonus: number; code?: string }) {
  const t = useT();
  return (
    <>
      {promo > 0 && <div className="sale"><dt>{t("Promo-kod")}{code && ` ${code}`}</dt><dd>−{t.som(promo)}</dd></div>}
      {bonus > 0 && <div className="sale"><dt>{t("Bonusdan")}</dt><dd>−{t.som(bonus)}</dd></div>}
    </>
  );
}

/** Hudud bir nechta viloyat yoki tumanni qamrasa, aniq joyi so'raladi. Yetkazish shu bo'yicha rejalanadi va hisobotga tushadi */
export function PlaceFields({ zone, value, onChange }: { zone: Place | undefined; value: Place; onChange: (next: Place) => void }) {
  const t = useT();
  if (!zone || (zone.region && zone.district)) return null;
  const region = zone.region || value.region;
  return (
    <div className="two">
      {!zone.region && <label className="field"><span>{t("Viloyat")}</span><select required value={region} onChange={(e) => onChange({ region: e.target.value, district: "" })}><option value="" disabled>{t("Tanlang")}</option>{Object.keys(REGIONS).map((r) => <option key={r}>{r}</option>)}</select></label>}
      <label className="field"><span>{t("Tuman yoki shahar")}</span><select required disabled={!region} value={region === value.region ? value.district : ""} onChange={(e) => onChange({ region, district: e.target.value })}><option value="" disabled>{t("Tanlang")}</option>{(REGIONS[region] ?? []).map((d) => <option key={d}>{d}</option>)}</select></label>
    </div>
  );
}
