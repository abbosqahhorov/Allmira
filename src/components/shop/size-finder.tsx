"use client";

import { useState } from "react";
import { sizeFor, WOMEN_SIZES, type SizeGroup } from "@/lib/sizes";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import type { SizeOption } from "./buttons";

export function SizeFinder({ group, options, onPick }: { group: SizeGroup; options: SizeOption[]; onPick?: (id: number) => void }) {
  const labels = options.map((o) => o.label);
  const numbers = labels.map(Number);
  const range = group === "adult" ? { min: 84, max: 106, start: 90 } : { min: Math.min(...numbers) - 6, max: Math.max(...numbers), start: numbers[1] ?? numbers[0]! };
  const [open, setOpen] = useState(false);
  const [cm, setCm] = useState(range.start);
  const size = sizeFor(group, cm, labels);
  const option = options.find((o) => o.label === size);
  return (
    <>
      <button type="button" className="link" onClick={() => setOpen(true)}><Icon name="ruler" /> Razmerimni topish</button>
      {open && (
        <Dialog title="Razmerni topish" className="size-dialog" onClose={() => setOpen(false)}>
          <label className="size-range">
            <span>{group === "adult" ? "Ko'krak aylanasi" : "Bolaning bo'yi"}: <b>{cm} sm</b></span>
            <input type="range" min={range.min} max={range.max} value={cm} onChange={(e) => setCm(Number(e.target.value))} />
          </label>
          <div className="size-answer" role="status">
            {size ? <p>Sizga <b>{size}</b> razmer mos{onPick && (!option || option.available <= 0) && ", lekin hozir tugagan"}</p> : <p>Bunday razmer yo'q</p>}
            {onPick && option && option.available > 0 && <button type="button" className="button wide" onClick={() => { onPick(option.id); setOpen(false); }}>{size} razmerni tanlash</button>}
          </div>
          {group === "adult" ? (
            <table className="size-table">
              <thead><tr><th>Razmer</th><th>Ko'krak</th><th>Bel</th><th>Son</th></tr></thead>
              <tbody>{WOMEN_SIZES.map((s) => <tr key={s.size}><th>{s.size}</th><td>{s.chest}</td><td>{s.waist}</td><td>{s.hips}</td></tr>)}</tbody>
            </table>
          ) : <p className="muted">Bola razmeri bo'yiga teng: 116 razmer 116 sm gacha bo'lgan bolaga.</p>}
          {group === "adult" && <p className="muted">O'lchamlar santimetrda.</p>}
        </Dialog>
      )}
    </>
  );
}
