import { InfoPage } from "./page";
import { Hint } from "./stars";

export const Legal = ({ title, parts }: { title: string; parts: [string, string][] }) => (
  <InfoPage title={title}>
    <div className="legal">
      <nav aria-label="Bo'limlar">{parts.map(([name], i) => <a key={name} href={`#b${i + 1}`}>{name}</a>)}</nav>
      <div>
        <Hint>Bu qoralama matn. Sayt rasman ochilishidan oldin yurist ko'rib chiqadi.</Hint>
        <section className="panel">{parts.map(([name, text], i) => <div key={name} id={`b${i + 1}`}><h2>{i + 1}. {name}</h2><p>{text}</p></div>)}</section>
      </div>
    </div>
  </InfoPage>
);
