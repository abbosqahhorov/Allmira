"use client";

import { discount } from "@/lib/filters";
import { priceText } from "@/lib/i18n/core";
import { useT } from "./i18n";

export function Price({ price, regularPrice, from }: { price: number; regularPrice: number; from?: boolean }) {
  const t = useT();
  const onSale = price < regularPrice;
  return (
    <span className="price">
      <b className={onSale ? "sale" : undefined}>{priceText(t, price, from)}</b>
      {onSale && <span className="old"><s>{t.som(regularPrice)}</s> <em>−{discount({ price, regularPrice })}%</em></span>}
    </span>
  );
}
