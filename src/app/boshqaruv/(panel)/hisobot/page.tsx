import Image from "next/image";
import Link from "next/link";
import { DayBars, Kpis, Meter } from "@/components/admin/charts";
import { formatDuration, formatMillion, formatSom } from "@/lib/format";
import { listAds } from "@/server/marketing";
import { courierResults, lastDays, salesByDay, salesByStore, slowProducts, sumSales, topProducts } from "@/server/reports";
import { requireStaff } from "@/server/session";

export const metadata = { title: "Hisobot" };

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ kun?: string }> }) {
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
        <h1>Hisobot</h1>
        <div className="buttons">
          <nav className="segments" aria-label="Davr">{[7, 30].map((d) => <Link key={d} href={`?kun=${d}`} aria-current={d === n ? "page" : undefined}>{d} kun</Link>)}</nav>
          <a className="button soft" href={`/boshqaruv/eksport/hisobot?kun=${n}`} download>Excel'ga olish</a>
        </div>
      </div>
      <Kpis items={[
        { name: "Savdo", value: formatSom(total.revenue), note: `${total.orders} ta topshirilgan buyurtma, yetkazish puli kirmaydi` },
        { name: "Olingan narxi", value: formatSom(total.cost), note: "Sotilgan tovarlarniki" },
        { name: "Foyda", value: formatSom(profit), note: total.revenue > 0 ? `Savdoning ${Math.round((profit / total.revenue) * 100)}%, faqat egasiga ko'rinadi` : "Faqat egasiga ko'rinadi" },
      ]} />
      <section className="panel"><h2>Kunlik savdo, million so'm</h2><DayBars days={days} /></section>
      <div className="halves">
        <section className="panel"><h2>Eng ko'p sotilgan</h2><Meter rows={top.map((p) => ({ name: p.name, value: p.qty, href: `/boshqaruv/tovarlar/${p.id}` }))} unit=" ta" empty="Bu davrda savdo bo'lmagan." /></section>
        <section className="panel"><h2>Do'konlar, million so'm</h2><Meter rows={stores.map((s) => ({ name: s.name, value: s.revenue }))} format={formatMillion} empty="Bu davrda savdo bo'lmagan." /></section>
        <section className="panel">
          <h2>Kuryerlar</h2>
          {couriers.length ? (
            <table className="table flat">
              <thead><tr><th>Kuryer</th><th className="number">Topshirdi</th><th className="number">Bo'lmadi</th><th className="number">O'rtacha vaqt</th></tr></thead>
              <tbody>{couriers.map((c) => <tr key={c.name}><td><b>{c.name}</b></td><td className="number">{c.delivered} ta</td><td className="number">{c.failed} ta</td><td className="number">{formatDuration(c.minutes)}</td></tr>)}</tbody>
            </table>
          ) : <p className="muted">Bu davrda yetkazish bo'lmagan.</p>}
        </section>
        <section className="panel">
          <h2>Turib qolgan tovar</h2>
          {slow.length ? (
            <ul className="lines">{slow.map((p) => <li key={p.id}>{p.image ? <Image className="thumb" src={p.image} alt="" width={112} height={136} /> : <span className="thumb" />}<Link href={`/boshqaruv/tovarlar/${p.id}`}><b>{p.name}</b><div className="muted">{p.days} kundan beri sotilmagan</div></Link><span>{p.qty} ta</span></li>)}</ul>
          ) : <p className="muted">30 kundan ortiq sotilmay turgan tovar yo'q.</p>}
        </section>
      </div>
      {ads.length > 0 && <section className="panel"><div className="panel-head"><h2>Reklamadan savdo, million so'm</h2><Link className="link" href="/boshqaruv/reklama">Reklama</Link></div><Meter rows={ads.map((a) => ({ name: a.ad.name, value: a.revenue }))} format={formatMillion} empty="Reklamadan hali savdo bo'lmagan." /></section>}
    </>
  );
}
