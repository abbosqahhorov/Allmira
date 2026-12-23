import { AccountHome } from "@/components/shop/account";
import { CardRail } from "@/components/shop/card";
import { applyFilters, parseFilters } from "@/lib/filters";
import { mySizes } from "@/lib/prefs";
import { getAllCards, inStock } from "@/server/catalog";
import { getPrefs } from "@/server/prefs";

export default async function AccountPage() {
  const [prefs, cards] = await Promise.all([getPrefs(), getAllCards()]);
  const fit = mySizes(prefs).length ? applyFilters(cards.filter(inStock), parseFilters({ mening: "1" }, mySizes(prefs))).slice(0, 10) : [];
  return (
    <>
      <AccountHome prefs={prefs} />
      {fit.length > 0 && <section><div className="section-head"><div><h2>Sizga mos razmerda</h2></div></div><CardRail cards={fit} label="Sizga mos tovarlar" /></section>}
    </>
  );
}
