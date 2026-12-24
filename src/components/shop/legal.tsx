import type { TextPart } from "@/lib/page-texts";
import { InfoPage } from "./page";
import { Hint } from "./stars";
import { getT } from "@/server/i18n";

export const Legal = async ({ title, parts, approved }: { title: string; parts: TextPart[]; approved: boolean }) => {
  const t = await getT();
  return (
    <InfoPage title={title}>
      <div className="legal">
        <nav aria-label={t("Bo'limlar")}>{parts.map(({ title: name }, i) => <a key={i} href={`#b${i + 1}`}>{name}</a>)}</nav>
        <div>
          {!approved && <Hint>{t("Bu qoralama matn. Sayt rasman ochilishidan oldin yurist ko'rib chiqadi.")}</Hint>}
          <section className="panel">{parts.map(({ title: name, text }, i) => <div key={i} id={`b${i + 1}`}><h2>{i + 1}. {name}</h2><p className="text">{text}</p></div>)}</section>
        </div>
      </div>
    </InfoPage>
  );
};
