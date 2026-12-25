import { FileInput } from "@/components/admin/file-input";
import { DateInput } from "@/components/admin/date-input";
import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { getCategories, getCollections } from "@/server/catalog";
import { BANNER_THEMES, lastDay, listBanners } from "@/server/marketing";
import { requireRight } from "@/server/session";
import { tashkentDay } from "@/lib/format";
import { PLACES } from "@/lib/home";
import { editBanner } from "../../manage-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Bosh sahifa bannerlari") });

type Banner = Awaited<ReturnType<typeof listBanners>>[number];

async function Fields({ banner, targets, nextSort }: { banner?: Banner; targets: [string, string][]; nextSort: number }) {
  const t = await getT();
  const known = !banner || targets.some(([href]) => href === banner.href);
  return (
    <>
      <label className="field"><span>{t("Sarlavha")}</span><input name="title" required maxLength={120} defaultValue={banner?.title} placeholder={t("Yangi yil sovg'alari")} /></label>
      <label className="field"><span>{t("Qisqa matn")}</span><input name="subtitle" maxLength={160} defaultValue={banner?.subtitle} /></label>
      <div className="two">
        <label className="field"><span>{t("Tugma yozuvi")}</span><input name="buttonText" required maxLength={40} defaultValue={banner?.buttonText ?? "Ko'rish"} /></label>
        <label className="field"><span>{t("Bosilsa qayerga")}</span><select name="href" defaultValue={banner?.href ?? "/chegirmalar"}>{!known && <option value={banner.href}>{banner.href}</option>}{targets.map(([href, name]) => <option key={href} value={href}>{name}</option>)}</select></label>
        <label className="field"><span>{t("Rangi")}</span><select name="theme" defaultValue={banner?.theme ?? "violet"}>{Object.entries(BANNER_THEMES).map(([v, name]) => <option key={v} value={v}>{t.say(name)}</option>)}</select></label>
        <label className="field"><span>{t("Nechanchi o'rinda")}</span><input name="sort" inputMode="numeric" required defaultValue={banner?.sort ?? nextSort} /></label>
      </div>
      <div className="three">
        <label className="field"><span>{t("Qayerda")}</span><select name="place" defaultValue={banner?.place ?? "hamma"}>{Object.entries(PLACES).map(([id, name]) => <option key={id} value={id}>{t.say(name)}</option>)}</select></label>
        <label className="field"><span>{t("Qaysi kundan (ixtiyoriy)")}</span><DateInput name="from" defaultValue={banner?.startsAt ? tashkentDay(banner.startsAt) : ""} /></label>
        <label className="field"><span>{t("Oxirgi kuni (ixtiyoriy)")}</span><DateInput name="until" defaultValue={banner?.endsAt ? lastDay(banner.endsAt) : ""} /></label>
      </div>
      <label className="field"><span>{banner ? t("Yangi suratlar (tanlansa, eskilari o'rniga)") : t("Suratlar, 3 tagacha")}</span><FileInput name="images" accept="image/jpeg,image/png,image/webp" multiple required={!banner} /></label>
    </>
  );
}

export default async function BannersPage() {
  const t = await getT();
  await requireRight("sayt");
  const [banners, categories, collections] = await Promise.all([listBanners(), getCategories(), getCollections()]);
  const targets: [string, string][] = [
    ["/chegirmalar", t("Chegirmalar")], ["/katalog", t("Butun katalog")], ["/yangi", t("Yangi kelganlar")], ["/sovgalar", t("Sovg'alar")], ["/ona-bola", t("Ona-bola to'plamlari")], ["/toplamlar", t("Hamma to'plamlar")], ["/dokonlar", t("Do'konlar")],
    ...collections.map((c): [string, string] => [`/toplam/${c.slug}`, t("To'plam: {name}", { name: c.name })]),
    ...categories.filter((c) => !c.parentId).map((c): [string, string] => [`/katalog/${c.slug}`, t("Bo'lim: {name}", { name: c.name })]),
  ];
  const now = new Date();
  return (
    <>
      <div className="page-head"><h1>{t("Bannerlar")}</h1><Link className="button soft" href="/" target="_blank">{t("Saytda ko'rish")}</Link></div>
      <div className="columns main-first">
        <div className="stack">
          {banners.map((b) => {
            const ended = b.endsAt && b.endsAt <= now, early = b.startsAt && b.startsAt > now;
            return (
              <section key={b.id} className="panel stack">
                <div className={`banner-preview ${b.theme}`}>
                  <div><b>{b.title}</b><span>{b.subtitle}</span></div>
                  <div className="banner-shots">{b.images.map((src) => <Image key={src} src={src} alt="" width={170} height={300} />)}</div>
                </div>
                <div className="page-head">
                  <span><span className={`status ${b.isActive && !ended && !early ? "active" : "hidden"}`}>{ended ? t("Muddati tugagan") : !b.isActive ? t("Yashirin") : early ? t("{day}dan chiqadi", { day: t.day(tashkentDay(b.startsAt!)) }) : t("Saytda")}</span> <span className="muted">{t("{sort}-o'rin", { sort: b.sort })}{b.place !== "hamma" && `, ${t.say(PLACES[b.place])}`}{b.endsAt && !ended && `, ${t("{day}gacha", { day: t.day(tashkentDay(new Date(b.endsAt.getTime() - 1000))) })}`}</span></span>
                  <ActionForm action={editBanner.bind(null, b.id)}><button className="link" name="action" value={b.isActive ? "hide" : "show"}>{b.isActive ? t("Yashirish") : t("Saytga chiqarish")}</button></ActionForm>
                </div>
                <details><summary className="link">{t("Tahrirlash")}</summary><ActionForm action={editBanner.bind(null, b.id)}><Fields banner={b} targets={targets} nextSort={b.sort} /><button className="button">{t("Saqlash")}</button></ActionForm></details>
              </section>
            );
          })}
          {!banners.length && <div className="empty"><b>{t("Hali banner yo'q")}</b>{t("Hozir o'zi yig'ilgan banner chiqyapti")}</div>}
        </div>
        <section className="panel">
          <h2>{t("Banner qo'shish")}</h2>
          <ActionForm action={editBanner.bind(null, null)} resetOnOk><Fields targets={targets} nextSort={Math.max(0, ...banners.map((b) => b.sort)) + 1} /><button className="button">{t("Qo'shish")}</button></ActionForm>
          <p className="muted note">{t("Foni kesilgan (shaffof PNG) surat eng chiroyli chiqadi.")}</p>
        </section>
      </div>
    </>
  );
}
