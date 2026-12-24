import Image from "next/image";
import { notFound } from "next/navigation";
import { FeedbackForm } from "@/components/shop/feedback-form";
import { InfoPage } from "@/components/shop/page";
import { reviewableItems } from "@/server/reviews";
import { submitReview } from "../../../../actions";
import { Link } from "@/components/shop/i18n";
import { getT, getTr, trLabel } from "@/server/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Sharh yozish"), robots: { index: false }, referrer: "no-referrer" as const });

export default async function WriteReviewPage({ params }: { params: Promise<{ token: string; itemId: string }> }) {
  const [t, tr] = await Promise.all([getT(), getTr()]);
  const { token, itemId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const found = (await reviewableItems(token)).find((r) => String(r.item.id) === itemId);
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
              <label className="field"><span>{t("Boshqalarga nima deysiz?")}</span><textarea name="text" rows={4} required maxLength={1000} placeholder={t("Masalan: matosi yumshoq, bo'yim 165, M aynan mos")} /></label>
              <p className="muted">{t("Ismingiz va razmeringiz sharh yonida chiqadi. Sharh ko'rib chiqilgach, saytga qo'yiladi.")}</p>
            </FeedbackForm>
          </section>
        </>
      )}
      <Link className="link" href={`/buyurtma/${token}`}>{t("Buyurtmaga qaytish")}</Link>
    </InfoPage>
  );
}
