import type { Review } from "@/server/reviews";
import type { UiKey } from "@/lib/i18n/ui";
import type { PageKey } from "@/lib/i18n/pages";
import { tashkentDay } from "@/lib/format";
import { getT, getTr, trLabel } from "@/server/i18n";
import { Link } from "./i18n";
import { HelpfulButton, ReviewPhotos } from "./review-tools";
import { Stars } from "./stars";

const FIT = { small: "Kichik keldi", true: "Aynan mos", large: "Katta keldi" } as const;
export const MARKS = { quality: "Sifati", comfort: "Qulayligi", likePhoto: "Suratga mosligi" } as const satisfies Partial<Record<keyof Review, UiKey | PageKey>>;
const MARK_KEYS = Object.keys(MARKS) as (keyof typeof MARKS)[];
/** Kam bahodan chiqqan foiz va o'rtacha chalg'itadi: shunchadan kam bo'lsa ko'rsatilmaydi */
const MARK_MIN = 3, BARS_MIN = 6;
const percent = (part: number, all: number) => Math.round((part / all) * 100);
const averageOf = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;

/** href: hamma sharhlar sahifasi. Yulduz ustuni bosilsa, o'sha baholilar chiqadi */
export async function ReviewSummary({ reviews, href }: { reviews: Review[]; href: string }) {
  const t = await getT();
  const average = averageOf(reviews.map((r) => r.rating));
  const fits = reviews.filter((r) => r.fit), asked = reviews.filter((r) => r.recommend !== null);
  const marks = MARK_KEYS.map((key) => ({ key, given: reviews.flatMap((r) => r[key] ?? []) })).filter((m) => m.given.length >= MARK_MIN);
  return (
    <div className="review-summary">
      <div className="review-average"><b>{average.toFixed(1)}</b><div><Stars value={Math.round(average)} /><span>{t("{n} ta baho", { n: reviews.length })}</span></div></div>
      {asked.length >= MARK_MIN && <p className="review-yes"><b>{percent(asked.filter((r) => r.recommend).length, asked.length)}%</b> {t("xaridor boshqalarga tavsiya qiladi")}</p>}
      {reviews.length >= BARS_MIN && [5, 4, 3, 2, 1].map((stars) => {
        const n = reviews.filter((r) => r.rating === stars).length, share = percent(n, reviews.length);
        const bar = <><span>{stars}</span><i><u style={{ width: `${share}%` }} /></i><em>{share}%</em></>;
        return n ? <Link key={stars} className="review-bar" href={`${href}?yulduz=${stars}`} aria-label={t("{n} yulduzli sharhlar", { n: stars })}>{bar}</Link> : <div key={stars} className="review-bar">{bar}</div>;
      })}
      {marks.length > 0 && (
        <dl>
          {marks.map(({ key, given }) => <div key={key} className="review-mark"><dt>{t(MARKS[key])}</dt><i><u style={{ width: `${averageOf(given) * 20}%` }} /></i><dd>{averageOf(given).toFixed(1)}</dd></div>)}
        </dl>
      )}
      {fits.length >= MARK_MIN && (
        <dl>
          <b>{t("Razmeri mosmi?")}</b>
          <div className="fit-bar" aria-hidden="true">{(["small", "true", "large"] as const).map((k) => <i key={k} className={k} style={{ flexGrow: fits.filter((r) => r.fit === k).length }} />)}</div>
          {(["small", "true", "large"] as const).map((k) => <div key={k}><dt>{t(FIT[k])}</dt><dd>{percent(fits.filter((r) => r.fit === k).length, fits.length)}%</dd></div>)}
        </dl>
      )}
    </div>
  );
}

export const ReviewList = async ({ reviews }: { reviews: Review[] }) => {
  const [t, tr] = await Promise.all([getT(), getTr()]);
  return (
    <>
      {reviews.map((r) => {
        const who = [
          r.childAge !== null && (r.childAge ? t("bolasi {n} yoshda", { n: r.childAge }) : t("bolasi 1 yoshgacha")),
          r.height && t("bo'yi {n} sm", { n: r.height }), r.weight && t("vazni {n} kg", { n: r.weight }),
          r.sizeLabel && t("{sizeLabel} olgan", { sizeLabel: trLabel(tr, r.sizeLabel) }), r.fit && t(FIT[r.fit]).toLowerCase(),
        ].filter(Boolean).join(", ");
        return (
          <article key={r.id} className="review">
            <div><b>{r.customerName}</b><Stars value={r.rating} /></div>
            {who && <small>{who}</small>}
            {r.text && <p>{r.text}</p>}
            {r.photos.length > 0 && <ReviewPhotos photos={r.photos} name={r.customerName} />}
            {r.recommend !== null && <small className={r.recommend ? "yes" : undefined}>{r.recommend ? t("Tavsiya qiladi") : t("Tavsiya qilmaydi")}</small>}
            <small className="review-foot">
              <span>{r.isSample ? <em className="sample">{t("Namuna")}</em> : t("Bizdan olgan")}, {t.day(tashkentDay(r.createdAt))}</span>
              <HelpfulButton id={r.id} count={r.helpful} />
            </small>
            {r.reply && <div className="review-reply"><b>{t("Allmira javobi")}</b>{r.reply}</div>}
          </article>
        );
      })}
    </>
  );
};
