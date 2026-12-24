import type { Review } from "@/server/reviews";
import { Stars } from "./stars";
import { getT } from "@/server/i18n";

const FIT = { small: "Kichik keldi", true: "Aynan mos", large: "Katta keldi" } as const;
const percent = (part: number, all: number) => Math.round((part / all) * 100);

export async function ReviewSummary({ reviews }: { reviews: Review[] }) {
  const t = await getT();
  const average = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  const fits = reviews.filter((r) => r.fit);
  return (
    <div className="review-summary">
      <div className="review-average"><b>{average.toFixed(1)}</b><div><Stars value={Math.round(average)} /><span>{t("{n} ta baho", { n: reviews.length })}</span></div></div>
      {[5, 4, 3, 2, 1].map((stars) => {
        const share = percent(reviews.filter((r) => r.rating === stars).length, reviews.length);
        return <div key={stars} className="review-bar"><span>{stars}</span><i><u style={{ width: `${share}%` }} /></i><em>{share}%</em></div>;
      })}
      {fits.length > 0 && (
        <dl>
          <b>{t("Razmeri mosmi?")}</b>
          {(["small", "true", "large"] as const).map((k) => <div key={k}><dt>{t(FIT[k])}</dt><dd>{percent(fits.filter((r) => r.fit === k).length, fits.length)}%</dd></div>)}
        </dl>
      )}
    </div>
  );
}

export const ReviewList = async ({ reviews }: { reviews: Review[] }) => {
  const t = await getT();
  return (
    <>
      {reviews.map((r) => (
        <article key={r.id} className="review">
          <div><b>{r.customerName}</b><Stars value={r.rating} /></div>
          <p>{r.text}</p>
          <small>{[r.sizeLabel && t("{sizeLabel} olgan", { sizeLabel: r.sizeLabel }), r.fit && t(FIT[r.fit]).toLowerCase()].filter(Boolean).join(", ")}{r.isSample && <em className="sample">{t("Namuna")}</em>}</small>
          {r.reply && <div className="review-reply"><b>{t("Allmira javobi")}</b>{r.reply}</div>}
        </article>
      ))}
    </>
  );
};
