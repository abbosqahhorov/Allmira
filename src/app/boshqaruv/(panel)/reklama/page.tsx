import { Kpis } from "@/components/admin/charts";
import { CopyButton } from "@/components/admin/copy-button";
import { ActionForm } from "@/components/admin/form";
import { AD_PARAM } from "@/lib/ads";
import { formatNumber } from "@/lib/format";
import { listAds } from "@/server/marketing";
import { requireRight } from "@/server/session";
import { addAd, editAd } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Reklama havolalari") });

export default async function AdsPage() {
  const t = await getT();
  await requireRight("reklama");
  const ads = await listAds();
  const sum = (pick: (a: (typeof ads)[number]) => number) => ads.reduce((n, a) => n + pick(a), 0);
  const spend = sum((a) => a.ad.spend), revenue = sum((a) => a.revenue);
  return (
    <>
      <h1>{t("Reklama havolalari")}</h1>
      {ads.length > 0 && (
        <Kpis items={[
          { name: t("Reklamadan kirgan"), value: t("{n} kishi", { n: formatNumber(sum((a) => a.visits)) }), note: t("{n} ta buyurtma berdi", { n: sum((a) => a.orders) }) },
          { name: t("Savdo"), value: t.som(revenue), note: t("Topshirilgan buyurtmalar") },
          { name: t("Reklamaga sarf"), value: t.som(spend), note: spend ? t("Har 1 000 so'm sarfga {som} savdo", { som: t.som(Math.round((revenue / spend) * 1000)) }) : t("Sarfni pastda yozing") },
        ]} />
      )}
      <div className="columns main-first">
        <div className="stack">
          {ads.map(({ ad, visits, orders, revenue }) => (
            <section key={ad.id} className="panel stack">
              <div className="page-head"><div><h2 className="tight">{ad.name}</h2><span className="muted">{t.say(ad.channel)}</span></div><span className={`status ${ad.isActive ? "active" : "hidden"}`}>{ad.isActive ? t("Ishlayapti") : t("To'xtatilgan")}</span></div>
              <dl className="pairs">
                <div><dt>{t("Kirdi")}</dt><dd>{formatNumber(visits)}</dd></div><div><dt>{t("Buyurtma")}</dt><dd>{orders}</dd></div><div><dt>{t("Savdo")}</dt><dd>{t.som(revenue)}</dd></div>
                <div><dt>{t("Bitta buyurtma narxi")}</dt><dd>{orders && ad.spend ? t.som(Math.round(ad.spend / orders)) : t("Hali yo'q")}</dd></div>
              </dl>
              <p className="copy-line"><code>/?{AD_PARAM}={ad.code}</code><CopyButton path={`/?${AD_PARAM}=${ad.code}`} /></p>
              <ActionForm action={editAd.bind(null, ad.id)}>
                <div className="inline spend"><label className="field"><span>{t("Sarf, so'm")}</span><input name="spend" inputMode="numeric" defaultValue={formatNumber(ad.spend)} /></label><label className="check"><input type="checkbox" name="isActive" defaultChecked={ad.isActive} /> {t("Hisoblansin")}</label><button className="button soft">{t("Saqlash")}</button></div>
              </ActionForm>
            </section>
          ))}
          {!ads.length && <div className="empty"><b>{t("Hali havola yo'q")}</b><p>{t("Har reklama uchun alohida havola oching. Shunda qaysi biri savdo keltirganini ko'rasiz.")}</p></div>}
        </div>
        <section className="panel">
          <h2>{t("Yangi havola")}</h2>
          <ActionForm action={addAd} resetOnOk>
            <label className="field"><span>{t("Reklama nomi")}</span><input name="name" required maxLength={120} placeholder={t("Yangi yil posti")} /></label>
            <label className="field"><span>{t("Qayerda")}</span><select name="channel">{["Instagram", "Telegram", "Facebook", "YouTube", "Bloger", "Boshqa"].map((c) => <option key={c} value={c}>{t.say(c)}</option>)}</select></label>
            <label className="field"><span>{t("Sarf, so'm (keyin ham yozsa bo'ladi)")}</span><input name="spend" inputMode="numeric" /></label>
            <button className="button">{t("Havola ochish")}</button>
          </ActionForm>
          <p className="muted note">{t("Havolani reklamaga qo'yasiz. Undan kirgan odam 30 kun ichida buyurtma bersa, shu reklamaga yoziladi.")}</p>
        </section>
      </div>
    </>
  );
}
