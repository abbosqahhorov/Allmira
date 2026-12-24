"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../icon";
import { useT } from "./i18n";

/** Yonga siljiydigan qator. Strelkalar faqat siljitish mumkin bo'lgan tomonda chiqadi */
export function Rail({ label, children }: { label: string; children: ReactNode }) {
  const t = useT();
  const track = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const measure = () => {
    const el = track.current;
    if (el) setMore({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track.current!);
    return () => observer.disconnect();
  }, [children]);
  const move = (step: number) => track.current!.scrollBy({ left: step * track.current!.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className="rail-box">
      <div className="rail" ref={track} tabIndex={0} role="group" aria-label={label} onScroll={measure}>{children}</div>
      {more.left && <button type="button" className="rail-arrow left" aria-label={t("Oldingilari")} onClick={() => move(-1)}><Icon name="left" /></button>}
      {more.right && <button type="button" className="rail-arrow right" aria-label={t("Keyingilari")} onClick={() => move(1)}><Icon name="right" /></button>}
    </div>
  );
}
