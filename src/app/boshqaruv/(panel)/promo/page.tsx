import { DateInput } from "@/components/admin/date-input";
import { ActionForm } from "@/components/admin/form";
import { formatNumber, tashkentDay } from "@/lib/format";
import { listPromos, type Promo } from "@/server/promo";
import { requireRight } from "@/server/session";
import { getT, type StaffT } from "@/server/staff-i18n";
import { editPromo } from "../../manage-actions";

export const generateMetadata = async () => ({ title: (await getT())("Promo-kodlar") });

export default async function PromoPage() {
  const t = await getT();
  await requireRight("promo");
  const rows = await listPromos(), today = tashkentDay();
  const state = (p: Promo) => (!p.isActive ? ["cancelled", t("To'xtatilgan")] : p.endsOn && p.endsOn < today ? ["cancelled", t("Muddati tugagan")] : p.startsOn && p.startsOn > today ? ["new", t("Rejada")] : ["active", t("Ishlayapti")]);
  return (
    <>
      <h1>{t("Promo-kodlar")}</h1>
      <div className="columns main-first">
        <div className="stack">
          {rows.length === 0 && <div className="empty"><b>{t("Hali promo-kod yo'q")}</b></div>}
          {rows.map(({ promo: p, used, discount, revenue }) => {
            const [look, name] = state(p);
            return (
              <section key={p.id} className="panel person">
                <div className="person-head">
                  <div>
                    <b>{p.code}</b>
                    <span className="muted">{[
                      p.kind === "percent" ? `−${p.value}%` : `−${t.som(p.value)}`, p.maxDiscount && t("ko'pi bilan {som}", { som: t.som(p.maxDiscount) }), p.minTotal > 0 && t("{som}dan boshlab", { som: t.som(p.minTotal) }),
                      p.startsOn && t("{day}dan", { day: t.day(p.startsOn) }), p.endsOn && t("{day}gacha", { day: t.day(p.endsOn) }), p.firstOnly && t("faqat birinchi xarid"), !p.withSale && t("chegirmadagi tovarga emas"),
                    ].filter(Boolean).join(", ")}</span>
                    <span className="muted">{t("Ishlatilgan")}: {p.totalLimit ? `${used} / ${p.totalLimit}` : used}. {t("Berilgan chegirma")}: {t.som(discount)}. {t("Savdo")}: {t.som(revenue)}</span>
                    {p.note && <span className="muted">{p.note}</span>}
                  </div>
                  <span className={`status ${look}`}>{name}</span>
                </div>
                <details><summary className="link">{t("O'zgartirish")}</summary><ActionForm action={editPromo.bind(null, p.id)}><Fields t={t} promo={p} /><button className="button">{t("Saqlash")}</button></ActionForm></details>
              </section>
            );
          })}
        </div>
        <section className="panel">
          <h2>{t("Yangi promo-kod")}</h2>
          <ActionForm action={editPromo.bind(null, null)} resetOnOk><Fields t={t} /><button className="button">{t("Yaratish")}</button></ActionForm>
        </section>
      </div>
      <p className="muted">{t("Xaridor kodni buyurtma berishda yozadi. Bitta buyurtmaga bitta kod ishlaydi. Har kodning savdo va foydaga ta'siri Hisobotda, “Bonus va promo” bo'limida.")}</p>
    </>
  );
}

function Fields({ t, promo }: { t: StaffT; promo?: Promo }) {
  const number = (n?: number | null) => (n ? formatNumber(n) : "");
  return (
    <>
      <label className="field"><span>{t("Kod (lotin harflari va raqam)")}</span><input name="code" required maxLength={30} autoCapitalize="characters" autoComplete="off" defaultValue={promo?.code} placeholder="YANGI10" /></label>
      <div className="two">
        <label className="field"><span>{t("Chegirma")}</span><input name="value" inputMode="numeric" required defaultValue={number(promo?.value)} placeholder="10" /></label>
        <label className="field"><span>{t("Turi")}</span><select name="kind" defaultValue={promo?.kind ?? "percent"}><option value="percent">{t("Foiz")}</option><option value="sum">{t("So'm")}</option></select></label>
      </div>
      <div className="two">
        <label className="field"><span>{t("Eng kam xarid, so'm")}</span><input name="minTotal" inputMode="numeric" defaultValue={number(promo?.minTotal)} /></label>
        <label className="field"><span>{t("Chegirma ko'pi bilan, so'm")}</span><input name="maxDiscount" inputMode="numeric" defaultValue={number(promo?.maxDiscount)} /></label>
      </div>
      <div className="two">
        <label className="field"><span>{t("Boshlanishi")}</span><DateInput name="startsOn" defaultValue={promo?.startsOn ?? ""} /></label>
        <label className="field"><span>{t("Tugashi")}</span><DateInput name="endsOn" defaultValue={promo?.endsOn ?? ""} /></label>
      </div>
      <div className="two">
        <label className="field"><span>{t("Hammasi bo'lib necha marta")}</span><input name="totalLimit" inputMode="numeric" defaultValue={number(promo?.totalLimit)} placeholder={t("cheksiz")} /></label>
        <label className="field"><span>{t("Bir mijozga necha marta")}</span><input name="perCustomer" inputMode="numeric" defaultValue={promo ? number(promo.perCustomer) : "1"} placeholder={t("cheksiz")} /></label>
      </div>
      <label className="check"><input type="checkbox" name="firstOnly" defaultChecked={promo?.firstOnly} /> {t("Faqat birinchi xarid uchun")}</label>
      <label className="check"><input type="checkbox" name="withSale" defaultChecked={promo?.withSale} /> {t("Chegirmadagi tovarga ham ishlaydi")}</label>
      {promo && <label className="check"><input type="checkbox" name="isActive" defaultChecked={promo.isActive} /> {t("Ishlayapti")}</label>}
      <label className="field"><span>{t("Ichki izoh")}</span><input name="note" maxLength={200} defaultValue={promo?.note} /></label>
    </>
  );
}
