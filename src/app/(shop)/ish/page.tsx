import { FeedbackForm, NameField, PhoneField } from "@/components/shop/feedback-form";
import { InfoPage } from "@/components/shop/page";
import { getPageText, getShownText } from "@/server/site";
import { submitJob } from "../actions";
import { pageMeta } from "@/server/seo";
import { getT } from "@/server/i18n";

export async function generateMetadata() {
  const t = await getT();
  const { parts } = await getShownText("ish");
  return pageMeta({ path: "/ish", title: t("Ish joylari"), description: `${parts[0]!.title}. ${parts[0]!.text}` });
}

export default async function JobsPage() {
  const t = await getT();
  const [{ parts: [main, ...jobs] }, source] = await Promise.all([getShownText("ish"), getPageText("ish")]);
  return (
    <InfoPage title={t("Ish joylari")}>
      <div className="info-columns even">
        <section className="panel">
          <h2>{main!.title}</h2>
          <p className="text">{main!.text}</p>
          <ul className="bullets">{jobs.map((j) => <li key={j.title}>{j.title}{j.text && <span className="text muted">{j.text}</span>}</li>)}</ul>
        </section>
        <section className="panel">
          <h2>{t("Ariza qoldiring")}</h2>
          <FeedbackForm action={submitJob} button={t("Yuborish")}>
            <NameField /><PhoneField />
            <label className="field"><span>{t("Lavozim")}</span><select name="topic">{jobs.length ? jobs.map((j, i) => <option key={j.title} value={source.parts[i + 1]?.title}>{j.title}</option>) : <option value="Boshqa">{t("Boshqa")}</option>}</select></label>
            <label className="field"><span>{t("O'zingiz haqingizda qisqacha")}</span><textarea name="text" rows={4} maxLength={2000} /></label>
          </FeedbackForm>
        </section>
      </div>
    </InfoPage>
  );
}
