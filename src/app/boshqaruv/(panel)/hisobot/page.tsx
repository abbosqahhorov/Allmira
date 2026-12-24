import Image from "next/image";
import Link from "next/link";
import { DayBars, Kpis, Meter } from "@/components/admin/charts";
import { formatDuration, formatMillion } from "@/lib/format";
import { listAds } from "@/server/marketing";
import { courierResults, lastDays, salesByDay, salesByStore, slowProducts, sumSales, topProducts } from "@/server/reports";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Hisobot") });

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ kun?: string }> }) {
  const t = await getT();
  await requireStaff("owner");
  const n = (await searchParams).kun === "30" ? 30 : 7;
  const period = lastDays(n);
  const [days, stores, top, couriers, slow, ads] = await Promise.all([
    salesByDay(period), salesByStore(period), topProducts(period), courierResults(period), slowProducts(), listAds(),
  ]);
  const total = sumSales(days);
  const profit = total.revenue - total.cost;
  return (
    <>
      <div className="page-head">
        <h1>{t("Hisobot")}</h1>
        <div className="buttons">
          <nav className="segments" aria-label={t("Davr")}>{[7, 30].map((d) => <Link key={d} href={`?kun=${d}`} aria-current={d === n ? "page" : undefined}>{t("{n} kun", { n: d })}</Link>)}</nav>
          <a className="button soft" href={`/boshqaruv/eksport/hisobot?kun=${n}`} download>{t("Excel'ga olish")}</a>
        </div>
      </div>
      <Kpis items={[
        { name: t("Savdo"), value: t.som(total.revenue), note: t("{n} ta topshirilgan buyurtma, yetkazish puli kirmaydi", { n: total.orders }) },
        { name: t("Olingan narxi"), value: t.som(total.cost), note: t("Sotilgan tovarlarniki") },
        { name: t("Foyda"), value: t.som(profit), note: total.revenue > 0 ? t("Savdoning {share}%, faqat egasiga ko'rinadi", { share: Math.round((profit / total.revenue) * 100) }) : t("Faqat egasiga ko'rinadi") },
      ]} />
      <section className="panel"><h2>{t("Kunlik savdo, million so'm")}</h2><DayBars days={days} /></section>
      <div className="halves">
        <section className="panel"><h2>{t("Eng ko'p sotilgan")}</h2><Meter rows={top.map((p) => ({ name: p.name, value: p.qty, href: `/boshqaruv/tovarlar/${p.id}` }))} format={(n) => t("{n} ta", { n })} empty={t("Bu davrda savdo bo'lmagan.")} /></section>
        <section className="panel"><h2>{t("Do'konlar, million so'm")}</h2><Meter rows={stores.map((s) => ({ name: s.name, value: s.revenue }))} format={formatMillion} empty={t("Bu davrda savdo bo'lmagan.")} /></section>
        <section className="panel">
          <h2>{t("Kuryerlar")}</h2>
          {couriers.length ? (
            <table className="table flat">
              <thead><tr><th>{t("Kuryer")}</th><th className="number">{t("Topshirdi")}</th><th className="number">{t("Bo'lmadi")}</th><th className="number">{t("O'rtacha vaqt")}</th></tr></thead>
              <tbody>{couriers.map((c) => <tr key={c.name}><td><b>{c.name}</b></td><td className="number">{t("{n} ta", { n: c.delivered })}</td><td className="number">{t("{n} ta", { n: c.failed })}</td><td className="number">{t.say(formatDuration(c.minutes))}</td></tr>)}</tbody>
            </table>
          ) : <p className="muted">{t("Bu davrda yetkazish bo'lmagan.")}</p>}
        </section>
        <section className="panel">
          <h2>{t("Turib qolgan tovar")}</h2>
          {slow.length ? (
            <ul className="lines">{slow.map((p) => <li key={p.id}>{p.image ? <Image className="thumb" src={p.image} alt="" width={112} height={136} /> : <span className="thumb" />}<Link href={`/boshqaruv/tovarlar/${p.id}`}><b>{p.name}</b><div className="muted">{t("{n} kundan beri sotilmagan", { n: p.days })}</div></Link><span>{t("{n} ta", { n: p.qty })}</span></li>)}</ul>
          ) : <p className="muted">{t("30 kundan ortiq sotilmay turgan tovar yo'q.")}</p>}
        </section>
      </div>
      {ads.length > 0 && <section className="panel"><div className="panel-head"><h2>{t("Reklamadan savdo, million so'm")}</h2><Link className="link" href="/boshqaruv/reklama">{t("Reklama")}</Link></div><Meter rows={ads.map((a) => ({ name: a.ad.name, value: a.revenue }))} format={formatMillion} empty={t("Reklamadan hali savdo bo'lmagan.")} /></section>}
    </>
  );
}
