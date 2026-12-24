"use client";

import { useSearchParams } from "next/navigation";
import { Fragment, useState } from "react";
import { PREFS_COOKIE, writePrefs, type Prefs } from "@/lib/prefs";
import { ADULT_LABELS, CHILD_LABELS } from "@/lib/sizes";
import { SORTS, type Facet, type Facets, type Filters } from "@/lib/filters";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { swatchStyle } from "./card";
import { usePath, useRouter, useT } from "./i18n";

function useParams() {
  const router = useRouter();
  const path = usePath();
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

/** Hudud va razmerlar cookie'da turadi, shunda narx va filtr serverda ham to'g'ri chiqadi */
export function storePrefs(prefs: Prefs) {
  document.cookie = `${PREFS_COOKIE}=${writePrefs(prefs)}; path=/; max-age=31536000; samesite=lax`;
}

/** O'zining va bolasining razmerini tanlash. Belgilangan razmer qayta bosilsa, olib tashlanadi */
export function MySizes({ prefs, onChange }: { prefs: Prefs; onChange: (prefs: Prefs) => void }) {
  const t = useT();
  const row = (title: string, key: "adult" | "child", labels: string[]) => (
    <div>
      <h3>{title}</h3>
      <div className="chips">
        {labels.map((l) => (
          <button key={l} type="button" className="chip" aria-pressed={prefs[key] === l} onClick={() => onChange({ ...prefs, [key]: prefs[key] === l ? "" : l })}>{l}</button>
        ))}
      </div>
    </div>
  );
  return <div className="my-sizes">{row(t("O'zimga"), "adult", ADULT_LABELS)}{row(t("Bolamga"), "child", CHILD_LABELS)}</div>;
}

function MineSwitch({ on, prefs }: { on: boolean; prefs: Prefs }) {
  const t = useT();
  const router = useRouter();
  const { toggle } = useParams();
  const [draft, setDraft] = useState<Prefs | null>(null);
  const saved = [prefs.adult, prefs.child && t("bolaga {child}", { child: prefs.child })].filter(Boolean).join(", ");
  return (
    <fieldset className="mine">
      <label className="check"><span><b>{t("Faqat mening razmerim")}</b></span><input type="checkbox" role="switch" checked={on} onChange={() => (saved ? toggle("mening", "1") : setDraft(prefs))} /></label>
      <p>{saved || t("Hali belgilanmagan")} <button type="button" className="link" onClick={() => setDraft(prefs)}>{saved ? t("O'zgartirish") : t("Belgilash")}</button></p>
      {draft && (
        <Dialog title={t("Mening razmerlarim")} className="size-dialog" onClose={() => setDraft(null)}>
          <p className="muted">{t("Bir marta belgilang, katalogda faqat sizga mos tovarlar chiqadi.")}</p>
          <MySizes prefs={draft} onChange={setDraft} />
          <button
            type="button" className="button wide"
            onClick={() => {
              storePrefs(draft);
              setDraft(null);
              if (Boolean(draft.adult || draft.child) !== on) toggle("mening", "1");
              router.refresh();
            }}
          >
            {t("Mos tovarlarni ko'rish")}
          </button>
        </Dialog>
      )}
    </fieldset>
  );
}

type ShownFacets = Omit<Facets, "prices"> & { prices: Facet[] };
type PanelProps = { facets: ShownFacets; filters: Filters; prefs: Prefs };

export function FilterPanel({ facets, filters, prefs }: PanelProps) {
  const t = useT();
  const { toggle } = useParams();
  const box = (name: string, value: string, checked: boolean, label?: string) => (
    <input type="checkbox" checked={checked} aria-label={label} onChange={() => toggle(name, value)} />
  );
  const shown = (list: Facet[], selected: string[]) => list.filter((x) => x.count || selected.includes(x.value));
  const colors = shown(facets.colors, filters.colors.map(String));
  const checks = (title: string, name: string, list: Facet[], selected: string[]) => (list.length > 1 || selected.length > 0) && (
    <fieldset>
      <legend>{title}</legend>
      {list.map((x) => <label key={x.value} className="check">{box(name, x.value, selected.includes(x.value))}<span>{x.name}</span><em>{x.count}</em></label>)}
    </fieldset>
  );
  return (
    <>
      <MineSwitch on={filters.mine !== null} prefs={prefs} />
      {facets.options.map((o) => ({ ...o, list: shown(o.list, filters.sizes.map(String)) })).map(({ name, list }) => list.length > 0 && (
        <fieldset key={name}>
          <legend>{name}</legend>
          <div className="chips">
            {list.map((s) => <label key={s.value} className="chip">{box("razmer", s.value, filters.sizes.includes(Number(s.value)))}{s.name}</label>)}
          </div>
        </fieldset>
      ))}
      {checks(t("Turi"), "tur", facets.types, filters.types)}
      {checks(t("Narxi"), "narx", facets.prices, filters.prices)}
      {colors.length > 0 && (
        <fieldset>
          <legend>{t("Rangi")}</legend>
          <div className="color-chips">
            {colors.map((c) => (
              <label key={c.value} className="chip" style={swatchStyle(c.swatch)} title={c.name}>
                {box("rang", c.value, filters.colors.includes(Number(c.value)), c.name)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {facets.facts.map((g) => <Fragment key={g.name}>{checks(g.name, "xususiyat", shown(g.list, filters.facts), filters.facts.filter((x) => g.list.some((y) => y.value === x)))}</Fragment>)}
      {checks(t("Qayerga"), "toplam", facets.collections, filters.collections.map(String))}
      {(facets.hasSale || filters.saleOnly) && (
        <fieldset>
          <label className="check"><span><b>{t("Faqat chegirma")}</b></span><input type="checkbox" role="switch" checked={filters.saleOnly} onChange={() => toggle("chegirma", "1")} /></label>
        </fieldset>
      )}
    </>
  );
}

export function FilterButton({ count, total, ...panel }: PanelProps & { count: number; total: number }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { clear } = useParams();
  return (
    <>
      <button type="button" className="button soft filter-open" onClick={() => setOpen(true)}><Icon name="filter" /> {t("Filtr")}{count > 0 && ` (${count})`}</button>
      {open && (
        <Dialog title={t("Filtr")} className="filter-dialog" onClose={() => setOpen(false)}>
          <div className="filters"><FilterPanel {...panel} /></div>
          <footer>
            <button type="button" className="button soft" onClick={clear}>{t("Tozalash")}</button>
            <button type="button" className="button" onClick={() => setOpen(false)}>{t("{n} ta tovarni ko'rish", { n: total })}</button>
          </footer>
        </Dialog>
      )}
    </>
  );
}

/** Tanlangan filtrlar: bosilsa olib tashlanadi */
export function ActiveFilters({ facets, filters }: Omit<PanelProps, "prefs">) {
  const t = useT();
  const { toggle, clear } = useParams();
  const named = (param: string, list: Facet[], selected: (string | number)[]) =>
    selected.map(String).flatMap((value) => { const f = list.find((x) => x.value === value); return f ? [{ param, value, name: f.name }] : []; });
  const active = [
    ...(filters.mine ? [{ param: "mening", value: "1", name: t("Mening razmerim") }] : []),
    ...named("razmer", facets.options.flatMap((o) => o.list), filters.sizes), ...named("tur", facets.types, filters.types), ...named("narx", facets.prices, filters.prices),
    ...named("rang", facets.colors, filters.colors), ...named("toplam", facets.collections, filters.collections),
    ...named("xususiyat", facets.facts.flatMap((g) => g.list), filters.facts),
    ...(filters.saleOnly ? [{ param: "chegirma", value: "1", name: t("Faqat chegirma") }] : []),
  ];
  if (!active.length) return null;
  return (
    <div className="active-filters">
      {active.map((f) => <button key={f.param + f.value} type="button" aria-label={t("{name}, olib tashlash", { name: f.name })} onClick={() => toggle(f.param, f.value)}>{f.name} <Icon name="close" /></button>)}
      <button type="button" className="clear" onClick={clear}>{t("Hammasini tozalash")}</button>
    </div>
  );
}

export function ClearFilters() {
  const t = useT();
  const { clear } = useParams();
  return <button type="button" className="button" onClick={clear}>{t("Filtrlarni tozalash")}</button>;
}

export function SortSelect({ value }: { value: string }) {
  const t = useT();
  const { set } = useParams();
  return (
    <label className="sort">
      <span>{t("Saralash")}</span>
      <select value={value} onChange={(e) => set("saralash", e.target.value)}>
        {Object.entries(SORTS).map(([id, name]) => <option key={id} value={id}>{t(name)}</option>)}
      </select>
    </label>
  );
}
