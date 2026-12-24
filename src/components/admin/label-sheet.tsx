"use client";

import { useState } from "react";
import { barcodeBars } from "@/lib/barcode";
import type { listLabels } from "@/server/labels";
import { useT } from "./i18n";

type Label = Awaited<ReturnType<typeof listLabels>>[number];
const SIZES = { "40x60": "40 × 60 mm", "30x50": "30 × 50 mm" };
const MAX_COPIES = 200;

function Bars({ code }: { code: string }) {
  const t = useT();
  const bits = barcodeBars(code);
  if (!bits) return <p className="label-note">{t("Kod juda uzun, chiziqqa sig'maydi")}</p>;
  // Skaner uchun chiziqlarning ikki chetida bo'sh joy shart
  const quiet = 9;
  return (
    <svg className="label-bars" viewBox={`0 0 ${bits.length + quiet * 2} 40`} preserveAspectRatio="none" shapeRendering="crispEdges" role="img" aria-label={t("Shtrix-kod {code}", { code })}>
      {[...bits.matchAll(/1+/g)].map((m) => <rect key={m.index} x={m.index + quiet} width={m[0].length} height={40} />)}
    </svg>
  );
}

export function LabelSheet({ labels }: { labels: Label[] }) {
  const t = useT();
  const [size, setSize] = useState<keyof typeof SIZES>("40x60");
  const [a4, setA4] = useState(false);
  const [copies, setCopies] = useState("1");
  const [oldPrice, setOldPrice] = useState(true);
  const [skipped, setSkipped] = useState<number[]>([]);
  const count = Math.min(MAX_COPIES, Math.max(1, Number(copies.replace(/\D/g, "")) || 1));
  const chosen = labels.filter((l) => !skipped.includes(l.id));
  const [width, height] = size.split("x");
  return (
    <div className="columns wide-main">
      <div className={`labels size-${size} ${a4 ? "sheet" : "roll"}`}>
        {/* Yorliq printerida har yorliq alohida sahifa, A4'da yonma-yon */}
        <style>{`@page { size: ${a4 ? "A4" : `${width}mm ${height}mm`}; margin: ${a4 ? "8mm" : "0"}; }`}</style>
        {chosen.flatMap((l) => Array.from({ length: count }, (_, i) => (
          <div key={`${l.id}-${i}`} className={`label ${i ? "copy" : ""}`}>
            <b className="label-brand">Allmira</b>
            <span className="label-name">{l.name}</span>
            {l.label && <b className="label-variant">{l.label}</b>}
            {l.barcode ? <><Bars code={l.barcode} /><small>{l.barcode}</small></> : <p className="label-note">{t("Kod berilmagan")}</p>}
            {l.onSale && oldPrice && <s>{t.som(l.regularPrice)}</s>}
            <strong>{t.som(l.price)}</strong>
          </div>
        )))}
        {!chosen.length && <p className="muted">{t("Kamida bitta razmerni belgilang.")}</p>}
      </div>
      <aside className="panel stack label-settings">
        <h2>{t("Sozlash")}</h2>
        <label className="field"><span>{t("Yorliq o'lchami")}</span><select value={size} onChange={(e) => setSize(e.target.value as keyof typeof SIZES)}>{Object.entries(SIZES).map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
        <label className="field"><span>{t("Nimaga chiqariladi")}</span><select value={a4 ? "a4" : "roll"} onChange={(e) => setA4(e.target.value === "a4")}><option value="roll">{t("Yorliq printeriga")}</option><option value="a4">{t("Oddiy A4 qog'ozga")}</option></select></label>
        <label className="field"><span>{t("Har biridan nechta")}</span><input inputMode="numeric" value={copies} maxLength={3} onChange={(e) => setCopies(e.target.value)} onBlur={() => setCopies(String(count))} /></label>
        <label className="check"><input type="checkbox" checked={oldPrice} onChange={(e) => setOldPrice(e.target.checked)} />{t("Chegirmada eski narxi ham chiqsin")}</label>
        <button type="button" className="button" disabled={!chosen.length} onClick={() => print()}>{t("{n} ta yorliqni chop etish", { n: chosen.length * count })}</button>
        <div>
          <p className="options-title">{t("Razmerlar")}</p>
          {labels.map((l) => (
            <label key={l.id} className="check"><input type="checkbox" checked={!skipped.includes(l.id)} onChange={(e) => setSkipped(e.target.checked ? skipped.filter((x) => x !== l.id) : [...skipped, l.id])} />{l.name}{l.label && `, ${l.label}`}</label>
          ))}
        </div>
      </aside>
    </div>
  );
}
