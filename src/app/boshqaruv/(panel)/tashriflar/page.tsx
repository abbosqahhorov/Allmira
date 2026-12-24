import Link from "next/link";
import { Bars, Kpis, Meter } from "@/components/admin/charts";
import { DEVICES } from "@/lib/device";
import { formatNumber } from "@/lib/format";
import { LANG_INFO, type Lang } from "@/lib/i18n/core";
import { lastDays } from "@/server/reports";
import { requireRight } from "@/server/session";
import { getT } from "@/server/staff-i18n";
import { visitReport } from "@/server/visits";

export const generateMetadata = async () => ({ title: (await getT())("Saytga tashriflar") });

export default async function VisitsPage({ searchParams }: { searchParams: Promise<{ kun?: string }> }) {
  const t = await getT();
  await requireRight("reklama");
  const n = (await searchParams).kun === "30" ? 30 : 7;
  const r = await visitReport(lastDays(n));
  const empty = t("Bu davrda tashrif bo'lmagan.");
  const count = (v: number) => t("{n} ta", { n: v });
  return (
    <>
      <div className="page-head">
        <h1>{t("Saytga tashriflar")}</h1>
        <nav className="segments" aria-label={t("Davr")}>{[7, 30].map((d) => <Link key={d} href={`?kun=${d}`} aria-current={d === n ? "page" : undefined}>{t("{n} kun", { n: d })}</Link>)}</nav>
      </div>
      <Kpis items={[
        { name: t("Tashriflar"), value: formatNumber(r.visitors), note: t("Bir odam bir kunda bir marta sanaladi") },
        { name: t("Ochilgan sahifalar"), value: formatNumber(r.pages), note: r.visitors ? t("Har tashrifda o'rtacha {n}", { n: (r.pages / r.visitors).toFixed(1) }) : empty },
        { name: t("Saytdan buyurtma"), value: formatNumber(r.orders), note: r.visitors ? t("Har 100 tashrifdan {n}", { n: ((r.steps.ordered / r.visitors) * 100).toFixed(1) }) : empty },
      ]} />
      <section className="panel"><h2>{t("Kunlik tashriflar")}</h2><Bars days={r.days.map((d) => ({ day: d.day, value: d.visitors, text: formatNumber(d.visitors), label: t("{day}: {n} ta tashrif", { day: t.day(d.day), n: d.visitors }) }))} /></section>
      <div className="halves">
        <section className="panel">
          <h2>{t("Ko'rishdan buyurtmagacha")}</h2>
          <Meter format={(v) => (r.visitors ? `${formatNumber(v)} (${Math.round((v / r.visitors) * 100)}%)` : formatNumber(v))} empty={empty} rows={r.visitors ? [
            { name: t("Saytga kirgan"), value: r.visitors }, { name: t("Tovar sahifasini ochgan"), value: r.steps.product }, { name: t("Savatga qo'shgan"), value: r.steps.cart },
            { name: t("Buyurtma sahifasiga o'tgan"), value: r.steps.checkout }, { name: t("Buyurtma bergan"), value: r.steps.ordered },
          ] : []} />
        </section>
        <section className="panel"><h2>{t("Nima qidirilgan")}</h2><Meter rows={r.searches.map((s) => ({ name: s.query, value: s.times }))} format={count} empty={t("Hali hech kim qidirmagan.")} /></section>
        <section className="panel">
          <h2>{t("Qidirilgan, lekin topilmagan")}</h2>
          <p className="muted">{t("Xaridorlar so'rayotgan, saytda yo'q tovarlar shu yerda ko'rinadi.")}</p>
          <Meter rows={r.missed.map((s) => ({ name: s.query, value: s.missed }))} format={count} empty={t("Hozircha hamma qidiruvda tovar topilgan.")} />
        </section>
        <section className="panel">
          <h2>{t("Eng ko'p ko'rilgan tovarlar")}</h2>
          {r.products.length ? (
            <table className="table flat">
              <thead><tr><th>{t("Tovar")}</th><th className="number">{t("Ko'rilgan")}</th><th className="number">{t("Savatga")}</th><th className="number">{t("Sevimli")}</th><th className="number">{t("Buyurtma")}</th></tr></thead>
              <tbody>{r.products.map((p) => <tr key={p.id}><td><Link href={`/boshqaruv/tovarlar/${p.id}`}><b>{p.name}</b></Link></td><td className="number">{formatNumber(p.views)}</td><td className="number">{formatNumber(p.carts)}</td><td className="number">{formatNumber(p.likes)}</td><td className="number">{formatNumber(p.orders)}</td></tr>)}</tbody>
            </table>
          ) : <p className="muted">{empty}</p>}
        </section>
        <section className="panel"><h2>{t("Eng ko'p ochilgan sahifalar")}</h2><Meter rows={r.top.map((p) => ({ name: t.say(p.name), value: p.value }))} format={count} empty={empty} /></section>
        <section className="panel"><h2>{t("Qayerdan kelgan")}</h2><Meter rows={r.sources.map((s) => ({ name: t.say(s.name), value: s.value, note: t("{n} ta buyurtma", { n: s.ordered }) }))} format={count} empty={empty} /></section>
        <section className="panel"><h2>{t("Qaysi qurilmadan")}</h2><Meter rows={r.devices.map((d) => ({ name: t.say(DEVICES[d.name] ?? d.name), value: d.value }))} format={count} empty={empty} /></section>
        <section className="panel"><h2>{t("Sayt tili")}</h2><Meter rows={r.languages.map((l) => ({ name: LANG_INFO[l.name as Lang]?.name ?? l.name, value: l.value }))} format={count} empty={empty} /></section>
      </div>
      <p className="muted">{t("Xaridorning ismi, telefoni va IP manzili bu hisobga yozilmaydi, faqat umumiy sonlar ko'rinadi. Hisob shu sahifa chiqqan kundan boshlangan.")}</p>
    </>
  );
}
