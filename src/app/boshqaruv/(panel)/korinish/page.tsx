import "@/styles/fonts.css";
import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { HomeEditor } from "@/components/admin/home-editor";
import { ThemeEditor } from "@/components/admin/theme-editor";
import { Icon } from "@/components/icon";
import { cleanTheme } from "@/lib/theme";
import { getCategories } from "@/server/catalog";
import { requireStaff } from "@/server/session";
import { DEFAULT_ABOUT_IMAGE, getHomeSections, getSiteLook } from "@/server/site";
import { changeLogo, changePicture } from "../../site-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Sayt ko'rinishi") });
const TABS = [["", "Rang va shrift"], ["rasmlar", "Logotip va rasmlar"], ["bosh", "Bosh sahifa tartibi"]] as const;
const FILE = { name: "image", type: "file", accept: "image/jpeg,image/png,image/webp" } as const;

export default async function LookPage({ searchParams }: { searchParams: Promise<{ tur?: string }> }) {
  const t = await getT();
  await requireStaff("owner");
  const { tur } = await searchParams;
  const [tab] = TABS.find(([id]) => id === tur) ?? TABS[0];
  const look = await getSiteLook();
  return (
    <>
      <div className="page-head"><h1>{t("Sayt ko'rinishi")}</h1><Link className="button soft" href="/" target="_blank">{t("Saytni ochish")}</Link></div>
      <nav className="tabs" aria-label={t("Ko'rinish")}>{TABS.map(([id, name]) => <Link key={id} href={`?${id && `tur=${id}`}`} aria-current={id === tab ? "page" : undefined}>{t.say(name)}</Link>)}</nav>
      {tab === "" && <ThemeEditor saved={cleanTheme(look)} logo={look.logoText} />}
      {tab === "rasmlar" && <Pictures look={look} />}
      {tab === "bosh" && (
        <section className="panel narrow-wide">
          <p className="muted">{t("Belgini olsangiz, qism saytda ko'rinmaydi. Tovari yo'q qism o'zi yashirinadi.")}</p>
          <HomeEditor saved={await getHomeSections()} />
        </section>
      )}
    </>
  );
}

async function Pictures({ look }: { look: Awaited<ReturnType<typeof getSiteLook>> }) {
  const t = await getT();
  const roots = (await getCategories()).filter((c) => c.parentId === null);
  const slots = [
    ...roots.map((c) => ({ slot: "kategoriya", id: c.id, name: t("{name} bo'limi", { name: c.name }), image: c.image })),
    { slot: "haqimizda", id: 0, name: t("Biz haqimizda sahifasi"), image: look.aboutImage ?? DEFAULT_ABOUT_IMAGE },
  ];
  return (
    <>
      <section className="panel narrow-wide">
        <h2>{t("Logotip")}</h2>
        <ActionForm action={changeLogo}>
          {look.logoImage && <Image className="logo-shown" src={look.logoImage} alt={t("Hozirgi logotip")} width={320} height={96} unoptimized />}
          <label className="field"><span>{t("Do'kon nomi")}</span><input name="logoText" required maxLength={24} defaultValue={look.logoText} /></label>
          <label className="field"><span>{t("Logotip rasmi (ixtiyoriy, foni shaffof PNG yaxshi turadi)")}</span><input {...FILE} /></label>
          {look.logoImage && <label className="check"><input type="checkbox" name="removeImage" /> {t("Rasmni olib tashlab, nomini yozuv bilan ko'rsatish")}</label>}
          <button className="button">{t("Saqlash")}</button>
        </ActionForm>
      </section>
      <div className="tile-grid">
        {slots.map((s) => (
          <section key={`${s.slot}${s.id}`} className="panel tile picture">
            {s.image ? <Image src={s.image} alt="" width={340} height={440} /> : <span className="thumb" />}
            <div className="stack">
              <b>{s.name}</b>
              <ActionForm action={changePicture.bind(null, s.slot, s.id)} resetOnOk><input {...FILE} required className="file" aria-label={t("{name} uchun yangi surat", { name: s.name })} /><button className="button soft wide">{t("Almashtirish")}</button></ActionForm>
            </div>
          </section>
        ))}
      </div>
      <section className="panel">
        <h2>{t("Boshqa rasmlar")}</h2>
        <ul className="attention">
          {([["/bannerlar", "image", t("Bannerlar"), t("Bosh sahifadagi katta rasmlar")], ["/toplamlar", "grid", t("To'plamlar"), t("Har to'plamning surati")], ["/obrazlar", "heart", t("Obrazlar"), t("Tayyor obraz surati va undagi tovarlar")], ["/tovarlar", "tag", t("Tovarlar"), t("Har tovarning o'z suratlari")]] as const).map(([href, icon, name, text]) => (
            <li key={href}><Link href={`/boshqaruv${href}`}><Icon name={icon} /><span><b>{name}</b>{text}</span><Icon name="right" /></Link></li>
          ))}
        </ul>
      </section>
    </>
  );
}
