"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { SORTS, type Facet, type Facets, type Filters } from "@/lib/filters";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { swatchStyle } from "./card";

function useParams() {
  const router = useRouter();
  const path = usePathname();
  const current = useSearchParams();
  const go = (next: URLSearchParams) => router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false });
  return {
    toggle(name: string, value: string) {
      const next = new URLSearchParams(current);
      const had = next.has(name, value);
      if (had) next.delete(name, value);
      else next.append(name, value);
      go(next);
    },
    set(name: string, value: string) {
      const next = new URLSearchParams(current);
      next.set(name, value);
      go(next);
    },
    clear() {
      const q = current.get("q");
      go(new URLSearchParams(q ? { q } : {}));
    },
  };
}

type PanelProps = { facets: Facets; filters: Filters };

export function FilterPanel({ facets, filters }: PanelProps) {
  const { toggle } = useParams();
  const box = (name: string, value: string, checked: boolean, label?: string) => (
    <input type="checkbox" checked={checked} aria-label={label} onChange={() => toggle(name, value)} />
  );
  const shown = (list: Facet[], selected: string[]) => list.filter((x) => x.count || selected.includes(x.value));
  const sizes = shown(facets.sizes, filters.sizes.map(String));
  const colors = shown(facets.colors, filters.colors.map(String));
  return (
    <>
      {sizes.length > 0 && (
        <fieldset>
          <legend>Razmer</legend>
          <div className="chips">
            {sizes.map((s) => <label key={s.value} className="chip">{box("razmer", s.value, filters.sizes.includes(Number(s.value)))}{s.name}</label>)}
          </div>
        </fieldset>
      )}
      {facets.prices.length > 0 && (
        <fieldset>
          <legend>Narxi</legend>
          {facets.prices.map((p) => (
            <label key={p.value} className="check">{box("narx", p.value, filters.prices.includes(p.value))}<span>{p.name}</span><em>{p.count}</em></label>
          ))}
        </fieldset>
      )}
      {colors.length > 0 && (
        <fieldset>
          <legend>Rangi</legend>
          <div className="color-chips">
            {colors.map((c) => (
              <label key={c.value} className="chip" style={swatchStyle(c.swatch)} title={c.name}>
                {box("rang", c.value, filters.colors.includes(Number(c.value)), c.name)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {facets.hasSale && (
        <fieldset><label className="check">{box("chegirma", "1", filters.saleOnly)}<span>Faqat chegirma</span></label></fieldset>
      )}
    </>
  );
}

export function FilterButton({ count, total, ...panel }: PanelProps & { count: number; total: number }) {
  const [open, setOpen] = useState(false);
  const { clear } = useParams();
  return (
    <>
      <button type="button" className="button soft filter-open" onClick={() => setOpen(true)}><Icon name="filter" /> Filtr{count > 0 && ` (${count})`}</button>
      {count > 0 && <button type="button" className="link" onClick={clear}>Tozalash</button>}
      {open && (
        <Dialog title="Filtr" className="filter-dialog" onClose={() => setOpen(false)}>
          <div className="filters"><FilterPanel {...panel} /></div>
          <footer><button type="button" className="button wide" onClick={() => setOpen(false)}>{total} ta tovarni ko'rish</button></footer>
        </Dialog>
      )}
    </>
  );
}

export function SortSelect({ value }: { value: string }) {
  const { set } = useParams();
  return (
    <label className="sort">
      <span className="visually-hidden">Saralash</span>
      <select value={value} onChange={(e) => set("saralash", e.target.value)}>
        {Object.entries(SORTS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );
}
