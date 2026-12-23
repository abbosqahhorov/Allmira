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

export const metadata = { title: "Sayt ko'rinishi" };
const TABS = [["", "Rang va shrift"], ["rasmlar", "Logotip va rasmlar"], ["bosh", "Bosh sahifa tartibi"]] as const;
const FILE = { name: "image", type: "file", accept: "image/jpeg,image/png,image/webp" } as const;

export default async function LookPage({ searchParams }: { searchParams: Promise<{ tur?: string }> }) {
  await requireStaff("owner");
  const { tur } = await searchParams;
  const [tab] = TABS.find(([id]) => id === tur) ?? TABS[0];
  const look = await getSiteLook();
  return (
    <>
      <div className="page-head"><h1>Sayt ko'rinishi</h1><Link className="button soft" href="/" target="_blank">Saytni ochish</Link></div>
      <nav className="tabs" aria-label="Ko'rinish">{TABS.map(([id, name]) => <Link key={id} href={`?${id && `tur=${id}`}`} aria-current={id === tab ? "page" : undefined}>{name}</Link>)}</nav>
      {tab === "" && <ThemeEditor saved={cleanTheme(look)} logo={look.logoText} />}
      {tab === "rasmlar" && <Pictures look={look} />}
      {tab === "bosh" && (
        <section className="panel narrow-wide">
          <p className="muted">Belgini olsangiz, qism saytda ko'rinmaydi. Tovari yo'q qism o'zi yashirinadi.</p>
          <HomeEditor saved={await getHomeSections()} />
        </section>
      )}
    </>
  );
}

async function Pictures({ look }: { look: Awaited<ReturnType<typeof getSiteLook>> }) {
  const roots = (await getCategories()).filter((c) => c.parentId === null);
  const slots = [
    ...roots.map((c) => ({ slot: "kategoriya", id: c.id, name: `${c.name} bo'limi`, image: c.image })),
    { slot: "haqimizda", id: 0, name: "Biz haqimizda sahifasi", image: look.aboutImage ?? DEFAULT_ABOUT_IMAGE },
  ];
  return (
    <>
      <section className="panel narrow-wide">
        <h2>Logotip</h2>
        <ActionForm action={changeLogo}>
          {look.logoImage && <Image className="logo-shown" src={look.logoImage} alt="Hozirgi logotip" width={320} height={96} unoptimized />}
          <label className="field"><span>Do'kon nomi</span><input name="logoText" required maxLength={24} defaultValue={look.logoText} /></label>
          <label className="field"><span>Logotip rasmi (ixtiyoriy, foni shaffof PNG yaxshi turadi)</span><input {...FILE} /></label>
          {look.logoImage && <label className="check"><input type="checkbox" name="removeImage" /> Rasmni olib tashlab, nomini yozuv bilan ko'rsatish</label>}
          <button className="button">Saqlash</button>
        </ActionForm>
      </section>
      <div className="tile-grid">
        {slots.map((s) => (
          <section key={`${s.slot}${s.id}`} className="panel tile picture">
            {s.image ? <Image src={s.image} alt="" width={340} height={440} /> : <span className="thumb" />}
            <div className="stack">
              <b>{s.name}</b>
              <ActionForm action={changePicture.bind(null, s.slot, s.id)} resetOnOk><input {...FILE} required className="file" aria-label={`${s.name} uchun yangi surat`} /><button className="button soft wide">Almashtirish</button></ActionForm>
            </div>
          </section>
        ))}
      </div>
      <section className="panel">
        <h2>Boshqa rasmlar</h2>
        <ul className="attention">
          {([["/bannerlar", "image", "Bannerlar", "Bosh sahifadagi katta rasmlar"], ["/toplamlar", "grid", "To'plamlar", "Har to'plamning surati"], ["/obrazlar", "heart", "Obrazlar", "Tayyor obraz surati va undagi tovarlar"], ["/tovarlar", "tag", "Tovarlar", "Har tovarning o'z suratlari"]] as const).map(([href, icon, name, text]) => (
            <li key={href}><Link href={`/boshqaruv${href}`}><Icon name={icon} /><span><b>{name}</b>{text}</span><Icon name="right" /></Link></li>
          ))}
        </ul>
      </section>
    </>
  );
}
