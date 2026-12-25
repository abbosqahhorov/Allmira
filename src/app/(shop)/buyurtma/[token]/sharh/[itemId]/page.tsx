import Image from "next/image";
import { notFound } from "next/navigation";
import { FeedbackForm } from "@/components/shop/feedback-form";
import { InfoPage } from "@/components/shop/page";
import { MARKS } from "@/components/shop/reviews";
import { PhotoPicker } from "@/components/shop/review-tools";
import { labelGroup } from "@/lib/sizes";
import { REVIEW_PHOTOS, reviewableItems } from "@/server/reviews";
import { getBonusRules } from "@/server/bonus";
import { submitReview } from "../../../../actions";
import { Link } from "@/components/shop/i18n";
import { getT, getTr, trLabel } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Sharh yozish"), robots: { index: false }, referrer: "no-referrer" as const });

export default async function WriteReviewPage({ params }: { params: Promise<{ token: string; itemId: string }> }) {
  const [t, tr] = await Promise.all([getT(), getTr()]);
  const { token, itemId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const found = (await reviewableItems(token)).find((r) => String(r.item.id) === itemId);
  const [group, rules] = [found && labelGroup(found.item.variantLabel), await getBonusRules()];
  const number = (name: string, title: string, unit: string) => <label className="field"><span>{title}</span><span className="with-unit"><input name={name} inputMode="numeric" maxLength={3} autoComplete="off" />{unit}</span></label>;
  return (
    <InfoPage title={t("Sharh yozish")} narrow>
      {!found && <p className="panel">{t("Bu tovarga sharh yozilgan. Rahmat! Ko'rib chiqilgach, saytda chiqadi.")}</p>}
      {found && (
        <>
          <div className="panel product-line">
            {found.item.image && <Image src={found.item.image} alt="" width={116} height={140} />}
            <span><b>{tr(found.item.productName)}</b>{trLabel(tr, found.item.variantLabel)}</span>
          </div>
          <section className="panel">
            <FeedbackForm action={submitReview.bind(null, token, found.item.id)} button={t("Yuborish")}>
              <fieldset className="star-input">
                <legend>{t("Tovar yoqdimi?")}</legend>
                {[5, 4, 3, 2, 1].map((n) => <label key={n} title={t("{n} yulduz", { n })}><input type="radio" name="rating" value={n} required aria-label={t("{n} yulduz", { n })} />★</label>)}
              </fieldset>
              <fieldset className="segments">
                <legend>{t("Razmeri mos keldimi?")}</legend>
                <div>{[["small", t("Kichik keldi")], ["true", t("Aynan mos")], ["large", t("Katta keldi")]].map(([v, name]) => <label key={v}><input type="radio" name="fit" value={v} />{name}</label>)}</div>
              </fieldset>
              <p className="muted">{t("Yulduzdan boshqasi ixtiyoriy.")}</p>
              <div className="marks">
                {Object.entries(MARKS).map(([key, name]) => (
                  <fieldset key={key} className="star-input small">
                    <legend>{t(name)}</legend>
                    {[5, 4, 3, 2, 1].map((n) => <label key={n} title={t("{n} yulduz", { n })}><input type="radio" name={key} value={n} aria-label={t("{n} yulduz", { n })} />★</label>)}
                  </fieldset>
                ))}
              </div>
              <fieldset className="segments">
                <legend>{t("Boshqalarga tavsiya qilasizmi?")}</legend>
                <div>{[["ha", t("Ha")], ["yoq", t("Yo'q")]].map(([v, name]) => <label key={v}><input type="radio" name="recommend" value={v} />{name}</label>)}</div>
              </fieldset>
              <label className="field"><span>{t("Boshqalarga nima deysiz?")}</span><textarea name="text" rows={4} maxLength={1000} placeholder={t("Matosi qanday? Uzunligi qayergacha keldi? Yuvgandan keyin o'zgardimi?")} /></label>
              <PhotoPicker max={REVIEW_PHOTOS} />
              <p className="muted">{group === "child" ? t("Kiyimning o'zini oling, bolaning yuzi ko'rinmagani yaxshi.") : t("Kiyimning o'zini yoki kiygan holatingizni oling.")}{rules.on && rules.review > 0 && ` ${t("Suratli sharhga {n} bonus beramiz, bahongiz qanday bo'lsa ham.", { n: rules.review.toLocaleString("ru-RU") })}`}</p>
              {group && (
                <div className="body-fields">
                  {group === "child" ? <>{number("childAge", t("Bolaning yoshi"), t("yosh"))}{number("height", t("Bolaning bo'yi"), t("sm"))}</> : <>{number("height", t("Bo'yingiz"), t("sm"))}{number("weight", t("Vazningiz"), t("kg"))}</>}
                </div>
              )}
              <p className="muted">{group === "child" ? t("Ismingiz, olgan razmeringiz, bolaning yoshi va bo'yi sharh yonida hammaga ko'rinadi. Istamasangiz, bo'sh qoldiring.") : group ? t("Ismingiz, olgan razmeringiz, bo'yingiz va vazningiz sharh yonida hammaga ko'rinadi. Istamasangiz, bo'sh qoldiring.") : t("Ismingiz sharh yonida hammaga ko'rinadi.")} {t("Sharh va suratlar ko'rib chiqilgach, saytga qo'yiladi.")}</p>
            </FeedbackForm>
          </section>
        </>
      )}
      <Link className="link" href={`/buyurtma/${token}`}>{t("Buyurtmaga qaytish")}</Link>
    </InfoPage>
  );
}
