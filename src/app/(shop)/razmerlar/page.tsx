import { InfoPage } from "@/components/shop/page";
import { SizeFinder } from "@/components/shop/size-finder";
import { BABY_SIZES, CHILD_SIZES, WOMEN_SIZES } from "@/lib/sizes";
import { pageMeta } from "@/server/seo";

export const generateMetadata = () => pageMeta({ path: "/razmerlar", title: "Razmer jadvali: ayollar, bolalar va chaqaloqlar", description: "Ayollar razmeri ko'krak, bel va son bo'yicha, bolalar razmeri yosh va bo'y bo'yicha santimetrda. Qanday o'lchash ham yozilgan." });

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
];

export default function SizesPage() {
  return (
    <InfoPage title="Razmer jadvali">
      <div className="info-columns">
        <div className="stack">
          <Table title="Ayollar" head={["Razmer", "Ko'krak, sm", "Bel, sm", "Son, sm"]} rows={WOMEN_SIZES.map((s) => [s.size, s.chest, s.waist, s.hips])} />
          <Table title="Bolalar" head={["Razmer", "Yoshi", "Bo'yi, sm", "Bel, sm"]} rows={CHILD_SIZES.map((s) => [s.size, s.age, s.height, s.waist])} />
          <Table title="Chaqaloqlar" head={["Razmer", "Yoshi", "Bo'yi, sm"]} rows={BABY_SIZES.map((s) => [s.size, s.age, s.height])} />
        </div>
        <section className="panel">
          <h2>Qanday o'lchanadi</h2>
          <ol className="how">{HOW.map(([name, text]) => <li key={name}><b>{name}</b>{text}</li>)}</ol>
          <p>Ayollar razmeri</p>
          <SizeFinder group="adult" options={WOMEN_SIZES.map((s, id) => ({ id, label: s.size, available: 1 }))} />
          <p>Bola razmeri</p>
          <SizeFinder group="child" options={[...BABY_SIZES, ...CHILD_SIZES].map((s, id) => ({ id, label: s.size, available: 1 }))} />
        </section>
      </div>
    </InfoPage>
  );
}
