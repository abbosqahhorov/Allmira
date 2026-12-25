"use client";

import { useState, useTransition } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { changeHome } from "@/app/boshqaruv/site-actions";
import { PLACES, sourceIds, type Place } from "@/lib/home";
import { HOME_EXTRAS, sectionDefinition, sectionState, type HomeExtra, type HomeSection } from "@/lib/page-texts";
import { DateInput } from "./date-input";
import { Icon } from "../icon";
import { useT } from "./i18n";

type Named = { id: number; name: string };
type Lists = { collections: Named[]; categories: Named[]; products: Named[] };

/** Bosh sahifa qismlari: tartibi, joyi, kunlari va sarlavhalari. Xodim o'zi qator yoki e'lon ham qo'shadi */
export function HomeEditor({ saved, today, counts, ...lists }: { saved: HomeSection[]; today: string; counts: Record<string, number> } & Lists) {
  const t = useT();
  const [rows, setRows] = useState(saved);
  const [open, setOpen] = useState<string | null>(null);
  const [result, setResult] = useState<FormResult>(null);
  const [pending, start] = useTransition();
  const change = (next: HomeSection[]) => { setRows(next); setResult(null); };
  const set = (id: string, patch: Partial<HomeSection>) => change(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const move = (i: number, step: number) => { const next = [...rows]; [next[i], next[i + step]] = [next[i + step]!, next[i]!]; change(next); };
  const add = (kind: HomeExtra) => {
    const id = `q-${crypto.randomUUID().slice(0, 13)}`;
    change([{ id, kind, show: true, title: "", subtitle: "", place: "hamma", from: "", until: "", source: kind === "qator" ? "yangi" : "", href: "" }, ...rows]);
    setOpen(id);
  };
  const STATE = { hozir: null, keyin: t("Hali boshlanmagan"), tugagan: t("Muddati tugagan") };
  return (
    <div className="stack">
      <div className="buttons">
        <button type="button" className="button soft" onClick={() => add("qator")}>{t("Tovarlar qatori qo'shish")}</button>
        <button type="button" className="button soft" onClick={() => add("elon")}>{t("E'lon qo'shish")}</button>
      </div>
      <ol className="sortable">
        {rows.map((r, i) => {
          const own = sectionDefinition(r.kind), extra = r.kind in HOME_EXTRAS, name = (extra && r.title) || t.say(own.name);
          const state = STATE[sectionState(r, today)], n = counts[r.source];
          const notes = [
            extra && r.title && t.say(own.name), r.place !== "hamma" && t.say(PLACES[r.place]), state,
            r.kind === "qator" && n !== undefined && (n ? t("{n} ta tovar", { n }) : t("Hozir mos tovar yo'q, qator ko'rinmaydi")),
          ].filter(Boolean).join(", ");
          return (
            <li key={r.id} className={r.show && !state ? undefined : "off"}>
              <div className="sort-line">
                <label className="check"><input type="checkbox" checked={r.show} onChange={(e) => set(r.id, { show: e.target.checked })} /> <span><b>{name}</b>{notes && <small>{notes}</small>}</span></label>
                <span>
                  <button type="button" className="link" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>{t("Sozlash")}</button>
                  <Movers name={name} first={i === 0} last={i === rows.length - 1} onMove={(step) => move(i, step)} />
                </span>
              </div>
              {open === r.id && (
                <div className="stack section-options">
                  {own.auto && <p className="muted">{t.say(own.auto)}</p>}
                  {own.title !== undefined && (
                    <div className="two">
                      <label className="field"><span>{t("Sarlavhasi")}</span><input value={r.title} maxLength={80} onChange={(e) => set(r.id, { title: e.target.value })} /></label>
                      {own.subtitle !== undefined && <label className="field"><span>{t("Ostidagi izoh")}</span><input value={r.subtitle} maxLength={160} onChange={(e) => set(r.id, { subtitle: e.target.value })} /></label>}
                    </div>
                  )}
                  {r.kind === "qator" && <Source value={r.source} onChange={(source) => set(r.id, { source })} {...lists} />}
                  {r.kind === "hero" && (
                    <label className="field"><span>{t("Kun tovari")}</span>
                      <select value={r.source} onChange={(e) => set(r.id, { source: e.target.value })}><option value="">{t("O'zi tanlansin, har kuni almashadi")}</option>{lists.products.map((p) => <option key={p.id} value={`tovarlar:${p.id}`}>{p.name}</option>)}</select>
                    </label>
                  )}
                  {r.kind === "elon" && <label className="field"><span>{t("Bosilsa qayerga (ixtiyoriy)")}</span><input value={r.href} maxLength={200} placeholder="/chegirmalar" onChange={(e) => set(r.id, { href: e.target.value.trim() })} /></label>}
                  <div className="three">
                    <label className="field"><span>{t("Qayerda")}</span><select value={r.place} onChange={(e) => set(r.id, { place: e.target.value as Place })}>{Object.entries(PLACES).map(([id, label]) => <option key={id} value={id}>{t.say(label)}</option>)}</select></label>
                    <label className="field"><span>{t("Qaysi kundan (ixtiyoriy)")}</span><DateInput value={r.from} onChange={(from) => set(r.id, { from })} /></label>
                    <label className="field"><span>{t("Oxirgi kuni (ixtiyoriy)")}</span><DateInput value={r.until} onChange={(until) => set(r.id, { until })} /></label>
                  </div>
                  {extra && <button type="button" className="link danger" onClick={() => change(rows.filter((x) => x.id !== r.id))}>{t("Qismni o'chirish")}</button>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="buttons save-bar"><button type="button" className="button" disabled={pending} onClick={() => start(async () => setResult(await changeHome(rows)))}>{t("Saqlash")}</button></div>
      {result?.error && <p className="notice bad" role="alert">{result.error}</p>}
      {result?.ok && <p className="notice good" role="status">{result.ok}</p>}
    </div>
  );
}

/** Qatorga qaysi tovarlar chiqadi. Qo'lda tanlanganidan boshqasi o'zi yangilanib turadi */
function Source({ value, onChange, collections, categories, products }: { value: string; onChange: (value: string) => void } & Lists) {
  const t = useT();
  const kind = value.split(":")[0]!, ids = sourceIds(value);
  const start: Record<string, string> = { narx: "narx:200000", tovarlar: "tovarlar" };
  const picked = kind === "narx" || kind === "tovarlar" ? kind : value;
  return (
    <>
      <label className="field"><span>{t("Qaysi tovarlar")}</span>
        <select value={picked} onChange={(e) => onChange(start[e.target.value] ?? e.target.value)}>
          <option value="yangi">{t("Yangi kelganlar")}</option>
          <option value="kop">{t("Ko'p sotilganlar")}</option>
          <option value="chegirma">{t("Chegirmadagilar")}</option>
          <option value="narx">{t("Ma'lum narxgacha")}</option>
          <option value="tovarlar">{t("O'zim tanlayman")}</option>
          <optgroup label={t("To'plamlar")}>{collections.map((c) => <option key={c.id} value={`toplam:${c.id}`}>{c.name}</option>)}</optgroup>
          <optgroup label={t("Bo'limlar")}>{categories.map((c) => <option key={c.id} value={`bolim:${c.id}`}>{c.name}</option>)}</optgroup>
        </select>
      </label>
      {kind === "narx" && <label className="field"><span>{t("Eng yuqori narxi, so'm")}</span><input inputMode="numeric" defaultValue={ids[0]?.toLocaleString("ru-RU")} onChange={(e) => onChange(`narx:${e.target.value.replace(/\D/g, "")}`)} /></label>}
      {kind === "tovarlar" && (
        <>
          {ids.length > 0 && <div className="pills">{ids.map((id) => <button key={id} type="button" aria-label={t("{name}: olib tashlash", { name: products.find((p) => p.id === id)?.name ?? "" })} onClick={() => { const left = ids.filter((x) => x !== id); onChange(left.length ? `tovarlar:${left}` : "tovarlar"); }}>{products.find((p) => p.id === id)?.name ?? t("Yashirilgan tovar")} ×</button>)}</div>}
          <label className="field"><span>{t("Tovar qo'shish")}</span><select value="" onChange={(e) => onChange(`tovarlar:${[...ids, e.target.value]}`)}><option value="" disabled>{t("Tanlang")}</option>{products.filter((p) => !ids.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </>
      )}
    </>
  );
}

export const Movers = ({ name, first, last, onMove }: { name: string; first: boolean; last: boolean; onMove: (step: -1 | 1) => void }) => {
  const t = useT();
  return (
    <span className="movers">
      <button type="button" disabled={first} aria-label={t("{name}, tepaga", { name })} onClick={() => onMove(-1)}><Icon name="up" /></button>
      <button type="button" disabled={last} aria-label={t("{name}, pastga", { name })} onClick={() => onMove(1)}><Icon name="down" /></button>
    </span>
  );
};
