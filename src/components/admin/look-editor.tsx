"use client";

import Image from "next/image";
import { useState } from "react";
import { editLook } from "@/app/boshqaruv/site-actions";
import type { LookPoint } from "@/db/schema";
import { FileInput } from "./file-input";
import { Icon } from "../icon";
import { ActionForm } from "./form";
import { useT } from "./i18n";

type Option = { key: string; productId: number; valueId: number | null; name: string };
type Point = { x: number; y: number; key: string };
type Props = { look: { id: number; title: string; subtitle: string; image: string; points: LookPoint[] }; options: Option[] };
const MAX = 6;

/** Suratni bosish yangi nuqta qo'yadi yoki tanlangan nuqtani o'sha joyga suradi */
export function LookEditor({ look, options }: Props) {
  const t = useT();
  const [points, setPoints] = useState<Point[]>(() => look.points.map(({ x, y, productId, valueId }) => ({
    x, y, key: (options.find((o) => o.productId === productId && (!valueId || o.valueId === valueId)) ?? options.find((o) => o.productId === productId))?.key ?? "",
  })));
  const [active, setActive] = useState<number | null>(null);
  const place = (x: number, y: number) => {
    if (active !== null) { setPoints(points.map((p, i) => (i === active ? { ...p, x, y } : p))); setActive(null); }
    else if (points.length < MAX) setPoints([...points, { x, y, key: "" }]);
  };
  const ready = points.flatMap((p) => { const o = options.find((x) => x.key === p.key); return o ? [{ x: p.x, y: p.y, productId: o.productId, valueId: o.valueId }] : []; });
  return (
    <ActionForm action={editLook.bind(null, look.id)}>
      <div className="look-editor">
        <section className="panel">
          <p className="muted">{active !== null ? t("{i}-nuqta uchun yangi joyni bosing.", { i: active + 1 }) : points.length < MAX ? t("Suratdagi kiyim ustiga bosing.") : t("6 ta nuqta qo'yildi.")}</p>
          <div className="look-canvas" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); place(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100); }}>
            <Image src={look.image} alt={t("Obraz surati")} width={960} height={1344} sizes="480px" />
            {points.map((p, i) => <button key={i} type="button" aria-pressed={i === active} style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-label={t("{i}-nuqtani surish", { i: i + 1 })} onClick={(e) => { e.stopPropagation(); setActive(i === active ? null : i); }}>{i + 1}</button>)}
          </div>
        </section>
        <section className="panel stack">
          <h2>{t("Tovarlar")}</h2>
          {points.map((p, i) => (
            <div key={i} className="look-line">
              <b>{i + 1}</b>
              <select aria-label={t("{i}-nuqtadagi tovar", { i: i + 1 })} required value={p.key} onChange={(e) => setPoints(points.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))}>
                <option value="" disabled>{t("Tovarni tanlang")}</option>{options.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
              </select>
              <button type="button" aria-label={t("{i}-nuqtani o'chirish", { i: i + 1 })} onClick={() => { setPoints(points.filter((_, j) => j !== i)); setActive(null); }}><Icon name="trash" /></button>
            </div>
          ))}
          {!points.length && <p className="muted">{t("Hali nuqta yo'q.")}</p>}
          <input type="hidden" name="points" value={JSON.stringify(ready)} />
          <label className="field"><span>{t("Sarlavhasi")}</span><input name="title" required maxLength={80} defaultValue={look.title} /></label>
          <label className="field"><span>{t("Izohi")}</span><input name="subtitle" maxLength={200} defaultValue={look.subtitle} /></label>
          <label className="field"><span>{t("Yangi surat (ixtiyoriy)")}</span><FileInput name="image" accept="image/jpeg,image/png,image/webp" /></label>
          <button className="button">{t("Saqlash")}</button>
          <p className="muted note">{t("Tugagan tovarning nuqtasi saytda o'zi yashirinadi.")}</p>
        </section>
      </div>
    </ActionForm>
  );
}
