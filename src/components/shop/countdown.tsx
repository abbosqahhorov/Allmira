"use client";

import { useEffect, useState } from "react";
import { useT } from "./i18n";

const two = (n: number) => String(n).padStart(2, "0");

/** Chegirma tugashiga qolgan vaqt. Sahifa ochilgach hisoblanadi: serverdagi soniya eskirgan bo'ladi */
export function Countdown({ until }: { until: string }) {
  const t = useT();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.floor((Date.parse(until) - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [until]);
  const s = left ?? 0;
  const days = Math.floor(s / 86_400);
  return (
    <span className="countdown" role="timer" aria-label={t("Chegirma tugashiga qolgan vaqt")} style={left === null ? { visibility: "hidden" } : undefined}>
      {days > 0 && <em>{t("{n} kun", { n: days })}</em>}
      <b>{two(Math.floor(s / 3600) % 24)}</b>:<b>{two(Math.floor(s / 60) % 60)}</b>{days === 0 && <>:<b>{two(s % 60)}</b></>}
    </span>
  );
}
