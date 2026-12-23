import { FeedbackForm, NameField, PhoneField } from "@/components/shop/feedback-form";
import { InfoPage } from "@/components/shop/page";
import { getShownText } from "@/server/site";
import { submitJob } from "../actions";

export const metadata = { title: "Ish joylari" };

export default async function JobsPage() {
  const { parts: [main, ...jobs] } = await getShownText("ish");
  return (
    <InfoPage title="Ish joylari">
      <div className="info-columns even">
        <section className="panel">
          <h2>{main!.title}</h2>
          <p className="text">{main!.text}</p>
          <ul className="bullets">{jobs.map((j) => <li key={j.title}>{j.title}{j.text && <span className="text muted">{j.text}</span>}</li>)}</ul>
        </section>
        <section className="panel">
          <h2>Ariza qoldiring</h2>
          <FeedbackForm action={submitJob} button="Yuborish">
            <NameField /><PhoneField />
            <label className="field"><span>Lavozim</span><select name="topic">{jobs.length ? jobs.map((j) => <option key={j.title}>{j.title}</option>) : <option>Boshqa</option>}</select></label>
            <label className="field"><span>O'zingiz haqingizda qisqacha</span><textarea name="text" rows={4} maxLength={2000} /></label>
          </FeedbackForm>
        </section>
      </div>
    </InfoPage>
  );
}
