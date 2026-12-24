import Link from "next/link";
import { Icon } from "@/components/icon";
import { FeedbackForm, NameField, PhoneField } from "@/components/shop/feedback-form";
import { InfoPage } from "@/components/shop/page";
import { formatPhone } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { getContacts } from "@/server/contacts";
import { submitContact } from "../actions";
import { pageMeta } from "@/server/seo";

export const generateMetadata = () => pageMeta({ path: "/aloqa", title: "Aloqa", description: "Savolingiz bormi? Bizga yozing yoki qo'ng'iroq qiling. Telefon, Telegram va do'konlar manzili." });

export default async function ContactPage() {
  const [contacts, stores] = await Promise.all([getContacts(), getStores()]);
  const telegram = contacts.operator || contacts.telegram;
  return (
    <InfoPage title="Aloqa">
      <div className="info-columns even">
        <section className="panel contacts">
          <h2>Bog'lanish</h2>
          {telegram && <a href={telegram} target="_blank" rel="noreferrer"><Icon name="send" /><span><b>Telegram</b>{telegram.replace("https://", "")}</span></a>}
          {contacts.instagram && <a href={contacts.instagram} target="_blank" rel="noreferrer"><Icon name="heart" /><span><b>Instagram</b>{contacts.instagram.replace("https://", "")}</span></a>}
          {contacts.phone && <a href={`tel:${contacts.phone}`}><Icon name="phone" /><span><b>Telefon</b>{formatPhone(contacts.phone)}</span></a>}
          <Link href="/dokonlar"><Icon name="store" /><span><b>Do'konlar</b>{stores.length} ta manzil</span></Link>
          <Link href="/savollar"><Icon name="info" /><span><b>Tayyor javoblar</b>Ko'p so'raladigan savollar</span></Link>
        </section>
        <section className="panel">
          <h2>Xabar yozing</h2>
          <FeedbackForm action={submitContact} button="Yuborish">
            <NameField /><PhoneField />
            <label className="field"><span>Xabar</span><textarea name="text" rows={4} required maxLength={2000} /></label>
          </FeedbackForm>
        </section>
      </div>
    </InfoPage>
  );
}
