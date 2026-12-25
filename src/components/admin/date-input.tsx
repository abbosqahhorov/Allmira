"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { addDays, tashkentDay } from "@/lib/format";
import { Icon } from "../icon";
import { useT } from "./i18n";

const MONTHS = {
  uz: ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"],
  ru: ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const WEEK = { uz: ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"], ru: ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"], en: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] };
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** Oy ichidagi kunlar, dushanbadan boshlab bo'sh kataklar bilan */
function daysOf(month: string) {
  const first = new Date(`${month}-01T00:00:00Z`), count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return [...Array.from({ length: (first.getUTCDay() + 6) % 7 }, () => null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
}
const shift = (month: string, by: number) => { const d = new Date(`${month}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + by); return d.toISOString().slice(0, 7); };

/**
 * Kun tanlash. Brauzerning o'z taqvimi xodim tilida chiqmaydi, shu sababli o'zimizniki.
 * Formaga "2026-12-25" ko'rinishida, `time` bilan "2026-12-25T18:00" ko'rinishida ketadi.
 */
export function DateInput({ name, defaultValue = "", value, onChange, min, max, required, time }: {
  name?: string; defaultValue?: string; value?: string; onChange?: (value: string) => void; min?: string; max?: string; required?: boolean; time?: boolean;
}) {
  const t = useT();
  const today = tashkentDay();
  const [own, setOwn] = useState(defaultValue);
  const [clock, setClock] = useState("18:00");
  const day = value ?? own;
  const [month, setMonth] = useState((day || today).slice(0, 7));
  const button = useRef<HTMLButtonElement>(null), popup = useRef<HTMLDivElement>(null);
  const off = (d: string) => Boolean((min && d < min) || (max && d > max));

  useEffect(() => {
    const form = button.current!.form, reset = () => setOwn(defaultValue);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue]);

  const open = () => {
    setMonth((day || (off(today) ? min ?? max! : today)).slice(0, 7));
    const box = popup.current!, at = button.current!.getBoundingClientRect();
    box.showPopover();
    const { offsetWidth: w, offsetHeight: h } = box;
    // Pastda joy bo'lmasa tepaga ochiladi, ekrandan chiqib ketmaydi
    const top = at.bottom + 6 + h > innerHeight && at.top > h + 6 ? at.top - h - 6 : Math.min(at.bottom + 6, innerHeight - h - 8);
    box.style.top = `${Math.max(8, top)}px`;
    box.style.left = `${Math.max(8, Math.min(at.left, innerWidth - w - 8))}px`;
    requestAnimationFrame(() => (box.querySelector<HTMLElement>('[aria-pressed="true"], [aria-current="date"]:not(:disabled)') ?? box).focus());
  };
  const pick = (d: string) => { if (value === undefined) setOwn(d); onChange?.(d); popup.current!.hidePopover(); button.current!.focus(); };
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    const step = STEPS[e.key], from = (e.target as HTMLElement).dataset.day;
    if (!step || !from) return;
    e.preventDefault();
    const next = addDays(from, step);
    if (off(next)) return;
    setMonth(next.slice(0, 7));
    requestAnimationFrame(() => popup.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus());
  };
  const [year, index] = month.split("-").map(Number);
  return (
    <span className="date-input">
      <button ref={button} type="button" aria-haspopup="dialog" className={day ? undefined : "empty-date"} onClick={open}>
        <Icon name="calendar" /><span>{day ? `${t.day(day)}${day.slice(0, 4) === today.slice(0, 4) ? "" : `, ${day.slice(0, 4)}`}` : t("Kunni tanlang")}</span>
      </button>
      {time && day && <select aria-label={t("Soati")} value={clock} onChange={(e) => setClock(e.target.value)}>{TIMES.map((x) => <option key={x}>{x}</option>)}</select>}
      {name && <input type="hidden" name={name} value={day && time ? `${day}T${clock}` : day} />}
      {/* Yorliq ichida turgani uchun bosish tugmaga o'tib, oynani qayta ochmasin */}
      <div ref={popup} popover="auto" tabIndex={-1} role="dialog" aria-label={t("Kunni tanlang")} className="calendar" onClick={(e) => e.preventDefault()} onKeyDown={onKey}>
        <div className="calendar-head">
          <button type="button" aria-label={t("Oldingi oy")} disabled={Boolean(min && month <= min.slice(0, 7))} onClick={() => setMonth(shift(month, -1))}><Icon name="left" /></button>
          <b aria-live="polite">{MONTHS[t.lang][index! - 1]} {year}</b>
          <button type="button" aria-label={t("Keyingi oy")} disabled={Boolean(max && month >= max.slice(0, 7))} onClick={() => setMonth(shift(month, 1))}><Icon name="right" /></button>
        </div>
        <div className="calendar-days">
          {WEEK[t.lang].map((w) => <small key={w}>{w}</small>)}
          {daysOf(month).map((d, i) => d ? <button key={d} type="button" data-day={d} disabled={off(d)} aria-pressed={d === day} aria-current={d === today ? "date" : undefined} aria-label={t.day(d)} onClick={() => pick(d)}>{Number(d.slice(8))}</button> : <span key={`b${i}`} />)}
        </div>
        <div className="calendar-foot">
          <button type="button" className="link" disabled={off(today)} onClick={() => pick(today)}>{t("Bugun")}</button>
          {!required && day && <button type="button" className="link danger" onClick={() => pick("")}>{t("Tozalash")}</button>}
        </div>
      </div>
    </span>
  );
}
