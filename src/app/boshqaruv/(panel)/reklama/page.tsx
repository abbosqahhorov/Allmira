import { Kpis } from "@/components/admin/charts";
import { CopyButton } from "@/components/admin/copy-button";
import { ActionForm } from "@/components/admin/form";
import { AD_PARAM } from "@/lib/ads";
import { formatNumber, formatSom } from "@/lib/format";
import { listAds } from "@/server/marketing";
import { requireStaff } from "@/server/session";
import { addAd, editAd } from "../../manage-actions";

export const metadata = { title: "Reklama havolalari" };

export default async function AdsPage() {
  await requireStaff("owner");
  const ads = await listAds();
  const sum = (pick: (a: (typeof ads)[number]) => number) => ads.reduce((n, a) => n + pick(a), 0);
  const spend = sum((a) => a.ad.spend), revenue = sum((a) => a.revenue);
  return (
    <>
      <h1>Reklama havolalari</h1>
      {ads.length > 0 && (
        <Kpis items={[
          { name: "Reklamadan kirgan", value: `${formatNumber(sum((a) => a.visits))} kishi`, note: `${sum((a) => a.orders)} ta buyurtma berdi` },
          { name: "Savdo", value: formatSom(revenue), note: "Topshirilgan buyurtmalar" },
          { name: "Reklamaga sarf", value: formatSom(spend), note: spend ? `Har 1 000 so'm sarfga ${formatSom(Math.round((revenue / spend) * 1000))} savdo` : "Sarfni pastda yozing" },
        ]} />
      )}
      <div className="columns main-first">
        <div className="stack">
          {ads.map(({ ad, visits, orders, revenue }) => (
            <section key={ad.id} className="panel stack">
              <div className="page-head"><div><h2 className="tight">{ad.name}</h2><span className="muted">{ad.channel}</span></div><span className={`status ${ad.isActive ? "active" : "hidden"}`}>{ad.isActive ? "Ishlayapti" : "To'xtatilgan"}</span></div>
              <dl className="pairs">
                <div><dt>Kirdi</dt><dd>{formatNumber(visits)}</dd></div><div><dt>Buyurtma</dt><dd>{orders}</dd></div><div><dt>Savdo</dt><dd>{formatSom(revenue)}</dd></div>
                <div><dt>Bitta buyurtma narxi</dt><dd>{orders && ad.spend ? formatSom(Math.round(ad.spend / orders)) : "Hali yo'q"}</dd></div>
              </dl>
              <p className="copy-line"><code>/?{AD_PARAM}={ad.code}</code><CopyButton path={`/?${AD_PARAM}=${ad.code}`} /></p>
              <ActionForm action={editAd.bind(null, ad.id)}>
                <div className="inline spend"><label className="field"><span>Sarf, so'm</span><input name="spend" inputMode="numeric" defaultValue={formatNumber(ad.spend)} /></label><label className="check"><input type="checkbox" name="isActive" defaultChecked={ad.isActive} /> Hisoblansin</label><button className="button soft">Saqlash</button></div>
              </ActionForm>
            </section>
          ))}
          {!ads.length && <div className="empty"><b>Hali havola yo'q</b><p>Har reklama uchun alohida havola oching. Shunda qaysi biri savdo keltirganini ko'rasiz.</p></div>}
        </div>
        <section className="panel">
          <h2>Yangi havola</h2>
          <ActionForm action={addAd} resetOnOk>
            <label className="field"><span>Reklama nomi</span><input name="name" required maxLength={120} placeholder="Yangi yil posti" /></label>
            <label className="field"><span>Qayerda</span><select name="channel">{["Instagram", "Telegram", "Facebook", "YouTube", "Bloger", "Boshqa"].map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="field"><span>Sarf, so'm (keyin ham yozsa bo'ladi)</span><input name="spend" inputMode="numeric" /></label>
            <button className="button">Havola ochish</button>
          </ActionForm>
          <p className="muted note">Havolani reklamaga qo'yasiz. Undan kirgan odam 30 kun ichida buyurtma bersa, shu reklamaga yoziladi.</p>
        </section>
      </div>
    </>
  );
}
