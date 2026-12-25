"use client";

import { useState } from "react";
import { useT } from "./i18n";

/** Bir nechta tovar tanlash. Tanlangani "productId" bo'lib forma bilan ketadi */
export function ProductPicker({ products, start }: { products: { id: number; name: string }[]; start: number[] }) {
  const t = useT();
  const [ids, setIds] = useState(start);
  const nameOf = (id: number) => products.find((p) => p.id === id)?.name ?? `#${id}`;
  return (
    <div className="stack">
      {ids.map((id) => <input key={id} type="hidden" name="productId" value={id} />)}
      <label className="field"><span>{t("Tovar qo'shish")}</span>
        <select value="" onChange={(e) => setIds([...ids, Number(e.target.value)])}><option value="" disabled>{t("Tanlang")}</option>{products.filter((p) => !ids.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </label>
      {ids.length > 0 && <div className="pills">{ids.map((id) => <button key={id} type="button" aria-label={t("{name}: olib tashlash", { name: nameOf(id) })} onClick={() => setIds(ids.filter((x) => x !== id))}>{nameOf(id)} ×</button>)}</div>}
    </div>
  );
}
