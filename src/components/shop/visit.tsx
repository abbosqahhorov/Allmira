"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { inTelegram } from "./telegram";
import { tell } from "./tell";

/** Har ochilgan sahifani bir marta aytadi. Cookie qo'yilmaydi */
export function Visit() {
  const path = usePathname();
  useEffect(() => {
    // Darhol o'tib ketilgan sahifa sanalmaydi, tashrif sahifa ochilishini ham sekinlatmaydi
    const timer = setTimeout(() => tell({ path: window.location.pathname, from: inTelegram() ? "https://mini.t.me/" : document.referrer }), 1000);
    return () => clearTimeout(timer);
  }, [path]);
  return null;
}

/** Nima qidirilgani va topilgan-topilmagani. Sahifa hisobidan keyin yuboriladi */
export function Searched({ query, found }: { query: string; found: boolean }) {
  useEffect(() => {
    if (!query) return;
    const timer = setTimeout(() => tell({ query, found }), 2500);
    return () => clearTimeout(timer);
  }, [query, found]);
  return null;
}
