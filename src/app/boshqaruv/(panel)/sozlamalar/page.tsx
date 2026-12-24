import { ActionForm } from "@/components/admin/form";
import { formatPhone } from "@/lib/format";
import { getContacts } from "@/server/contacts";
import { getLateMinutes } from "@/server/lateness";
import { requireStaff } from "@/server/session";
import { telegramStatus } from "@/server/telegram";
import { updateContacts } from "../../inquiry-actions";
import { changeLateMinutes } from "../../setup-actions";
import { updateTelegram } from "../../stock-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Sozlamalar") });

export default async function SettingsPage() {
  const t = await getT();
  await requireStaff("owner");
  const [telegram, contacts, late] = await Promise.all([telegramStatus(), getContacts(), getLateMinutes()]);
  return (
    <>
      <h1>{t("Sozlamalar")}</h1>
      <div className="halves">
      <section className="panel stack">
        <div className="page-head"><h2>{t("Telegram xabarlari")}</h2>{telegram?.chatTitle && <span className="status active">{t("Ulangan")}</span>}</div>
        <p>{t("Yangi buyurtma, almashtirish so'rovi, ko'chirishdagi farq va tugagan sanoq haqida xodimlar guruhiga xabar keladi. Xaridor ham shu bot orqali kabinetiga kiradi.")}</p>
        {!telegram && (
          <>
            <ol className="guide">
              <li>{t.rich("Telegram'da {link}ni oching va /newbot deb yozing.", { link: <a key="link" className="link" href="https://t.me/BotFather" target="_blank" rel="noreferrer">BotFather</a> })}</li>
              <li>{t("Botga nom bering. BotFather sizga uzun kalit yuboradi.")}</li>
              <li>{t("Kalitni nusxalab, shu yerga qo'ying. Uni boshqa hech kimga bermang.")}</li>
            </ol>
            <ActionForm action={updateTelegram}>
              <input type="hidden" name="action" value="connect" />
              <label className="field"><span>{t("Bot kaliti")}</span><input name="token" type="password" autoComplete="off" required /></label>
              <button className="button">{t("Ulash")}</button>
            </ActionForm>
          </>
        )}
        {telegram && (
          <>
            <p>
              {t("Bot:")} <a className="link" href={`https://t.me/${telegram.bot}`} target="_blank" rel="noreferrer">@{telegram.bot}</a><br />
              {t("Guruh:")} <b>{telegram.chatTitle ?? t("hali tanlanmagan")}</b><br />
              {t("Xaridorning Telegram orqali kirishi:")} <b>{telegram.login ? t("ishlaydi") : t("o'chiq")}</b>
            </p>
            <ActionForm action={updateTelegram}>
              <input type="hidden" name="action" value="group" />
              <input type="hidden" name="chatId" value={telegram.seen?.id ?? ""} />
              <p>{telegram.seen
                ? <>{t("Bot “{title}” guruhiga qo'shildi. Bu xodimlar guruhi bo'lsa, tugmani bosing.", { title: telegram.seen.title })}</>
                : <>{telegram.chatTitle ? t("Boshqa guruhga o'tkazish uchun @{bot} botini xodimlar guruhiga qo'shing, keyin tugmani bosing.", { bot: telegram.bot }) : t("Xabar kelishi uchun @{bot} botini xodimlar guruhiga qo'shing, keyin tugmani bosing.", { bot: telegram.bot })}</>}</p>
              <button className={`button ${telegram.chatTitle && !telegram.seen ? "soft" : ""}`}>{telegram.seen ? t("Shu guruhni ulash") : t("Guruhni topish")}</button>
            </ActionForm>
            <details>
              <summary className="link">{t("Kalitni almashtirish")}</summary>
              <ActionForm action={updateTelegram} resetOnOk>
                <input type="hidden" name="action" value="connect" />
                <label className="field"><span>{t("Yangi bot kaliti")}</span><input name="token" type="password" autoComplete="off" required /></label>
                <button className="button">{t("Almashtirish")}</button>
              </ActionForm>
            </details>
            <details>
              <summary className="link">{t("Telegram'ni uzish")}</summary>
              <ActionForm action={updateTelegram}><input type="hidden" name="action" value="disconnect" /><button className="button danger">{t("Uzish")}</button></ActionForm>
            </details>
          </>
        )}
      </section>
      <section className="panel stack">
        <h2>{t("Saytdagi aloqa")}</h2>
        <p>{t("Bo'sh qoldirilgan maydon saytda ko'rinmaydi.")}</p>
        <ActionForm action={updateContacts}>
          <label className="field"><span>{t("Telegram kanal")}</span><input name="telegram" defaultValue={contacts.telegram} placeholder="t.me/kanal_nomi" /></label>
          <label className="field"><span>{t("Operator Telegram'i")}</span><input name="operator" defaultValue={contacts.operator} placeholder="t.me/operator_nomi" /></label>
          <label className="field"><span>Instagram</span><input name="instagram" defaultValue={contacts.instagram} placeholder="instagram.com/sahifa_nomi" /></label>
          <label className="field"><span>{t("Telefon")}</span><input name="phone" type="tel" defaultValue={contacts.phone && formatPhone(contacts.phone)} placeholder="+998 90 123 45 67" /></label>
          <button className="button">{t("Saqlash")}</button>
        </ActionForm>
      </section>
      <section className="panel stack">
        <h2>{t("Kechikkan buyurtma")}</h2>
        <p>{t("Yangi buyurtma shuncha vaqt tasdiqlanmasa, qizil bilan ajraladi va bildirishnomalarda chiqadi.")}</p>
        <ActionForm action={changeLateMinutes}>
          <div className="inline"><label className="field"><span>{t("Necha daqiqadan keyin")}</span><input name="minutes" inputMode="numeric" required defaultValue={late} /></label><button className="button">{t("Saqlash")}</button></div>
        </ActionForm>
      </section>
      </div>
    </>
  );
}
