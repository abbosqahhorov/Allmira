import { FeedbackForm, NameField, PhoneField } from "@/components/shop/feedback-form";
import { InfoPage } from "@/components/shop/page";
import { submitJob } from "../actions";

export const metadata = { title: "Ish joylari" };

const JOBS = ["Sotuvchi-maslahatchi", "Kuryer", "Operator"];

export default function JobsPage() {
  return (
    <InfoPage title="Ish joylari">
      <div className="info-columns even">
        <section className="panel">
          <h2>Bizda ishlang</h2>
          <p>Ariza qoldiring. Mos ish joyi ochilsa, sizga qo'ng'iroq qilamiz. Talablar va maoshni suhbatda aytamiz.</p>
          <ul className="bullets">{JOBS.map((j) => <li key={j}>{j}</li>)}</ul>
        </section>
        <section className="panel">
          <h2>Ariza qoldiring</h2>
          <FeedbackForm action={submitJob} button="Yuborish">
            <NameField /><PhoneField />
            <label className="field"><span>Lavozim</span><select name="topic">{JOBS.map((j) => <option key={j}>{j}</option>)}</select></label>
            <label className="field"><span>O'zingiz haqingizda qisqacha</span><textarea name="text" rows={4} maxLength={2000} /></label>
          </FeedbackForm>
        </section>
      </div>
    </InfoPage>
  );
}
