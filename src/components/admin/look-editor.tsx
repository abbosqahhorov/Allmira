"use client";

import Image from "next/image";
import { useState } from "react";
import { editLook } from "@/app/boshqaruv/site-actions";
import type { LookPoint } from "@/db/schema";
import { Icon } from "../icon";
import { ActionForm } from "./form";

type Option = { key: string; productId: number; valueId: number | null; name: string };
type Point = { x: number; y: number; key: string };
type Props = { look: { id: number; title: string; subtitle: string; image: string; points: LookPoint[] }; options: Option[] };
const MAX = 6;

/** Suratni bosish yangi nuqta qo'yadi yoki tanlangan nuqtani o'sha joyga suradi */
export function LookEditor({ look, options }: Props) {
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
          <p className="muted">{active !== null ? `${active + 1}-nuqta uchun yangi joyni bosing.` : points.length < MAX ? "Suratdagi kiyim ustiga bosing." : "6 ta nuqta qo'yildi."}</p>
          <div className="look-canvas" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); place(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100); }}>
            <Image src={look.image} alt="Obraz surati" width={960} height={1344} sizes="480px" />
            {points.map((p, i) => <button key={i} type="button" aria-pressed={i === active} style={{ left: `${p.x}%`, top: `${p.y}%` }} aria-label={`${i + 1}-nuqtani surish`} onClick={(e) => { e.stopPropagation(); setActive(i === active ? null : i); }}>{i + 1}</button>)}
          </div>
        </section>
        <section className="panel stack">
          <h2>Tovarlar</h2>
          {points.map((p, i) => (
            <div key={i} className="look-line">
              <b>{i + 1}</b>
              <select aria-label={`${i + 1}-nuqtadagi tovar`} required value={p.key} onChange={(e) => setPoints(points.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))}>
                <option value="" disabled>Tovarni tanlang</option>{options.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
              </select>
              <button type="button" aria-label={`${i + 1}-nuqtani o'chirish`} onClick={() => { setPoints(points.filter((_, j) => j !== i)); setActive(null); }}><Icon name="trash" /></button>
            </div>
          ))}
          {!points.length && <p className="muted">Hali nuqta yo'q.</p>}
          <input type="hidden" name="points" value={JSON.stringify(ready)} />
          <label className="field"><span>Sarlavhasi</span><input name="title" required maxLength={80} defaultValue={look.title} /></label>
          <label className="field"><span>Izohi</span><input name="subtitle" maxLength={200} defaultValue={look.subtitle} /></label>
          <label className="field"><span>Yangi surat (ixtiyoriy)</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp" /></label>
          <button className="button">Saqlash</button>
          <p className="muted note">Tugagan tovarning nuqtasi saytda o'zi yashirinadi.</p>
        </section>
      </div>
    </ActionForm>
  );
}
