"use client";

import Image from "next/image";
import { useState } from "react";
import { changePrices } from "@/app/boshqaruv/manage-actions";
import { formatSom } from "@/lib/format";
import { repriced, type Repricing } from "@/lib/repricing";
import { ActionForm } from "./form";

type Product = { id: number; name: string; image: string | null; price: number; salePrice: number | null; variants: number };
const KINDS = [["sale", "Chegirma"], ["down", "Arzonlashtirish"], ["up", "Qimmatlashtirish"]] as const;

/** Saqlashdan oldin har tovarning yangi narxi ko'rinadi */
export function RepriceForm({ products, today }: { products: Product[]; today: string }) {
  const [change, setChange] = useState<Repricing>({ kind: "sale", unit: "percent", value: 10 });
  const set = (patch: Partial<Repricing>) => setChange({ ...change, ...patch });
  const sale = change.kind === "sale";
  return (
    <ActionForm action={changePrices}>
      <div className="columns main-first">
        <section className="panel flush">
          <div className="panel-head"><h2>{products.length} ta tovar</h2></div>
          <table className="table cards">
            <thead><tr><th>Tovar</th><th className="number">Hozir</th><th className="number">Bo'ladi</th></tr></thead>
            <tbody>
              {products.map((p) => {
                const next = repriced(p.price, change);
                return (
                  <tr key={p.id}>
                    <td><input type="hidden" name="productId" value={p.id} /><div className="product-cell">{p.image ? <Image className="thumb" src={p.image} alt="" width={88} height={108} /> : <span className="thumb" />}<b>{p.name}</b></div></td>
                    <td data-label="Hozir" className="number"><div>{formatSom(p.price)}{p.salePrice && <div className="sale">chegirmada {formatSom(p.salePrice)}</div>}</div></td>
                    <td data-label="Bo'ladi" className="number">{next ? <b className={change.kind === "up" ? undefined : "sale"}>{formatSom(next)}</b> : <span className="minus">Bo'lmaydi</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <section className="panel stack">
          <h2>Qanday o'zgaradi</h2>
          <div className="segments wrap-row" role="group" aria-label="Turi">{KINDS.map(([id, name]) => <button key={id} type="button" aria-pressed={change.kind === id} onClick={() => set({ kind: id })}>{name}</button>)}</div>
          <input type="hidden" name="kind" value={change.kind} /><input type="hidden" name="unit" value={change.unit} />
          <div className="inline">
            <label className="field"><span>{change.unit === "percent" ? "Necha foiz" : "Necha so'm"}</span><input name="value" inputMode="numeric" required value={change.value ? String(change.value) : ""} onChange={(e) => set({ value: Number(e.target.value.replace(/\D/g, "").slice(0, 10)) })} /></label>
            <div className="segments" role="group" aria-label="Birligi">
              <button type="button" aria-pressed={change.unit === "percent"} onClick={() => set({ unit: "percent", value: 10 })}>%</button>
              <button type="button" aria-pressed={change.unit === "sum"} onClick={() => set({ unit: "sum", value: 20_000 })}>so'm</button>
            </div>
          </div>
          {sale && (
            <div className="two">
              <label className="field"><span>Boshlanishi</span><input name="from" type="date" min={today} defaultValue={today} /></label>
              <label className="field"><span>Oxirgi kuni (ixtiyoriy)</span><input name="until" type="date" min={today} /></label>
            </div>
          )}
          <button className="button">{sale ? "Chegirma qo'yish" : "Narxni o'zgartirish"}</button>
          <p className="muted note">{sale
            ? "Asosiy narxdan hisoblanadi, eski chegirma o'rniga yangisi yoziladi. Muddat tugagach, asosiy narx o'zi qaytadi."
            : "Asosiy narxning o'zi o'zgaradi va o'zi qaytmaydi. Qo'yilgan chegirma joyida qoladi, yangi narxdan past bo'lmasa olib tashlanadi."} Berilgan buyurtmalar narxi o'zgarmaydi. Razmerlari har xil narxda bo'lsa, har biri o'z narxidan hisoblanadi, bu yerda eng arzoni ko'rsatilgan.</p>
        </section>
      </div>
    </ActionForm>
  );
}
