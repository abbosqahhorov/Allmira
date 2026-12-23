import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { formatDay } from "@/lib/format";
import { getCategories, getCollections } from "@/server/catalog";
import { BANNER_THEMES, lastDay, listBanners } from "@/server/marketing";
import { requireStaff } from "@/server/session";
import { tashkentDay } from "@/lib/format";
import { editBanner } from "../../manage-actions";

export const metadata = { title: "Bosh sahifa bannerlari" };

type Banner = Awaited<ReturnType<typeof listBanners>>[number];

function Fields({ banner, targets, nextSort }: { banner?: Banner; targets: [string, string][]; nextSort: number }) {
  const known = !banner || targets.some(([href]) => href === banner.href);
  return (
    <>
      <label className="field"><span>Sarlavha</span><input name="title" required maxLength={120} defaultValue={banner?.title} placeholder="Yangi yil sovg'alari" /></label>
      <label className="field"><span>Qisqa matn</span><input name="subtitle" maxLength={160} defaultValue={banner?.subtitle} /></label>
      <div className="two">
        <label className="field"><span>Tugma yozuvi</span><input name="buttonText" required maxLength={40} defaultValue={banner?.buttonText ?? "Ko'rish"} /></label>
        <label className="field"><span>Bosilsa qayerga</span><select name="href" defaultValue={banner?.href ?? "/chegirmalar"}>{!known && <option value={banner.href}>{banner.href}</option>}{targets.map(([href, name]) => <option key={href} value={href}>{name}</option>)}</select></label>
        <label className="field"><span>Rangi</span><select name="theme" defaultValue={banner?.theme ?? "violet"}>{Object.entries(BANNER_THEMES).map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
        <label className="field"><span>Nechanchi o'rinda</span><input name="sort" inputMode="numeric" required defaultValue={banner?.sort ?? nextSort} /></label>
      </div>
      <label className="field"><span>Oxirgi kuni (ixtiyoriy)</span><input name="until" type="date" defaultValue={banner?.endsAt ? lastDay(banner.endsAt) : ""} /></label>
      <label className="field"><span>{banner ? "Yangi suratlar (tanlansa, eskilari o'rniga)" : "Suratlar, 3 tagacha"}</span><input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple required={!banner} className="file" /></label>
    </>
  );
}

export default async function BannersPage() {
  await requireStaff("owner");
  const [banners, categories, collections] = await Promise.all([listBanners(), getCategories(), getCollections()]);
  const targets: [string, string][] = [
    ["/chegirmalar", "Chegirmalar"], ["/katalog", "Butun katalog"], ["/toplamlar", "Hamma to'plamlar"], ["/dokonlar", "Do'konlar"],
    ...collections.map((c): [string, string] => [`/toplam/${c.slug}`, `To'plam: ${c.name}`]),
    ...categories.filter((c) => !c.parentId).map((c): [string, string] => [`/katalog/${c.slug}`, `Bo'lim: ${c.name}`]),
  ];
  const now = new Date();
  return (
    <>
      <div className="page-head"><h1>Bosh sahifa bannerlari</h1><Link className="button soft" href="/" target="_blank">Saytda ko'rish</Link></div>
      <div className="columns main-first">
        <div className="stack">
          {banners.map((b) => {
            const ended = b.endsAt && b.endsAt <= now;
            return (
              <section key={b.id} className="panel stack">
                <div className={`banner-preview ${b.theme}`}>
                  <div><b>{b.title}</b><span>{b.subtitle}</span></div>
                  <div className="banner-shots">{b.images.map((src) => <Image key={src} src={src} alt="" width={170} height={300} />)}</div>
                </div>
                <div className="page-head">
                  <span><span className={`status ${b.isActive && !ended ? "active" : "hidden"}`}>{ended ? "Muddati tugagan" : b.isActive ? "Saytda" : "Yashirin"}</span> <span className="muted">{b.sort}-o'rin{b.endsAt && !ended && `, ${formatDay(tashkentDay(new Date(b.endsAt.getTime() - 1000)))}gacha`}</span></span>
                  <ActionForm action={editBanner.bind(null, b.id)}><button className="link" name="action" value={b.isActive ? "hide" : "show"}>{b.isActive ? "Yashirish" : "Saytga chiqarish"}</button></ActionForm>
                </div>
                <details><summary className="link">Tahrirlash</summary><ActionForm action={editBanner.bind(null, b.id)}><Fields banner={b} targets={targets} nextSort={b.sort} /><button className="button">Saqlash</button></ActionForm></details>
              </section>
            );
          })}
          {!banners.length && <div className="empty"><b>Hali banner yo'q</b></div>}
        </div>
        <section className="panel">
          <h2>Banner qo'shish</h2>
          <ActionForm action={editBanner.bind(null, null)} resetOnOk><Fields targets={targets} nextSort={Math.max(0, ...banners.map((b) => b.sort)) + 1} /><button className="button">Qo'shish</button></ActionForm>
          <p className="muted note">Foni kesilgan (shaffof PNG) surat eng chiroyli chiqadi.</p>
        </section>
      </div>
    </>
  );
}
