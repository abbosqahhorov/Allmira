import { ActionForm } from "@/components/admin/form";
import { requireStaff } from "@/server/session";
import { telegramStatus } from "@/server/telegram";
import { updateTelegram } from "../../stock-actions";

export const metadata = { title: "Sozlamalar" };

export default async function SettingsPage() {
  await requireStaff("owner");
  const telegram = await telegramStatus();
  return (
    <>
      <h1>Sozlamalar</h1>
      <section className="panel stack narrow">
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
    </>
  );
}
