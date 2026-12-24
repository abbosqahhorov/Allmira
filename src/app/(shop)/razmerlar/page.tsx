import { Answers } from "@/components/shop/faq-list";
import { InfoPage } from "@/components/shop/page";
import { SizeFinder } from "@/components/shop/size-finder";
import { ageText, BABY_SIZES, CHILD_SIZES, WOMEN_SIZES } from "@/lib/sizes";
import { faqTopic } from "@/server/faq";
import { pageMeta } from "@/server/seo";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => {
  const t = await getT();
  return pageMeta({ path: "/razmerlar", title: t("Razmer jadvali: ayollar, bolalar va chaqaloqlar"), description: t("Ayollar razmeri ko'krak, bel va son bo'yicha, bolalar razmeri yosh va bo'y bo'yicha santimetrda. Qanday o'lchash ham yozilgan.") });
};

const Table = ({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) => (
  <section className="panel">
    <h2>{title}</h2>
    <table className="size-table">
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map(([size, ...cells]) => <tr key={size}><th>{size}</th>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
    </table>
  </section>
);
const HOW = [
  ["Ko'krak", "Lentani eng keng joyidan, tortmasdan aylantiring."],
  ["Bel", "Eng ingichka joyidan o'lchang."],
  ["Son", "Oyoqni juftlab, eng keng joyidan o'lchang."],
  ["Bo'yi", "Bolani devorga tik turg'izib o'lchang."],
] as const;

export default async function SizesPage() {
  const t = await getT();
  const questions = await faqTopic("Razmer");
  return (
    <InfoPage title={t("Razmer jadvali")}>
      <div className="info-columns">
        <div className="stack">
          <Table title={t("Ayollar")} head={[t("Razmer"), t("Ko'krak, sm"), t("Bel, sm"), t("Son, sm")]} rows={WOMEN_SIZES.map((s) => [s.size, s.chest, s.waist, s.hips])} />
          <Table title={t("Bolalar")} head={[t("Razmer"), t("Yoshi"), t("Bo'yi, sm"), t("Bel, sm")]} rows={CHILD_SIZES.map((s) => [s.size, ageText(t, s.age), s.height, s.waist])} />
          <Table title={t("Chaqaloqlar")} head={[t("Razmer"), t("Yoshi"), t("Bo'yi, sm")]} rows={BABY_SIZES.map((s) => [s.size, ageText(t, s.age), s.height])} />
        </div>
        <section className="panel">
          <h2>{t("Qanday o'lchanadi")}</h2>
          <ol className="how">{HOW.map(([name, text]) => <li key={name}><b>{t(name)}</b>{t(text)}</li>)}</ol>
          <p>{t("Ayollar razmeri")}</p>
          <SizeFinder group="adult" options={WOMEN_SIZES.map((s, id) => ({ id, label: s.size, available: 1 }))} />
          <p>{t("Bola razmeri")}</p>
          <SizeFinder group="child" options={[...BABY_SIZES, ...CHILD_SIZES].map((s, id) => ({ id, label: s.size, available: 1 }))} />
        </section>
      </div>
      {questions.length > 0 && <section><h2>{t("Savol va javoblar")}</h2><Answers list={questions} /></section>}
    </InfoPage>
  );
}
