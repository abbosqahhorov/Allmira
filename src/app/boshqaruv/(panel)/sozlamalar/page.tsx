import { ActionForm } from "@/components/admin/form";
import { formatPhone } from "@/lib/format";
import { getContacts } from "@/server/contacts";
import { getLateMinutes } from "@/server/lateness";
import { requireStaff } from "@/server/session";
import { telegramStatus } from "@/server/telegram";
import { updateContacts } from "../../inquiry-actions";
import { changeLateMinutes } from "../../setup-actions";
import { updateTelegram } from "../../stock-actions";

export const metadata = { title: "Sozlamalar" };

export default async function SettingsPage() {
  await requireStaff("owner");
  const [telegram, contacts, late] = await Promise.all([telegramStatus(), getContacts(), getLateMinutes()]);
  return (
    <>
      <h1>Sozlamalar</h1>
      <div className="halves">
      <section className="panel stack">
        <div className="page-head"><h2>Telegram xabarlari</h2>{telegram?.chatTitle && <span className="status active">Ulangan</span>}</div>
        <p>Yangi buyurtma, almashtirish so'rovi, ko'chirishdagi farq va tugagan sanoq haqida xodimlar guruhiga xabar keladi.</p>
        {!telegram && (
          <>
            <ol className="guide">
              <li>Telegram'da <a className="link" href="https://t.me/BotFather" target="_blank" rel="noreferrer">BotFather</a>ni oching va /newbot deb yozing.</li>
              <li>Botga nom bering. BotFather sizga uzun kalit yuboradi.</li>
              <li>Kalitni nusxalab, shu yerga qo'ying. Uni boshqa hech kimga bermang.</li>
            </ol>
            <ActionForm action={updateTelegram}>
              <input type="hidden" name="action" value="connect" />
              <label className="field"><span>Bot kaliti</span><input name="token" type="password" autoComplete="off" required /></label>
              <button className="button">Ulash</button>
            </ActionForm>
          </>
        )}
        {telegram && (
          <>
            <p>Bot: <b>@{telegram.bot}</b><br />Guruh: <b>{telegram.chatTitle ?? "hali tanlanmagan"}</b></p>
            <ActionForm action={updateTelegram}>
              <input type="hidden" name="action" value="group" />
              <p>Botni xodimlar guruhiga qo'shing, guruhda /start deb yozing, keyin tugmani bosing.</p>
              <button className={`button ${telegram.chatTitle ? "soft" : ""}`}>{telegram.chatTitle ? "Boshqa guruhga ulash" : "Guruhni topish"}</button>
            </ActionForm>
            <details>
              <summary className="link">Telegram'ni uzish</summary>
              <ActionForm action={updateTelegram}><input type="hidden" name="action" value="disconnect" /><button className="button danger">Uzish</button></ActionForm>
            </details>
          </>
        )}
      </section>
      <section className="panel stack">
        <h2>Saytdagi aloqa</h2>
        <p>Bo'sh qoldirilgan maydon saytda ko'rinmaydi.</p>
        <ActionForm action={updateContacts}>
          <label className="field"><span>Telegram kanal</span><input name="telegram" defaultValue={contacts.telegram} placeholder="t.me/kanal_nomi" /></label>
          <label className="field"><span>Operator Telegram'i</span><input name="operator" defaultValue={contacts.operator} placeholder="t.me/operator_nomi" /></label>
          <label className="field"><span>Instagram</span><input name="instagram" defaultValue={contacts.instagram} placeholder="instagram.com/sahifa_nomi" /></label>
          <label className="field"><span>Telefon</span><input name="phone" type="tel" defaultValue={contacts.phone && formatPhone(contacts.phone)} placeholder="+998 90 123 45 67" /></label>
          <button className="button">Saqlash</button>
        </ActionForm>
      </section>
      <section className="panel stack">
        <h2>Kechikkan buyurtma</h2>
        <p>Yangi buyurtma shuncha vaqt tasdiqlanmasa, qizil bilan ajraladi va bildirishnomalarda chiqadi.</p>
        <ActionForm action={changeLateMinutes}>
          <div className="inline"><label className="field"><span>Necha daqiqadan keyin</span><input name="minutes" inputMode="numeric" required defaultValue={late} /></label><button className="button">Saqlash</button></div>
        </ActionForm>
      </section>
      </div>
    </>
  );
}
