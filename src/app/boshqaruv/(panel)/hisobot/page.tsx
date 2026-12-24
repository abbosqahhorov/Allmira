import Link from "next/link";
import { Bars, Compared, DayBars, ReportTable } from "@/components/admin/charts";
import { formatMillion, tashkentDay } from "@/lib/format";
import { buildSection, daysIn, PRESETS, previous, readPeriod, SECTIONS, type SectionId } from "@/server/analytics";
import type { DaySales } from "@/server/reports";
import { requireStaff } from "@/server/session";
import { getT, type StaffT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Hisobot") });

type Query = { bolim?: string; kun?: string; dan?: string; gacha?: string };
/** Shundan uzun davr oylab ko'rsatiladi, kunlik ustunlar juda ingichka bo'lib qoladi */
const DAILY = 62;

export default async function ReportPage({ searchParams }: { searchParams: Promise<Query> }) {
  const t = await getT();
  await requireStaff("owner");
  const query = await searchParams;
  const { period, preset } = readPeriod(query);
  const section: SectionId = query.bolim && Object.hasOwn(SECTIONS, query.bolim) ? (query.bolim as SectionId) : "savdo";
  const { kpis, days, tables } = await buildSection(section, period);
  const when: Record<string, string> = preset ? { kun: String(preset) } : { dan: period.from, gacha: period.to };
  const to = (over: Record<string, string>) => `?${new URLSearchParams({ ...when, bolim: section, ...over })}`;
  const before = previous(period);
  return (
    <>
      <div className="page-head">
        <h1>{t("Hisobot")}</h1>
        <div className="buttons">
          <a className="button soft" href={`/boshqaruv/eksport/hisobot${to({})}`} download>{t("Excel'ga olish")}</a>
          <a className="button soft" href={`/boshqaruv/eksport/hisobot${to({ bolim: "hammasi" })}`} download>{t("Hammasini Excel'ga olish")}</a>
        </div>
      </div>
      <nav className="segments wrap-row" aria-label={t("Bo'lim")}>{Object.entries(SECTIONS).map(([id, name]) => <Link key={id} href={to({ bolim: id })} aria-current={id === section ? "page" : undefined}>{t.say(name)}</Link>)}</nav>
      <div className="period">
        <nav className="segments" aria-label={t("Davr")}>{PRESETS.map((d) => <Link key={d} href={`?${new URLSearchParams({ kun: String(d), bolim: section })}`} aria-current={d === preset ? "page" : undefined}>{d === 365 ? t("1 yil") : t("{n} kun", { n: d })}</Link>)}</nav>
        <form className="buttons">
          <input type="hidden" name="bolim" value={section} />
          <label><span>{t("Boshlanishi")}</span><input type="date" name="dan" required max={tashkentDay()} defaultValue={period.from} /></label>
          <label><span>{t("Tugashi")}</span><input type="date" name="gacha" required max={tashkentDay()} defaultValue={period.to} /></label>
          <button className="button soft">{t("Ko'rsatish")}</button>
        </form>
      </div>
      <p className="muted">{t("{from} – {to}. Oldingi {n} kun bilan solishtirilgan: {before} – {until}.", { from: t.day(period.from), to: t.day(period.to), n: daysIn(period), before: t.day(before.from), until: t.day(before.to) })}</p>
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
