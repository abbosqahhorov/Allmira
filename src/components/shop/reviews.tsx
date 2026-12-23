import type { Review } from "@/server/reviews";
import { Stars } from "./stars";

const FIT = { small: "Kichik keldi", true: "Aynan mos", large: "Katta keldi" } as const;
const percent = (part: number, all: number) => Math.round((part / all) * 100);

export function ReviewSummary({ reviews }: { reviews: Review[] }) {
  const average = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  const fits = reviews.filter((r) => r.fit);
  return (
    <div className="review-summary">
      <div className="review-average"><b>{average.toFixed(1)}</b><div><Stars value={Math.round(average)} /><span>{reviews.length} ta baho</span></div></div>
      {[5, 4, 3, 2, 1].map((stars) => {
        const share = percent(reviews.filter((r) => r.rating === stars).length, reviews.length);
        return <div key={stars} className="review-bar"><span>{stars}</span><i><u style={{ width: `${share}%` }} /></i><em>{share}%</em></div>;
      })}
      {fits.length > 0 && (
        <dl>
          <b>Razmeri mosmi?</b>
          {(["small", "true", "large"] as const).map((k) => <div key={k}><dt>{FIT[k]}</dt><dd>{percent(fits.filter((r) => r.fit === k).length, fits.length)}%</dd></div>)}
        </dl>
      )}
    </div>
  );
}

export const ReviewList = ({ reviews }: { reviews: Review[] }) => (
  <>
    {reviews.map((r) => (
      <article key={r.id} className="review">
        <div><b>{r.customerName}</b><Stars value={r.rating} /></div>
        <p>{r.text}</p>
        <small>{[r.sizeLabel && `${r.sizeLabel} olgan`, r.fit && FIT[r.fit].toLowerCase()].filter(Boolean).join(", ")}{r.isSample && <em className="sample">Namuna</em>}</small>
        {r.reply && <div className="review-reply"><b>Allmira javobi</b>{r.reply}</div>}
      </article>
    ))}
  </>
);
