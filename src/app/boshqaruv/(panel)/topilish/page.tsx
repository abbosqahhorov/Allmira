import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { isOpenToSearch } from "@/lib/seo";
import { findGaps, getSearchCodes } from "@/server/seo";
import { requireStaff } from "@/server/session";
import { changeSearchCodes } from "../../setup-actions";

export const metadata = { title: "Google va AI" };

const SHOWN = 8;
const STEPS: [string, string, string][] = [
  ["Google Search Console", "https://search.google.com/search-console", "Saytni qo'shing, bergan kodini shu sahifaga yozing, keyin sitemap.xml manzilini yuboring."],
  ["Google xaritasi (Business Profile)", "https://business.google.com", "Har do'konni alohida qo'shing: manzil, telefon, ish vaqti va suratlar."],
  ["Yandex Webmaster", "https://webmaster.yandex.com", "Yandex'dan qidiradigan xaridorlar uchun."],
  ["Bing Webmaster Tools", "https://www.bing.com/webmasters", "Bing qidiruvi va Microsoft Copilot uchun."],
];

export default async function FindablePage() {
  await requireStaff("owner");
  const [codes, gaps] = await Promise.all([getSearchCodes(), findGaps()]);
  const open = isOpenToSearch();
  return (
    <>
      <div className="page-head"><h1>Google va AI</h1><span className={`status ${open ? "active" : "hidden"}`}>{open ? "Qidiruvga ochiq" : "Qidiruvdan yopiq"}</span></div>
      <p className="muted">{open
        ? "Sayt Google, Yandex va AI yordamchilarga ochiq. Natija odatda bir necha haftada ko'rinadi, birinchi o'rinni hech kim kafolatlay olmaydi."
        : "Bu sinov sayti, tovar va narxlari namuna, shuning uchun qidiruvga chiqmaydi. Haqiqiy manzilga ko'chganda ochiladi."}</p>
      <div className="columns main-first">
        <div className="stack">
          {gaps.length ? gaps.map((g) => (
            <section key={g.title} className="panel">
              <h2>{g.title}: {g.items.length} ta</h2>
              <p className="muted">{g.why}</p>
              <ul className="history">{g.items.slice(0, SHOWN).map((x) => <li key={x.href + x.name}><Link className="link" href={x.href}>{x.name}</Link></li>)}</ul>
              {g.items.length > SHOWN && <p className="muted">Yana {g.items.length - SHOWN} ta. Yuqoridagilarni to'ldirsangiz, keyingilari chiqadi.</p>}
            </section>
          )) : <section className="panel"><h2>Hammasi to'ldirilgan</h2><p>Tovar, bo'lim va do'kon ma'lumotlarida bo'sh joy yo'q.</p></section>}
        </div>
        <div className="stack">
          <section className="panel">
            <h2>Tasdiq kodlari</h2>
            <p className="muted">Xizmat bergan kodni yoki butun meta qatorini qo'ying.</p>
            <ActionForm action={changeSearchCodes}>
              <label className="field"><span>Google</span><input name="google" autoComplete="off" defaultValue={codes.google} /></label>
              <label className="field"><span>Yandex</span><input name="yandex" autoComplete="off" defaultValue={codes.yandex} /></label>
              <label className="field"><span>Bing</span><input name="bing" autoComplete="off" defaultValue={codes.bing} /></label>
              <button className="button">Saqlash</button>
            </ActionForm>
          </section>
          <section className="panel">
            <h2>Sayt ochilgan kuni qilinadigan ishlar</h2>
            <ul className="history">{STEPS.map(([name, href, note]) => <li key={name}><a className="link" href={href} target="_blank" rel="noreferrer">{name}</a><span>{note}</span></li>)}</ul>
          </section>
        </div>
      </div>
    </>
  );
}
