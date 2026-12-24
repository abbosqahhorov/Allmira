import { AccountHome } from "@/components/shop/account";
import { CardRail } from "@/components/shop/card";
import { applyFilters, parseFilters } from "@/lib/filters";
import { mySizes } from "@/lib/prefs";
import { getAllCards, inStock } from "@/server/catalog";
import { bonusBalance } from "@/server/bonus";
import { currentCustomer, getAccount } from "@/server/customer-session";
import { getPrefs } from "@/server/prefs";
import { loginBot } from "@/server/telegram";
import { getT } from "@/server/i18n";

export default async function AccountPage() {
  const t = await getT();
  const [prefs, cards, customer, bot, me] = await Promise.all([getPrefs(), getAllCards(), getAccount(), loginBot(), currentCustomer()]);
  const bonus = me ? await bonusBalance(me.id) : 0;
  const fit = mySizes(prefs).length ? applyFilters(cards.filter(inStock), parseFilters({ mening: "1" }, mySizes(prefs))).slice(0, 10) : [];
  return (
    <>
      <AccountHome prefs={prefs} customer={customer} bonus={bonus} canSignIn={bot !== null} />
      {fit.length > 0 && <section><div className="section-head"><div><h2>{t("Sizga mos razmerda")}</h2></div></div><CardRail cards={fit} label={t("Sizga mos tovarlar")} /></section>}
    </>
  );
}
