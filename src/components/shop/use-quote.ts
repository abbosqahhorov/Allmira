"use client";

import { useEffect, useState } from "react";
import { getCart, type PricedLine } from "@/app/(shop)/actions";
import type { CartLine } from "@/server/orders";
import { useCart } from "./store";

/** Savatning serverdan olingan narxi va qoldig'i. null: hali yuklanmoqda */
export function useQuote(refreshKey = 0) {
  const items = useCart();
  const [lines, setLines] = useState<PricedLine[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    getCart(items).then(
      (next) => { if (current) { setLines(next); setFailed(false); } },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [items, refreshKey]);
  return { items, lines, failed };
}

export const sumLines = (lines: CartLine[]) => lines.reduce((sum, l) => sum + l.lineTotal, 0);
