"use client";

import { useState, useTransition } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { changeHome } from "@/app/boshqaruv/site-actions";
import { sectionDefinition, type HomeSection } from "@/lib/page-texts";
import { Icon } from "../icon";

/** Bosh sahifa qismlari: tartibi, ko'rinishi va sarlavhalari */
export function HomeEditor({ saved }: { saved: HomeSection[] }) {
  const [rows, setRows] = useState(saved);
  const [result, setResult] = useState<FormResult>(null);
  const [pending, start] = useTransition();
  const change = (next: HomeSection[]) => { setRows(next); setResult(null); };
  const set = (id: string, patch: Partial<HomeSection>) => change(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const move = (i: number, step: number) => { const next = [...rows]; [next[i], next[i + step]] = [next[i + step]!, next[i]!]; change(next); };
  return (
    <div className="stack">
      <ol className="sortable">
        {rows.map((r, i) => {
          const own = sectionDefinition(r.id);
          return (
            <li key={r.id} className={r.show ? undefined : "off"}>
              <div className="sort-line">
                <label className="check"><input type="checkbox" checked={r.show} onChange={(e) => set(r.id, { show: e.target.checked })} /> <b>{own.name}</b></label>
                <Movers name={own.name} first={i === 0} last={i === rows.length - 1} onMove={(step) => move(i, step)} />
              </div>
              {r.show && own.title && (
                <div className="two">
                  <label className="field"><span>Sarlavhasi</span><input value={r.title} maxLength={80} onChange={(e) => set(r.id, { title: e.target.value })} /></label>
                  {own.subtitle !== undefined && <label className="field"><span>Ostidagi izoh</span><input value={r.subtitle} maxLength={160} onChange={(e) => set(r.id, { subtitle: e.target.value })} /></label>}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="buttons"><button type="button" className="button" disabled={pending} onClick={() => start(async () => setResult(await changeHome(rows)))}>Saqlash</button></div>
      {result?.error && <p className="notice bad" role="alert">{result.error}</p>}
      {result?.ok && <p className="notice good" role="status">{result.ok}</p>}
    </div>
  );
}

export const Movers = ({ name, first, last, onMove }: { name: string; first: boolean; last: boolean; onMove: (step: -1 | 1) => void }) => (
  <span className="movers">
    <button type="button" disabled={first} aria-label={`${name}, tepaga`} onClick={() => onMove(-1)}><Icon name="up" /></button>
    <button type="button" disabled={last} aria-label={`${name}, pastga`} onClick={() => onMove(1)}><Icon name="down" /></button>
  </span>
);
