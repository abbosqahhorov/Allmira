import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { isOpenToSearch } from "@/lib/seo";
import { findGaps, getSearchCodes } from "@/server/seo";
import { requireStaff } from "@/server/session";
import { changeSearchCodes } from "../../setup-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Google va AI") });

const SHOWN = 8;
const STEPS: [string, string, string][] = [
  ["Google Search Console", "https://search.google.com/search-console", "Saytni qo'shing, bergan kodini shu sahifaga yozing, keyin sitemap.xml manzilini yuboring."],
  ["Google xaritasi (Business Profile)", "https://business.google.com", "Har do'konni alohida qo'shing: manzil, telefon, ish vaqti va suratlar."],
  ["Yandex Webmaster", "https://webmaster.yandex.com", "Yandex'dan qidiradigan xaridorlar uchun."],
  ["Bing Webmaster Tools", "https://www.bing.com/webmasters", "Bing qidiruvi va Microsoft Copilot uchun."],
];

export default async function FindablePage() {
  const t = await getT();
  await requireStaff("owner");
  const [codes, gaps] = await Promise.all([getSearchCodes(), findGaps()]);
  const open = isOpenToSearch();
  return (
    <>
      <div className="page-head"><h1>{t("Google va AI")}</h1><span className={`status ${open ? "active" : "hidden"}`}>{open ? t("Qidiruvga ochiq") : t("Qidiruvdan yopiq")}</span></div>
      <p className="muted">{open
        ? t("Sayt Google, Yandex va AI yordamchilarga ochiq. Natija odatda bir necha haftada ko'rinadi, birinchi o'rinni hech kim kafolatlay olmaydi.")
        : t("Bu sinov sayti, tovar va narxlari namuna, shuning uchun qidiruvga chiqmaydi. Haqiqiy manzilga ko'chganda ochiladi.")}</p>
      <div className="columns main-first">
        <div className="stack">
          {gaps.length ? gaps.map((g) => (
            <section key={g.title} className="panel">
              <h2>{t("{title}: {n} ta", { title: t.say(g.title), n: g.items.length })}</h2>
              <p className="muted">{t.say(g.why)}</p>
              <ul className="history">{g.items.slice(0, SHOWN).map((x) => <li key={x.href + x.name}><Link className="link" href={x.href}>{x.name}</Link></li>)}</ul>
              {g.items.length > SHOWN && <p className="muted">{t("Yana {n} ta. Yuqoridagilarni to'ldirsangiz, keyingilari chiqadi.", { n: g.items.length - SHOWN })}</p>}
            </section>
          )) : <section className="panel"><h2>{t("Hammasi to'ldirilgan")}</h2><p>{t("Tovar, bo'lim va do'kon ma'lumotlarida bo'sh joy yo'q.")}</p></section>}
        </div>
        <div className="stack">
          <section className="panel">
            <h2>{t("Tasdiq kodlari")}</h2>
            <p className="muted">{t("Xizmat bergan kodni yoki butun meta qatorini qo'ying.")}</p>
            <ActionForm action={changeSearchCodes}>
              <label className="field"><span>Google</span><input name="google" autoComplete="off" defaultValue={codes.google} /></label>
              <label className="field"><span>Yandex</span><input name="yandex" autoComplete="off" defaultValue={codes.yandex} /></label>
              <label className="field"><span>Bing</span><input name="bing" autoComplete="off" defaultValue={codes.bing} /></label>
              <button className="button">{t("Saqlash")}</button>
            </ActionForm>
          </section>
          <section className="panel">
            <h2>{t("Sayt ochilgan kuni qilinadigan ishlar")}</h2>
            <ul className="history">{STEPS.map(([name, href, note]) => <li key={name}><a className="link" href={href} target="_blank" rel="noreferrer">{t.say(name)}</a><span>{t.say(note)}</span></li>)}</ul>
          </section>
        </div>
      </div>
    </>
  );
}
