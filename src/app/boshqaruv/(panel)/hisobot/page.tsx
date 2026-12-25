import Link from "next/link";
import { DateInput } from "@/components/admin/date-input";
import { Bars, Compared, DayBars, ReportTable } from "@/components/admin/charts";
import { formatMillion, ORDER_SOURCE, tashkentDay } from "@/lib/format";
import { REGION_NAMES } from "@/lib/regions";
import { sectionFor, daysIn, PRESETS, previous, readPeriod, SECTIONS, type SectionId } from "@/server/analytics";
import { names, PICKUP, PICKUP_NAME, readFilter, SELF, SELF_NAME, SORTS } from "@/server/breakdown";
import type { DaySales } from "@/server/reports";
import { can } from "@/server/actor";
import { requireRight } from "@/server/session";
import { getT, type StaffT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Hisobot") });

type Query = Record<string, string | undefined>;
/** Shundan uzun davr oylab ko'rsatiladi, kunlik ustunlar juda ingichka bo'lib qoladi */
const DAILY = 62;

export default async function ReportPage({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await getT();
  const actor = await requireRight("hisobot");
  const query = await searchParams;
  const { period, preset } = readPeriod(query);
  const section: SectionId = query.bolim && Object.hasOwn(SECTIONS, query.bolim) ? (query.bolim as SectionId) : "savdo";
  const list = section === "qayerda" ? await names() : null, filter = list ? readFilter(query, list) : undefined;
  const { kpis, days, tables } = await sectionFor(actor, section, period, filter);
  const profit = can(actor, "tannarx");
  const when: Record<string, string> = preset ? { kun: String(preset) } : { dan: period.from, gacha: period.to };
  const to = (over: Record<string, string>) => `?${new URLSearchParams({ ...when, bolim: section, ...over })}`;
  // Davr yoki Excel tanlansa ham filtr qoladi
  const kept = filter ? Object.fromEntries(Object.entries(filter).flatMap(([k, v]) => (v === undefined ? [] : [[k, String(v)]]))) : {};
  const before = previous(period);
  return (
    <>
      <div className="page-head">
        <h1>{t("Hisobot")}</h1>
        {can(actor, "eksport") && <div className="buttons">
          <a className="button soft" href={`/boshqaruv/eksport/hisobot${to(kept)}`} download>{t("Excel'ga olish")}</a>
          <a className="button soft" href={`/boshqaruv/eksport/hisobot${to({ bolim: "hammasi" })}`} download>{t("Hammasini Excel'ga olish")}</a>
        </div>}
      </div>
      <nav className="segments wrap-row" aria-label={t("Bo'lim")}>{Object.entries(SECTIONS).map(([id, name]) => <Link key={id} href={to({ bolim: id })} aria-current={id === section ? "page" : undefined}>{t.say(name)}</Link>)}</nav>
      <div className="period">
        <nav className="segments" aria-label={t("Davr")}>{PRESETS.map((d) => <Link key={d} href={`?${new URLSearchParams({ ...kept, kun: String(d), bolim: section })}`} aria-current={d === preset ? "page" : undefined}>{d === 365 ? t("1 yil") : t("{n} kun", { n: d })}</Link>)}</nav>
        <form className="buttons">
          {Object.entries({ ...kept, bolim: section }).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          <label><span>{t("Boshlanishi")}</span><DateInput name="dan" required max={tashkentDay()} defaultValue={period.from} /></label>
          <label><span>{t("Tugashi")}</span><DateInput name="gacha" required max={tashkentDay()} defaultValue={period.to} /></label>
          <button className="button soft">{t("Ko'rsatish")}</button>
        </form>
      </div>
      <p className="muted">{t("{from} – {to}. Oldingi {n} kun bilan solishtirilgan: {before} – {until}.", { from: t.day(period.from), to: t.day(period.to), n: daysIn(period), before: t.day(before.from), until: t.day(before.to) })}</p>
      {list && filter && (
        <form className="panel filters-row report-filter">
          {Object.entries({ ...when, bolim: section }).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
          <label className="field"><span>{t("Do'kon")}</span><select name="dokon" defaultValue={filter.dokon ?? ""}><option value="">{t("Hammasi")}</option>{list.shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="field"><span>{t("Qayerga")}</span><select name="joy" defaultValue={filter.joy ?? ""}><option value="">{t("Hammasi")}</option><option value={PICKUP}>{t(PICKUP_NAME)}</option>{REGION_NAMES.map((r) => <option key={r}>{r}</option>)}</select></label>
          <label className="field"><span>{t("Kim sotgan")}</span><select name="xodim" defaultValue={filter.xodim ?? ""}><option value="">{t("Hamma")}</option>{list.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value={SELF}>{t(SELF_NAME)}</option></select></label>
          <label className="field"><span>{t("Qayerdan")}</span><select name="kanal" defaultValue={filter.kanal ?? ""}><option value="">{t("Hammasi")}</option>{Object.entries(ORDER_SOURCE).map(([id, name]) => <option key={id} value={id}>{t.say(name)}</option>)}{list.ads.map((a) => <option key={a.id} value={`ad:${a.id}`}>{t("Reklama: {name}", { name: a.name })}</option>)}</select></label>
          <label className="field"><span>{t("Tartibi")}</span><select name="tartib" defaultValue={filter.tartib}>{Object.entries(SORTS).filter(([id]) => profit || id !== "foyda").map(([id, name]) => <option key={id} value={id}>{t.say(name)}</option>)}</select></label>
          <button className="button soft">{t("Ko'rsatish")}</button>
        </form>
      )}
      <Compared t={t} items={kpis} />
      {days && (days.length <= DAILY
        ? <section className="panel"><h2>{t("Kunlik savdo, million so'm")}</h2><DayBars days={days} /></section>
        : <section className="panel"><h2>{t("Oylik savdo, million so'm")}</h2><Months t={t} days={days} /></section>)}
      <div className="halves">{tables.map((table) => <ReportTable key={table.title} t={t} table={table} wide={table.columns.length > 5} />)}</div>
    </>
  );
}

function Months({ t, days }: { t: StaffT; days: DaySales[] }) {
  const months = [...Map.groupBy(days, (d) => d.day.slice(0, 7))].map(([month, list]) => ({ month, revenue: list.reduce((sum, d) => sum + d.revenue, 0), orders: list.reduce((sum, d) => sum + d.orders, 0) }));
  return <Bars days={months.map((m) => {
    // "1-dekabr" dan faqat oy nomi olinadi
    const name = t.day(`${m.month}-01`).replace(/[\d-]+|^\s+|\s+$/g, "").trim();
    return { day: m.month, value: m.revenue, text: formatMillion(m.revenue), tick: name.slice(0, 3), label: t("{day}: {sum} million so'm", { day: name, sum: formatMillion(m.revenue) }), title: t("{day}: {som}, {n} ta buyurtma", { day: name, som: t.som(m.revenue), n: m.orders }) };
  })} />;
}
