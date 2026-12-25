import Link from "next/link";
import { ActionForm } from "@/components/admin/form";
import { bonusFor, bonusLimit } from "@/lib/offers";
import { getBonusRules } from "@/server/bonus";
import { getReminderOn } from "@/server/cart-reminders";
import { requireStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";
import { changeBonusRules, changeReminder } from "../../manage-actions";

export const generateMetadata = async () => ({ title: (await getT())("Bonus va eslatma") });
const EXAMPLE = 400_000;

export default async function BonusPage() {
  const t = await getT();
  await requireStaff("owner");
  const [rules, reminder] = await Promise.all([getBonusRules(), getReminderOn()]);
  return (
    <>
      <div className="page-head"><h1>{t("Bonus va eslatma")}</h1><Link className="button soft" href="/boshqaruv/hisobot?bolim=bonus&kun=30">{t("Natijasini ko'rish")}</Link></div>
      <div className="halves">
        <section className="panel stack">
          <div className="page-head"><h2>{t("Bonus tizimi")}</h2><span className={`status ${rules.on ? "active" : "cancelled"}`}>{rules.on ? t("Ishlayapti") : t("To'xtatilgan")}</span></div>
          <p>{t("Tovar topshirilganda mijozga bonus yoziladi. Keyingi xaridda u bonusni pul o'rnida ishlatadi: 1 bonus = 1 so'm.")}</p>
          <ActionForm action={changeBonusRules}>
            <label className="check"><input type="checkbox" name="on" defaultChecked={rules.on} /> {t("Bonus berilsin va ishlatilsin")}</label>
            <label className="field"><span>{t("Xariddan necha foiz bonus beriladi")}</span><input name="percent" inputMode="numeric" required defaultValue={rules.percent} /></label>
            <label className="field"><span>{t("Xaridning ko'pi bilan necha foizi bonusdan to'lanadi")}</span><input name="share" inputMode="numeric" required defaultValue={rules.share} /></label>
            <label className="field"><span>{t("Bonus necha kun yashaydi")}</span><input name="days" inputMode="numeric" required defaultValue={rules.days} /></label>
            <label className="field"><span>{t("Suratli sharh uchun bonus (0 bo'lsa, berilmaydi)")}</span><input name="review" inputMode="numeric" defaultValue={rules.review} /></label>
            <button className="button">{t("Saqlash")}</button>
          </ActionForm>
          <p className="muted">{t("Hozirgi qoidada {sum}lik xariddan {earn} bonus beriladi. Shunday xaridda ko'pi bilan {spend} bonusdan to'lanadi.", { sum: t.som(EXAMPLE), earn: bonusFor({ ...rules, on: true }, EXAMPLE).toLocaleString("ru-RU"), spend: t.som(bonusLimit({ ...rules, on: true }, EXAMPLE, EXAMPLE)) })}</p>
          <p className="muted">{t("To'xtatsangiz, mijozlardagi bonus o'chmaydi, faqat ishlatib bo'lmaydi.")}</p>
        </section>
        <section className="panel stack">
          <div className="page-head"><h2>{t("Savatda qolgan tovarni eslatish")}</h2><span className={`status ${reminder ? "active" : "cancelled"}`}>{reminder ? t("Ishlayapti") : t("To'xtatilgan")}</span></div>
          <p>{t("Savatga tovar solib, buyurtma bermagan mijozga har kuni soat 11 larda Telegram'dan eslatiladi. Bir kishiga haftasiga ko'pi bilan bitta xabar boradi.")}</p>
          <p className="muted">{t("Faqat saytga Telegram orqali kirgan mijozga boradi. Mijoz istasa, eslatmani o'zi o'chirib qo'yadi.")}</p>
          <ActionForm action={changeReminder}>
            <label className="check"><input type="checkbox" name="on" defaultChecked={reminder} /> {t("Eslatma yuborilsin")}</label>
            <button className="button">{t("Saqlash")}</button>
          </ActionForm>
        </section>
      </div>
    </>
  );
}
