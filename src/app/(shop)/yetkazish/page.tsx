import { Answers } from "@/components/shop/faq-list";
import { InfoPage } from "@/components/shop/page";
import { getZones } from "@/server/content";
import { faqTopic } from "@/server/faq";
import { getShownText } from "@/server/site";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export async function generateMetadata() {
  const t = await getT();
  const [zones, { parts }] = await Promise.all([getZones(), getShownText("yetkazish")]);
  return pageMeta({ path: "/yetkazish", title: t("Yetkazish va to'lov"), description: `${zones.slice(0, 2).map((z) => `${z.name}: ${t.som(z.price)}, ${t.days(z)}.`).join(" ")} ${parts[1]!.text}` });
}

export default async function DeliveryPage() {
  const t = await getT();
  const [zones, { parts }] = await Promise.all([getZones(), getShownText("yetkazish")]);
  const questions = [...await faqTopic("Yetkazish"), ...await faqTopic("To'lov")];
  const hasFree = zones.some((z) => z.freeFrom !== null);
  return (
    <InfoPage title={t("Yetkazish va to'lov")}>
      <section className="panel">
        <h2>{t("Hududlar va narxlar")}</h2>
        <table className="size-table zones">
          <thead><tr><th>{t("Hudud")}</th><th>{t("Muddati")}</th>{hasFree && <th>{t("Bepul")}</th>}<th>{t("Narxi")}</th></tr></thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z.id}><th>{z.name}</th><td>{t.days(z)}</td>{hasFree && <td>{z.freeFrom === null ? "" : t("{som}dan", { som: t.som(z.freeFrom) })}</td>}<td>{t.som(z.price)}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
      <div className="two">
        {parts.map((p) => <section key={p.title} className="panel"><h2>{p.title}</h2><p className="text">{p.text}</p></section>)}
      </div>
      {questions.length > 0 && <section><h2>{t("Savol va javoblar")}</h2><Answers list={questions} /></section>}
      <Link className="button soft" href="/shahar">{t("Hududimni tanlash")}</Link>
    </InfoPage>
  );
}
