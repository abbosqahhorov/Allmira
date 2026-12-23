import { ActionForm } from "@/components/admin/form";
import { formatPhone } from "@/lib/format";
import { getStores } from "@/server/catalog";
import { getContacts } from "@/server/contacts";
import { requireStaff } from "@/server/session";
import { telegramStatus } from "@/server/telegram";
import { updateContacts, updateStore } from "../../inquiry-actions";
import { updateTelegram } from "../../stock-actions";

export const metadata = { title: "Sozlamalar" };

export default async function SettingsPage() {
  await requireStaff("owner");
  const [telegram, contacts, stores] = await Promise.all([telegramStatus(), getContacts(), getStores()]);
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
      <section className="panel stack narrow">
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
      <section className="panel stack narrow">
        <h2>Do'konlar</h2>
        {stores.map((s) => (
          <details key={s.id}>
            <summary className="link">{s.name}</summary>
            <ActionForm action={updateStore.bind(null, s.id)}>
              <label className="field"><span>Nomi</span><input name="name" required maxLength={80} defaultValue={s.name} /></label>
              <label className="field"><span>Manzil</span><input name="address" maxLength={200} defaultValue={s.address} /></label>
              <label className="field"><span>Mo'ljal</span><input name="landmark" maxLength={200} defaultValue={s.landmark} /></label>
              <label className="field"><span>Ish vaqti</span><input name="hours" maxLength={80} defaultValue={s.hours} placeholder="Har kuni 9:00 dan 21:00 gacha" /></label>
              <label className="field"><span>Telefon</span><input name="phone" type="tel" maxLength={30} defaultValue={s.phone} /></label>
              <label className="field"><span>Xaritadagi havola</span><input name="mapUrl" type="url" defaultValue={s.mapUrl} placeholder="https://yandex.uz/maps/..." /></label>
              <button className="button">Saqlash</button>
            </ActionForm>
          </details>
        ))}
      </section>
    </>
  );
}
