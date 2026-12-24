"use client";

import { useState } from "react";
import { addProduct } from "@/app/boshqaruv/actions";
import type { VariantAxis } from "@/server/products";
import { swatchStyle } from "../shop/card";
import { ActionForm } from "./form";
import { useT } from "./i18n";

type CategoryOption = { id: number; name: string; group: string; axes: VariantAxis[] };

export function NewProductForm({ categories }: { categories: CategoryOption[] }) {
  const t = useT();
  const [categoryId, setCategoryId] = useState(0);
  const axes = categories.find((c) => c.id === categoryId)?.axes ?? [];
  const groups = Map.groupBy(categories, (c) => c.group);
  return (
    <ActionForm action={addProduct} className="panel">
      <label className="field"><span>{t("Nomi")}</span><input name="name" required maxLength={120} placeholder={t("Masalan: Atlas ko'ylak")} /></label>
      <div className="inline">
        <label className="field">
          <span>{t("Kategoriya")}</span>
          <select name="categoryId" required value={categoryId || ""} onChange={(e) => setCategoryId(Number(e.target.value))}>
            <option value="" disabled>{t("Tanlang")}</option>
            {[...groups].map(([group, list]) => <optgroup key={group} label={group}>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
          </select>
        </label>
        <label className="field"><span>{t("Sotuv narxi, so'm")}</span><input name="price" inputMode="numeric" required placeholder="250 000" /></label>
      </div>
      {axes.map((axis) => (
        <div key={`${categoryId}-${axis.attributeId}`} role="group" aria-label={axis.name}>
          <p className="options-title">{axis.name}</p>
          <div className="options">
            {axis.values.map((v) => (
              <label key={v.id}><input type="checkbox" name="valueId" value={v.id} />{axis.isVisual && <i style={swatchStyle(v.swatch)} />}{v.value}</label>
            ))}
          </div>
        </div>
      ))}
      <label className="field"><span>{t("Tavsifi")}</span><textarea name="description" rows={4} maxLength={3000} /></label>
      <button className="button">{t("Qoralama ochish")}</button>
      <p className="muted">{t("Keyingi oynada surat, shtrix-kod va chegirma qo'yasiz. Tovar siz chiqarmaguningizcha saytda ko'rinmaydi.")}</p>
    </ActionForm>
  );
}
