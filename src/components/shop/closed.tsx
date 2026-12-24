import type { ReactNode } from "react";
import type { Contacts } from "@/server/contacts";
import { getT } from "@/server/i18n";
import { Icon } from "../icon";

/** Texnik ishlar paytida butun sayt o'rniga chiqadi */
export async function ClosedPage({ logo, until, contacts }: { logo: ReactNode; until: string | null; contacts: Contacts }) {
  const t = await getT();
  return (
    <main className="closed">
      <div className="logo">{logo}</div>
      <div className="empty">
        <Icon name="clock" />
        <h1>{t("Saytni yangilayapmiz")}</h1>
        <p>{until ? t("Taxminan {time}da ochamiz.", { time: t.dateTime(new Date(until)) }) : t("Tez orada ochamiz.")} {t("Savatingiz va buyurtmalaringiz saqlanib turibdi.")}</p>
        {(contacts.telegram || contacts.phone) && <p>{t("Shoshilinch bo'lsa, bizga yozing yoki qo'ng'iroq qiling.")}</p>}
        <div className="button-row">
          {contacts.telegram && <a className="button" href={contacts.telegram} target="_blank" rel="noreferrer"><Icon name="send" /> Telegram</a>}
          {contacts.phone && <a className="button soft" href={`tel:${contacts.phone}`}>{t("Qo'ng'iroq")}</a>}
        </div>
      </div>
    </main>
  );
}
