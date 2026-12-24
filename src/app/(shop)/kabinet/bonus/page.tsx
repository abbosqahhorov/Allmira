import Link from "next/link";
import { tashkentDay } from "@/lib/format";
import { BONUS_KIND, bonusBalance, bonusHistory, getBonusRules, nextExpiry } from "@/server/bonus";
import { getReminderOn } from "@/server/cart-reminders";
import { currentCustomer } from "@/server/customer-session";
import { getT } from "@/server/i18n";
import { switchCartNews } from "../kirish/actions";

export const generateMetadata = async () => ({ title: (await getT())("Bonusim") });

export default async function BonusPage() {
  const [t, rules, customer, reminder] = await Promise.all([getT(), getBonusRules(), currentCustomer(), getReminderOn()]);
  const number = (n: number) => n.toLocaleString("ru-RU");
  const [balance, history, next] = customer ? await Promise.all([bonusBalance(customer.id), bonusHistory(customer.id), nextExpiry(customer.id)]) : [0, [], null];
  return (
    <>
      <h1>{t("Bonusim")}</h1>
      {customer ? (
        <div className="panel bonus-card">
          <span>{t("Balansda")}</span><b>{number(balance)}</b>
          {next && <small>{t("{n} bonus {day}gacha amal qiladi", { n: number(next.left), day: t.day(tashkentDay(next.at)) })}</small>}
        </div>
      ) : (
        <div className="panel sign-in-card"><span><b>{t("Bonusingizni ko'rish uchun kiring")}</b>{t("Telegram orqali kiring, parol kerak emas.")}</span><Link className="button" href="/kabinet/kirish">{t("Kirish")}</Link></div>
      )}
      <section className="panel">
        <h2>{t("Bonus qanday ishlaydi")}</h2>
        {rules.on ? (
          <ul className="plain-list">
            <li>{t("Har xariddan {n}% bonus yig'asiz. U tovarni olganingizda yoziladi.", { n: rules.percent })}</li>
            <li>{t("1 bonus = 1 so'm. Keyingi xaridning {n}% gacha qismini bonusdan to'laysiz.", { n: rules.share })}</li>
            <li>{t("Bonus {n} kun amal qiladi.", { n: rules.days })}</li>
            <li>{t("Tovar qaytarilsa, unga ishlatilgan bonus qaytadi, u uchun berilgani ayiriladi.")}</li>
          </ul>
        ) : <p>{t("Bonus hozircha to'xtatilgan. Yig'ganingiz saqlanadi.")}</p>}
      </section>
      {history.length > 0 && (
        <section className="panel">
          <h2>{t("Tarixi")}</h2>
          <ul className="bonus-log">{history.map(({ entry }) => (
            <li key={entry.id}>
              <span><b>{t(BONUS_KIND[entry.kind])}</b><small>{t.day(tashkentDay(entry.createdAt))}{entry.orderId && `, ${t("Buyurtma № {id}", { id: entry.orderId })}`}</small></span>
              <b className={entry.amount < 0 ? "minus" : "plus"}>{entry.amount > 0 ? "+" : "−"}{number(Math.abs(entry.amount))}</b>
            </li>
          ))}</ul>
        </section>
      )}
      {customer && reminder && (
        <section className="panel stack">
          <h2>{t("Savat eslatmasi")}</h2>
          <p>{customer.cartMuted ? t("Eslatma o'chirilgan.") : t("Savatingizda tovar qolib ketsa, botdan bir marta eslatamiz. Haftasiga bittadan oshmaydi.")}</p>
          <form action={switchCartNews.bind(null, customer.cartMuted)}><button className="button soft">{customer.cartMuted ? t("Xabarni yoqish") : t("Xabarni to'xtatish")}</button></form>
        </section>
      )}
    </>
  );
}
