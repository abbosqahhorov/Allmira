"use client";

import { useState } from "react";
import { sizeFor, WOMEN_SIZES, type SizeGroup } from "@/lib/sizes";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import type { SizeOption } from "./buttons";
import { useT } from "./i18n";

export function SizeFinder({ group, options, onPick }: { group: SizeGroup; options: SizeOption[]; onPick?: (id: number) => void }) {
  const t = useT();
  const labels = options.map((o) => o.label);
  const numbers = labels.map(Number);
  const range = group === "adult" ? { min: 84, max: 106, start: 90 } : { min: Math.min(...numbers) - 6, max: Math.max(...numbers), start: numbers[1] ?? numbers[0]! };
  const [open, setOpen] = useState(false);
  const [cm, setCm] = useState(range.start);
  const size = sizeFor(group, cm, labels);
  const option = options.find((o) => o.label === size);
  return (
    <>
      <button type="button" className="link" onClick={() => setOpen(true)}><Icon name="ruler" /> {t("Razmerimni topish")}</button>
      {open && (
        <Dialog title={t("Razmerni topish")} className="size-dialog" onClose={() => setOpen(false)}>
          <label className="size-range">
            <span>{group === "adult" ? t("Ko'krak aylanasi") : t("Bolaning bo'yi")}: <b>{t("{cm} sm", { cm })}</b></span>
            <input type="range" min={range.min} max={range.max} value={cm} onChange={(e) => setCm(Number(e.target.value))} />
          </label>
          <div className="size-answer" role="status">
            {size ? <p>{t.rich(onPick && (!option || option.available <= 0) ? "Sizga {size} razmer mos, lekin hozir tugagan" : "Sizga {size} razmer mos", { size: <b key="size">{size}</b> })}</p> : <p>{t("Bunday razmer yo'q")}</p>}
            {onPick && option && option.available > 0 && <button type="button" className="button wide" onClick={() => { onPick(option.id); setOpen(false); }}>{t("{size} razmerni tanlash", { size: size! })}</button>}
          </div>
          {group === "adult" ? (
            <table className="size-table">
              <thead><tr><th>{t("Razmer")}</th><th>{t("Ko'krak")}</th><th>{t("Bel")}</th><th>{t("Son")}</th></tr></thead>
              <tbody>{WOMEN_SIZES.map((s) => <tr key={s.size}><th>{s.size}</th><td>{s.chest}</td><td>{s.waist}</td><td>{s.hips}</td></tr>)}</tbody>
            </table>
          ) : <p className="muted">{t("Bola razmeri bo'yiga teng: 116 razmer 116 sm gacha bo'lgan bolaga.")}</p>}
          {group === "adult" && <p className="muted">{t("O'lchamlar santimetrda.")}</p>}
        </Dialog>
      )}
    </>
  );
}
