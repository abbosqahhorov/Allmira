"use client";

import { useEffect } from "react";
import { keepCart } from "@/app/(shop)/actions";
import { useCart } from "./store";

/** Kirgan xaridorning savatini serverga yozib turadi, savatda qolgan tovar eslatilishi uchun. Faqat o'zgarganda */
let sent = "";
export function CartKeeper() {
  const items = useCart();
  useEffect(() => {
    const now = JSON.stringify(items);
    if (now === sent) return;
    const timer = setTimeout(() => { sent = now; keepCart(items).catch(() => { sent = ""; }); }, 4000);
    return () => clearTimeout(timer);
  }, [items]);
  return null;
}
