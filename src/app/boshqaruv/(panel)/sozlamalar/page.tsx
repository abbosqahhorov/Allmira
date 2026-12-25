import { DateInput } from "@/components/admin/date-input";
import { ActionForm } from "@/components/admin/form";
import { formatPhone, tashkentDay } from "@/lib/format";
import { getClosing } from "@/server/closed";
import { getContacts } from "@/server/contacts";
import { getLateMinutes } from "@/server/lateness";
import { eveningLinked } from "@/server/evening";
import { requireStaff } from "@/server/session";
import { telegramStatus } from "@/server/telegram";
import { updateContacts } from "../../inquiry-actions";
import { changeClosing, changeLateMinutes } from "../../setup-actions";
import { connectReport, updateTelegram } from "../../stock-actions";
import { getT } from "@/server/staff-i18n";

export const generateMetadata = async () => ({ title: (await getT())("Sozlamalar") });

export default async function SettingsPage() {
  const t = await getT();
  const actor = await requireStaff("owner");
  const [telegram, contacts, late, closing, linked] = await Promise.all([telegramStatus(), getContacts(), getLateMinutes(), getClosing(), eveningLinked(actor.id)]);
  return (
    <>
      <h1>{t("Sozlamalar")}</h1>
      <div className="halves">
      <section className="panel stack">
        <div className="page-head"><h2>{t("Telegram xabarlari")}</h2>{telegram?.chatTitle && <span className="status active">{t("Ulangan")}</span>}</div>
        <p>{t("Yangi buyurtma, almashtirish so'rovi, kam qolgan tovar, ko'chirishdagi farq va tugagan sanoq haqida xodimlar guruhiga xabar keladi. Xaridor ham shu bot orqali kabinetiga kiradi va buyurtmasi holatini bilib turadi.")}</p>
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
            {telegram.login && (
              <ActionForm action={updateTelegram}>
                <h3>{t("Telegram ichidagi do'kon")}</h3>
                <p>{telegram.shop
                  ? t("Yoqilgan. Xaridor botdagi “Do'kon” tugmasini bossa, sayt Telegram ichida ochiladi va kabinetiga kodsiz kiradi. Buyurtma xabarlari ham shu yerda ochiladi.")
                  : t("Yoqsangiz, botda “Do'kon” tugmasi chiqadi: sayt Telegram ichida ochiladi, xaridor kabinetiga kodsiz kiradi.")}</p>
                <div className="buttons"><button className={`button ${telegram.shop ? "soft" : ""}`} name="action" value={telegram.shop ? "shop-off" : "shop-on"}>{telegram.shop ? t("O'chirish") : t("Yoqish")}</button></div>
              </ActionForm>
            )}
            {telegram.login && (
              <div className="stack">
                <h3>{t("Kechki hisobot")}</h3>
                <p>{t("Har kuni 21:00 dan 22:00 gacha kunlik savdo shaxsiy Telegram'ingizga keladi. Guruhga yozilmaydi.")}</p>
                {linked ? (
                  <ActionForm action={updateTelegram}>
                    <div className="buttons">
                      <button className="button soft" name="action" value="report">{t("Hozir yuborib ko'rish")}</button>
                      <button className="button soft" name="action" value="report-off">{t("Hisobotni to'xtatish")}</button>
                    </div>
                  </ActionForm>
                ) : <ActionForm action={connectReport}><button className="button">{t("Telegram'imga ulash")}</button><p className="muted">{t("Bot ochiladi, unda Start tugmasini bosing.")}</p></ActionForm>}
              </div>
            )}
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
        <div className="page-head"><h2>{t("Texnik ishlar")}</h2>{closing && <span className="status failed">{t("Sayt yopiq")}</span>}</div>
        <p>{closing
          ? closing.until ? t("Sayt {time}da o'zi ochiladi. Xaridor hozir buyurtma bera olmaydi, siz shu brauzerda saytni ko'raverasiz.", { time: t.dateTime(new Date(closing.until)) }) : t("Sayt siz ochmaguningizcha yopiq turadi. Xaridor hozir buyurtma bera olmaydi, siz shu brauzerda saytni ko'raverasiz.")
          : t("Saytni vaqtincha yopsangiz, xaridorga qachon ochilishi va aloqa ko'rinadi. Boshqaruv ishlayveradi.")}</p>
        <ActionForm action={changeClosing}>
          <input type="hidden" name="action" value={closing ? "open" : "close"} />
          {!closing && <label className="field"><span>{t("Qachongacha (Toshkent vaqti, shart emas)")}</span><DateInput name="until" min={tashkentDay()} time /></label>}
          <button className={closing ? "button" : "button danger"}>{closing ? t("Saytni qayta ochish") : t("Saytni yopish")}</button>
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
