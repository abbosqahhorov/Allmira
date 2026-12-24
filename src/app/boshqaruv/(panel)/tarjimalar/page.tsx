import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { OTHER_LANGS, type OtherLang } from "@/lib/i18n/core";
import { requireStaff } from "@/server/session";
import { countMissing, listPhrases, TEXT_GROUPS, type TextGroup } from "@/server/translations";
import { changeTranslations } from "../../setup-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Tarjimalar") });

const PER_PAGE = 20;
const NAMES: Record<OtherLang, string> = { ru: "Ruscha", en: "Inglizcha" };

export default async function TranslationsPage({ searchParams }: { searchParams: Promise<{ qism?: string; hammasi?: string; sahifa?: string }> }) {
  const t = await getT();
  await requireStaff("owner");
  const query = await searchParams;
  const group: TextGroup = query.qism && Object.hasOwn(TEXT_GROUPS, query.qism) ? (query.qism as TextGroup) : "tovarlar";
  const all = query.hammasi === "1";
  const [phrases, missing] = await Promise.all([listPhrases(group), countMissing()]);
  const list = all ? phrases : phrases.filter((p) => p.missing);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(query.sahifa) || 1));
  const shown = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const href = (g: string, every: boolean, n = 1) => `/boshqaruv/tarjimalar?qism=${g}${every ? "&hammasi=1" : ""}${n > 1 ? `&sahifa=${n}` : ""}`;
  return (
    <>
      <div className="page-head">
        <h1>{t("Tarjimalar")}</h1>
        <div className="buttons">{OTHER_LANGS.map((l) => <a key={l} className="button soft" href={`/${l}`} target="_blank">{t("{name} sayt", { name: t.say(NAMES[l]) })}</a>)}</div>
      </div>
      <p className="muted">{t("Tugma va xabarlar tarjimasi tayyor. Bu yerda o'zingiz yozgan nom va matnlar turadi. Tarjimasi yozilmagani saytda o'zbekcha chiqadi. O'zbekcha matnni o'zgartirsangiz, uni qaytadan tarjima qilasiz.")}</p>
      <nav className="tabs" aria-label={t("Qismlar")}>
        {(Object.keys(TEXT_GROUPS) as TextGroup[]).map((g) => <Link key={g} href={href(g, all)} aria-current={g === group ? "page" : undefined}>{t.say(TEXT_GROUPS[g])}<span>{missing[g] || t("tayyor")}</span></Link>)}
      </nav>
      <nav className="tabs" aria-label={t("Ko'rsatish")}>
        <Link href={href(group, false)} aria-current={all ? undefined : "page"}>{t("Tarjimasi yo'qlari")}</Link>
        <Link href={href(group, true)} aria-current={all ? "page" : undefined}>{t("Hammasi")}<span>{phrases.length}</span></Link>
      </nav>
      {shown.length ? (
        // key: boshqa sahifaga o'tganda maydonlar yangidan to'ladi
        <ActionForm key={`${group}-${all}-${shown[0]!.source}`} action={changeTranslations} className="stack">
          {shown.map((p, i) => {
            const rows = p.source.length > 60 ? Math.min(8, Math.ceil(p.source.length / 45) + 1) : 1;
            return (
              <section key={p.source} className="panel translation">
                <div><small className="muted">{t.say(p.where)}</small><p className="text">{p.source}</p><input type="hidden" name={`source-${i}`} value={p.source} /></div>
                {OTHER_LANGS.map((l) => (
                  <label key={l} className="field"><span>{t.say(NAMES[l])}</span><textarea name={`${l}-${i}`} lang={l} rows={rows} defaultValue={p.texts[l]} /></label>
                ))}
              </section>
            );
          })}
          <div className="panel save-bar"><button className="button">{t("Saqlash")}</button></div>
        </ActionForm>
      ) : <section className="panel"><b>{t("Hammasi tarjima qilingan")}</b><p className="muted">{t("Yangi tovar yoki matn qo'shsangiz, shu yerda chiqadi.")}</p></section>}
      {pages > 1 && (
        <nav className="tabs" aria-label={t("Sahifalar")}>
          {Array.from({ length: pages }, (_, i) => <Link key={i} href={href(group, all, i + 1)} aria-current={page === i + 1 ? "page" : undefined}>{i + 1}</Link>)}
        </nav>
      )}
    </>
  );
}
