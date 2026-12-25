import type { CSSProperties } from "react";
import { isNew } from "@/lib/filters";
import type { Card } from "@/server/catalog";
import { CardPhotos } from "./card-photos";
import { AddButton, LikeButton, QuickSizes } from "./buttons";
import { CardDelivery } from "./delivery-day";
import { Link, Say } from "./i18n";
import { Price } from "./price";
import { Rail } from "./rail";
import { Rating } from "./stars";

export const swatchStyle = (swatch: string | null | undefined) => ({ "--swatch": swatch ?? "#ccc" }) as CSSProperties;

/** Shundan ko'p bo'lsa, qolgani yozilmaydi: "28 ta qoldi" xaridorga hech narsa demaydi */
const FEW = 10;
const leftInStores = (card: Card) => card.variants.reduce((sum, v) => sum + Object.values(v.stores).reduce((a, b) => a + b, 0), 0);

export function ProductCard({ card, showLeft }: { card: Card; showLeft?: boolean }) {
  const alt = [card.name, card.color?.name.toLowerCase()].filter(Boolean).join(", ");
  const options = card.variants.map(({ id, label, available }) => ({ id, label, available }));
  const left = showLeft ? leftInStores(card) : 0;
  return (
    <article className="card">
      <div className="card-media">
        <Link href={card.href} tabIndex={-1} aria-hidden="true">
          <CardPhotos photos={card.photos.slice(0, 3)} cutout={card.cutout} alt={alt} />
        </Link>
        {card.rank ? <span className="badge top"><Say k="Ko'p sotilgan" /></span> : isNew(card) && <span className="badge new"><Say k="Yangi#tovar" /></span>}
        <LikeButton cardKey={card.key} name={card.name} />
        <QuickSizes name={card.name} variants={options} />
      </div>
      <div className="card-body">
        <Price price={card.price} regularPrice={card.regularPrice} from={card.priceVaries} />
        <Link className="card-name" href={card.href}>{card.name}</Link>
        <div className="card-meta">
          {card.rating && <Rating rating={card.rating} />}
          {card.siblings.length > 1 && (
            <span className="card-colors">
              {card.siblings.map((s) => (
                <Link key={s.key} href={s.href} className="swatch" style={swatchStyle(s.swatch)} aria-label={`${card.name}, ${s.name}`} aria-current={s.key === card.key ? "true" : undefined} />
              ))}
            </span>
          )}
        </div>
        {options.length > 1 && (
          <p className="card-sizes"><span className="visually-hidden"><Say k="Razmer" />: </span>{options.map((o) => (o.available > 0 ? <span key={o.id}>{o.label}</span> : <s key={o.id}>{o.label}</s>))}</p>
        )}
        {left > 0 && left <= FEW ? <p className="card-note few"><Say k="Faqat {n} ta qoldi" v={{ n: left }} /></p> : card.lowest && <p className="card-note"><Say k="30 kunda eng arzon" /></p>}
        {options.some((o) => o.available > 0) && <CardDelivery />}
        <AddButton name={card.name} variants={options} photo={card.photos[0]} price={<Price price={card.price} regularPrice={card.regularPrice} from={card.priceVaries} />} />
      </div>
    </article>
  );
}

export const CardGrid = ({ cards }: { cards: Card[] }) => (
  <div className="grid">{cards.map((c) => <ProductCard key={c.key} card={c} />)}</div>
);
export const CardRail = ({ cards, label, showLeft }: { cards: Card[]; label: string; showLeft?: boolean }) => (
  <Rail label={label}>{cards.map((c) => <ProductCard key={c.key} card={c} showLeft={showLeft} />)}</Rail>
);
