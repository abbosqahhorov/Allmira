"use client";

import { useSearchParams } from "next/navigation";
import { Fragment, useState } from "react";
import { formatNumber } from "@/lib/format";
import { PREFS_COOKIE, writePrefs, type Prefs } from "@/lib/prefs";
import { ADULT_LABELS, CHILD_LABELS } from "@/lib/sizes";
import { GOOD_RATING, SORTS, type Facet, type Facets, type Filters } from "@/lib/filters";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { swatchStyle } from "./card";
import { usePath, useRouter, useT } from "./i18n";

function useParams() {
  const router = useRouter();
  const path = usePath();
  const current = useSearchParams();
  // Filtr o'zgarsa, ro'yxat boshidan boshlanadi
  const go = (next: URLSearchParams) => { next.delete("sahifa"); router.replace(`${path}${next.size ? `?${next}` : ""}`, { scroll: false }); };
  return {
    toggle(name: string, value: string) {
      const next = new URLSearchParams(current);
      const had = next.has(name, value);
      // Tayyor narx va yozilgan narx bir-birini almashtiradi
      if (name === "narx") for (const own of ["narx_dan", "narx_gacha"]) next.delete(own);
      if (had) next.delete(name, value);
      else next.append(name, value);
      go(next);
    },
    /** Bo'sh qiymat filtrni olib tashlaydi */
    set(values: Record<string, string>) {
      const next = new URLSearchParams(current);
      for (const [name, value] of Object.entries(values)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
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
  document.cookie = `${PREFS_COOKIE}=${writePrefs(prefs)}; path=/; max-age=31536000; ${window.self === window.top ? "samesite=lax" : "samesite=none; secure; partitioned"}`;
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

/** Uzun ro'yxatning boshi ko'rinadi, qolgani tugma bilan ochiladi. Tanlangani doim ko'rinadi */
const SHORT = 6;
function CheckList({ title, name, list, selected }: { title: string; name: string; list: Facet[]; selected: string[] }) {
  const t = useT();
  const { toggle } = useParams();
  const [all, setAll] = useState(false);
  if (list.length < 2 && !selected.length) return null;
  const rows = all || list.length <= SHORT + 1 ? list : list.filter((x, i) => i < SHORT || selected.includes(x.value));
  return (
    <fieldset>
      <legend>{title}</legend>
      {rows.map((x) => (
        <label key={x.value} className="check">
          <input type="checkbox" checked={selected.includes(x.value)} onChange={() => toggle(name, x.value)} /><span>{x.name}</span><em>{x.count}</em>
        </label>
      ))}
      {rows.length < list.length && <button type="button" className="link more" onClick={() => setAll(true)}>{t("Yana {n} ta", { n: list.length - rows.length })}</button>}
    </fieldset>
  );
}

/** Xaridor o'zi yozadigan narx oralig'i. Enter bosilsa yoki maydondan chiqilsa ishlaydi */
function PriceRange({ filters, range }: { filters: Filters; range: Facets["range"] }) {
  const t = useT();
  const { set } = useParams();
  const digits = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? "").replace(/\D/g, "").slice(0, 10);
  const apply = (form: HTMLFormElement) => {
    const [from, to] = [digits(form, "dan"), digits(form, "gacha")];
    if (from !== String(filters.priceFrom ?? "") || to !== String(filters.priceTo ?? "")) set({ narx_dan: from, narx_gacha: to, narx: "" });
  };
  const input = (name: string, label: string, value: number | null, hint?: number) => (
    <input
      name={name} inputMode="numeric" autoComplete="off" maxLength={14} aria-label={label} defaultValue={value === null ? "" : formatNumber(value)}
      placeholder={hint === undefined ? "" : formatNumber(hint)} onBlur={(e) => e.target.form && apply(e.target.form)}
    />
  );
  return (
    <form key={`${filters.priceFrom}-${filters.priceTo}`} className="price-range" onSubmit={(e) => { e.preventDefault(); apply(e.currentTarget); }}>
      {input("dan", t("Eng kam narx, so'm"), filters.priceFrom, range?.from)}<span aria-hidden>–</span>{input("gacha", t("Eng ko'p narx, so'm"), filters.priceTo, range?.to)}
      <button className="visually-hidden">{t("Ko'rsatish")}</button>
    </form>
  );
}

type ShownFacets = Omit<Facets, "prices"> & { prices: Facet[] };
type PanelProps = { facets: ShownFacets; filters: Filters; prefs: Prefs };

export function FilterPanel({ facets, filters, prefs }: PanelProps) {
  const t = useT();
  const { toggle, set } = useParams();
  const shown = (list: Facet[], selected: string[]) => list.filter((x) => x.count || selected.includes(x.value));
  const checks = (title: string, name: string, list: Facet[], selected: (string | number)[]) => {
    const own = selected.map(String), rows = shown(list, own);
    return <CheckList title={title} name={name} list={rows} selected={own} />;
  };
  const flip = (name: string, title: string, on: boolean, useful: boolean) => (useful || on) && (
    <label className="check"><span>{title}</span><input type="checkbox" role="switch" checked={on} onChange={() => toggle(name, "1")} /></label>
  );
  const colors = shown(facets.colors, filters.colors.map(String));
  const discounts = shown(facets.discounts, [String(filters.discount)]);
  const { switches } = facets;
  const flips = [
    flip("bor", t("Faqat sotuvda bori"), filters.inStock, switches.stock), flip("yangilar", t("Yangi kelganlar"), filters.newOnly, switches.fresh),
    flip("baho", t("Bahosi {n} va undan yuqori", { n: GOOD_RATING }), filters.goodOnly, switches.rating),
  ].filter(Boolean);
  return (
    <>
      <MineSwitch on={filters.mine !== null} prefs={prefs} />
      {facets.options.map((o) => ({ ...o, list: shown(o.list, filters.sizes.map(String)) })).map(({ name, list }) => list.length > 0 && (
        <fieldset key={name}>
          <legend>{name}</legend>
          <div className="chips">
            {list.map((s) => <label key={s.value} className="chip"><input type="checkbox" checked={filters.sizes.includes(Number(s.value))} onChange={() => toggle("razmer", s.value)} />{s.name}</label>)}
          </div>
        </fieldset>
      ))}
      {checks(t("Kim uchun"), "bolim", facets.departments, filters.departments)}
      {checks(t("Turi"), "tur", facets.types, filters.types)}
      <fieldset>
        <legend>{t("Narxi, so'm")}</legend>
        <PriceRange filters={filters} range={facets.range} />
        {(facets.prices.length > 1 || filters.prices.length > 0) && facets.prices.map((x) => (
          <label key={x.value} className="check"><input type="checkbox" checked={filters.prices.includes(x.value)} onChange={() => toggle("narx", x.value)} /><span>{x.name}</span><em>{x.count}</em></label>
        ))}
      </fieldset>
      {(switches.sale || filters.saleOnly || discounts.length > 0) && (
        <fieldset>
          <legend>{t("Chegirma")}</legend>
          {flip("chegirma", t("Faqat chegirma"), filters.saleOnly, switches.sale)}
          <div className="chips">
            {discounts.map((d) => (
              <label key={d.value} className="chip" title={t("{n}% va undan ko'p", { n: d.value })}>
                <input type="checkbox" aria-label={t("{n}% va undan ko'p", { n: d.value })} checked={String(filters.discount) === d.value} onChange={() => set({ foiz: String(filters.discount) === d.value ? "" : d.value })} />{d.name}+
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {colors.length > 0 && (
        <fieldset>
          <legend>{t("Rangi")}</legend>
          <div className="color-chips">
            {colors.map((c) => (
              <label key={c.value} className="chip" style={swatchStyle(c.swatch)} title={c.name}>
                <input type="checkbox" checked={filters.colors.includes(Number(c.value))} aria-label={c.name} onChange={() => toggle("rang", c.value)} />
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {checks(t("Brend"), "brend", facets.brands, filters.brands)}
      {facets.facts.map((g) => <Fragment key={g.name}>{checks(g.name, "xususiyat", g.list, filters.facts.filter((x) => g.list.some((y) => y.value === x)))}</Fragment>)}
      {checks(t("To'plamlar"), "toplam", facets.collections, filters.collections)}
      {checks(t("Qaysi do'konda bor"), "dokon", facets.stores, filters.stores)}
      {flips.length > 0 && <fieldset>{flips.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</fieldset>}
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
  const { toggle, set, clear } = useParams();
  const named = (param: string, list: Facet[], selected: (string | number)[]) =>
    selected.map(String).flatMap((value) => { const f = list.find((x) => x.value === value); return f ? [{ param, value, name: f.name }] : []; });
  const on = (yes: boolean, param: string, value: string, name: string) => (yes ? [{ param, value, name }] : []);
  const { priceFrom: from, priceTo: to } = filters;
  const range = from !== null && to !== null ? t("{from} – {to} so'm", { from: formatNumber(from), to: formatNumber(to) })
    : from !== null ? t("{som}dan", { som: t.som(from) }) : to !== null ? t("{som}gacha", { som: t.som(to) }) : null;
  const active = [
    ...on(filters.mine !== null, "mening", "1", t("Mening razmerim")),
    ...named("razmer", facets.options.flatMap((o) => o.list), filters.sizes), ...named("tur", facets.types, filters.types), ...named("narx", facets.prices, filters.prices),
    ...named("rang", facets.colors, filters.colors), ...named("toplam", facets.collections, filters.collections),
    ...named("xususiyat", facets.facts.flatMap((g) => g.list), filters.facts),
    ...named("bolim", facets.departments, filters.departments), ...named("brend", facets.brands, filters.brands), ...named("dokon", facets.stores, filters.stores),
    ...on(filters.saleOnly, "chegirma", "1", t("Faqat chegirma")),
    ...on(filters.discount !== null, "foiz", String(filters.discount), t("{n}% va undan ko'p", { n: filters.discount ?? 0 })),
    ...on(filters.inStock, "bor", "1", t("Faqat sotuvda bori")), ...on(filters.newOnly, "yangilar", "1", t("Yangi kelganlar")),
    ...on(filters.goodOnly, "baho", "1", t("Bahosi {n} va undan yuqori", { n: GOOD_RATING })),
  ];
  if (!active.length && !range) return null;
  return (
    <div className="active-filters">
      {active.map((f) => <button key={f.param + f.value} type="button" aria-label={t("{name}, olib tashlash", { name: f.name })} onClick={() => toggle(f.param, f.value)}>{f.name} <Icon name="close" /></button>)}
      {range && <button type="button" aria-label={t("{name}, olib tashlash", { name: range })} onClick={() => set({ narx_dan: "", narx_gacha: "" })}>{range} <Icon name="close" /></button>}
      <button type="button" className="clear" onClick={clear}>{t("Hammasini tozalash")}</button>
    </div>
  );
}

/** "Bugun do'kondan olaman": tanlangan do'konda hozir turgan tovarlargina qoladi. Do'kon yopilishiga yaqin "ertaga" deb yoziladi */
export function PickupSelect({ stores, selected, today }: { stores: Facet[]; selected: number[]; today: boolean }) {
  const t = useT();
  const { set } = useParams();
  const own = stores.find((s) => s.value === String(selected[0]));
  return (
    <label className={own ? "pickup on" : "pickup"}>
      <Icon name="store" />
      <select aria-label={t("Do'kondan olib ketish")} value={own?.value ?? ""} onChange={(e) => set({ dokon: e.target.value })}>
        <option value="">{own ? t("Hamma tovarlar") : today ? t("Bugun do'kondan olaman") : t("Ertaga do'kondan olaman")}</option>
        {stores.filter((s) => s.count || s === own).map((s) => <option key={s.value} value={s.value}>{own ? (today ? t("Bugun: {name}", { name: s.name }) : t("Ertaga: {name}", { name: s.name })) : `${s.name} (${s.count})`}</option>)}
      </select>
    </label>
  );
}

export function ClearFilters() {
  const t = useT();
  const { clear } = useParams();
  return <button type="button" className="button" onClick={clear}>{t("Filtrlarni tozalash")}</button>;
}

export function SortSelect({ value, ranked = false }: { value: string; ranked?: boolean }) {
  const t = useT();
  const { set } = useParams();
  return (
    <label className="sort">
      <span>{t("Saralash")}</span>
      <select value={value} onChange={(e) => set({ saralash: e.target.value })}>
        {Object.entries(SORTS).map(([id, name]) => <option key={id} value={id}>{t(ranked && id === "yangi" ? "Eng mosi oldin" : name)}</option>)}
      </select>
    </label>
  );
}
