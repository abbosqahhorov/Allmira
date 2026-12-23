import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FeedbackForm } from "@/components/shop/feedback-form";
import { InfoPage } from "@/components/shop/page";
import { reviewableItems } from "@/server/reviews";
import { submitReview } from "../../../../actions";

export const metadata = { title: "Sharh yozish", robots: { index: false }, referrer: "no-referrer" as const };

export default async function WriteReviewPage({ params }: { params: Promise<{ token: string; itemId: string }> }) {
  const { token, itemId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(token)) notFound();
  const found = (await reviewableItems(token)).find((r) => String(r.item.id) === itemId);
  return (
    <InfoPage title="Sharh yozish" narrow>
      {!found && <p className="panel">Bu tovarga sharh yozilgan. Rahmat! Ko'rib chiqilgach, saytda chiqadi.</p>}
      {found && (
        <>
          <div className="panel product-line">
            {found.item.image && <Image src={found.item.image} alt="" width={116} height={140} />}
            <span><b>{found.item.productName}</b>{found.item.variantLabel}</span>
          </div>
          <section className="panel">
            <FeedbackForm action={submitReview.bind(null, token, found.item.id)} button="Yuborish">
              <fieldset className="star-input">
                <legend>Tovar yoqdimi?</legend>
                {[5, 4, 3, 2, 1].map((n) => <label key={n} title={`${n} yulduz`}><input type="radio" name="rating" value={n} required aria-label={`${n} yulduz`} />★</label>)}
              </fieldset>
              <fieldset className="segments">
                <legend>Razmeri mos keldimi?</legend>
                <div>{[["small", "Kichik keldi"], ["true", "Aynan mos"], ["large", "Katta keldi"]].map(([v, name]) => <label key={v}><input type="radio" name="fit" value={v} />{name}</label>)}</div>
              </fieldset>
              <label className="field"><span>Boshqalarga nima deysiz?</span><textarea name="text" rows={4} required maxLength={1000} placeholder="Masalan: matosi yumshoq, bo'yim 165, M aynan mos" /></label>
              <p className="muted">Ismingiz va razmeringiz sharh yonida chiqadi. Sharh ko'rib chiqilgach, saytga qo'yiladi.</p>
            </FeedbackForm>
          </section>
        </>
      )}
      <Link className="link" href={`/buyurtma/${token}`}>Buyurtmaga qaytish</Link>
    </InfoPage>
  );
}
