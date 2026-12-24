import { Icon } from "@/components/icon";
import { FeedbackForm, NameField, PhoneField } from "@/components/shop/feedback-form";
import { InfoPage } from "@/components/shop/page";
import { formatPhone } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { getContacts } from "@/server/contacts";
import { submitContact } from "../actions";
import { pageMeta } from "@/server/seo";
import { Link } from "@/components/shop/i18n";
import { getT } from "@/server/i18n";

export const generateMetadata = async () => {
  const t = await getT();
  return pageMeta({ path: "/aloqa", title: t("Aloqa"), description: t("Savolingiz bormi? Bizga yozing yoki qo'ng'iroq qiling. Telefon, Telegram va do'konlar manzili.") });
};

export default async function ContactPage() {
  const t = await getT();
  const [contacts, stores] = await Promise.all([getContacts(), getStores()]);
  const telegram = contacts.operator || contacts.telegram;
  return (
    <InfoPage title={t("Aloqa")}>
      <div className="info-columns even">
        <section className="panel contacts">
          <h2>{t("Bog'lanish")}</h2>
          {telegram && <a href={telegram} target="_blank" rel="noreferrer"><Icon name="send" /><span><b>Telegram</b>{telegram.replace("https://", "")}</span></a>}
          {contacts.instagram && <a href={contacts.instagram} target="_blank" rel="noreferrer"><Icon name="heart" /><span><b>Instagram</b>{contacts.instagram.replace("https://", "")}</span></a>}
          {contacts.phone && <a href={`tel:${contacts.phone}`}><Icon name="phone" /><span><b>{t("Telefon")}</b>{formatPhone(contacts.phone)}</span></a>}
          <Link href="/dokonlar"><Icon name="store" /><span><b>{t("Do'konlar")}</b>{t("{n} ta manzil", { n: stores.length })}</span></Link>
          <Link href="/savollar"><Icon name="info" /><span><b>{t("Tayyor javoblar")}</b>{t("Ko'p so'raladigan savollar")}</span></Link>
        </section>
        <section className="panel">
          <h2>{t("Xabar yozing")}</h2>
          <FeedbackForm action={submitContact} button={t("Yuborish")}>
            <NameField /><PhoneField />
            <label className="field"><span>{t("Xabar")}</span><textarea name="text" rows={4} required maxLength={2000} /></label>
          </FeedbackForm>
        </section>
      </div>
    </InfoPage>
  );
}
