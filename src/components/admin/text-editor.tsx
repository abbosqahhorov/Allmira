"use client";

import { useRef, useState, useTransition } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { changeText, resetText } from "@/app/boshqaruv/site-actions";
import type { TextPart } from "@/lib/page-texts";
import { Icon } from "../icon";
import { Movers } from "./home-editor";
import { useT } from "./i18n";

type Props = {
  id: string; kind: "fixed" | "list" | "faq"; keep: number; parts: TextPart[]; defaults: TextPart[]; labels: string[]; noTitle: number[];
  legal: boolean; approved: boolean; edited: boolean;
};

export function TextEditor({ id, kind, keep, parts, defaults, labels, noTitle, legal, approved: wasApproved, edited: wasEdited }: Props) {
  const t = useT();
  const nextKey = useRef(parts.length);
  const [rows, setRows] = useState(parts.map((p, key) => ({ ...p, key })));
  const [approved, setApproved] = useState(wasApproved);
  const [edited, setEdited] = useState(wasEdited);
  const [result, setResult] = useState<FormResult>(null);
  const [pending, start] = useTransition();
  const change = (next: typeof rows) => { setRows(next); setResult(null); };
  const set = (key: number, patch: Partial<TextPart>) => change(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (i: number, step: number) => { const next = [...rows]; [next[i], next[i + step]] = [next[i + step]!, next[i]!]; change(next); };
  const groups = [...new Set(rows.map((r) => r.group ?? ""))].filter(Boolean);
  const isFaq = kind === "faq", isFixed = kind === "fixed";
  return (
    <div className="stack">
      {rows.map((r, i) => (
        <section key={r.key} className="panel stack">
          <div className="sort-line">
            <h2>{labels[i] ? labels[i] : isFaq ? t("{i}-savol", { i: i + 1 }) : t("{i}-qism", { i: i + 1 })}</h2>
            {!isFixed && i >= keep && (
              <span className="movers">
                <Movers name={r.title} first={i === keep} last={i === rows.length - 1} onMove={(step) => move(i, step)} />
                <button type="button" disabled={rows.length <= 1} aria-label={t("{name}ni o'chirish", { name: r.title || t("Qism") })} onClick={() => change(rows.filter((x) => x.key !== r.key))}><Icon name="trash" /></button>
              </span>
            )}
          </div>
          {isFaq && <label className="field"><span>{t("Guruhi")}</span><input value={r.group ?? ""} list="guruhlar" maxLength={80} onChange={(e) => set(r.key, { group: e.target.value })} /></label>}
          {!noTitle.includes(i) && <label className="field"><span>{isFaq ? t("Savol") : t("Sarlavha")}</span><input value={r.title} maxLength={200} onChange={(e) => set(r.key, { title: e.target.value })} /></label>}
          <label className="field"><span>{isFaq ? t("Javob") : t("Matn")}</span><textarea value={r.text} rows={Math.min(12, Math.max(2, Math.ceil(r.text.length / 90) + r.text.split("\n").length - 1))} maxLength={6000} onChange={(e) => set(r.key, { text: e.target.value })} /></label>
        </section>
      ))}
      <datalist id="guruhlar">{groups.map((g) => <option key={g} value={g} />)}</datalist>
      {!isFixed && <button type="button" className="link" onClick={() => change([...rows, { key: nextKey.current++, title: "", text: "", ...(isFaq && { group: rows.at(-1)?.group }) }])}><Icon name="plus" /> {isFaq ? t("Savol qo'shish") : t("Qism qo'shish")}</button>}
      <section className="panel stack save-bar">
        {legal && <label className="check"><input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} /> {t("Yurist ko'rib chiqdi. Saytdagi “qoralama matn” yozuvi olib tashlansin")}</label>}
        <div className="buttons">
          <button type="button" className="button" disabled={pending} onClick={() => start(async () => { const r = await changeText(id, rows.map(({ key: _, ...p }) => p), approved); setResult(r); if (r?.ok) setEdited(true); })}>{t("Saqlash")}</button>
          {edited && (
            <details>
              <summary className="link">{t("Asl matnga qaytarish")}</summary>
              <button type="button" className="button danger" disabled={pending} onClick={() => start(async () => { const r = await resetText(id); if (r?.ok) { setRows(defaults.map((p) => ({ ...p, key: nextKey.current++ }))); setApproved(false); setEdited(false); } setResult(r); })}>{t("Yozganlarim o'chsin, asl matn qaytsin")}</button>
            </details>
          )}
        </div>
        {result?.error && <p className="notice bad" role="alert">{result.error}</p>}
        {result?.ok && <p className="notice good" role="status">{result.ok}</p>}
      </section>
    </div>
  );
}
