import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { Card } from "@/server/catalog";
import { AddButton, LikeButton, QuickSizes } from "./buttons";
import { Price } from "./price";
import { Rail } from "./rail";
import { Rating } from "./stars";

export const discount = (c: { price: number; regularPrice: number }) => Math.round((1 - c.price / c.regularPrice) * 100);

export const swatchStyle = (swatch: string | null | undefined) => ({ "--swatch": swatch ?? "#ccc" }) as CSSProperties;

const NEW_FOR_MS = 30 * 86_400_000;

const leftInStores = (card: Card) => card.variants.reduce((sum, v) => sum + Object.values(v.stores).reduce((a, b) => a + b, 0), 0);

export function ProductCard({ card, showLeft }: { card: Card; showLeft?: boolean }) {
  const alt = [card.name, card.color?.name.toLowerCase()].filter(Boolean).join(", ");
  const isNew = Date.now() - card.publishedAt < NEW_FOR_MS;
  const options = card.variants.map(({ id, label, available }) => ({ id, label, available }));
  const left = showLeft ? leftInStores(card) : 0;
  return (
    <article className="card">
      <div className="card-media">
        <Link href={card.href} tabIndex={-1} aria-hidden="true">
          {card.photos[0] && <Image src={card.photos[0]} alt={alt} width={450} height={600} sizes="(max-width: 820px) 50vw, 280px" />}
          {card.cutout && <Image className="cutout" src={card.cutout} alt="" width={339} height={600} sizes="280px" />}
        </Link>
        {card.onSale ? <span className="badge">−{discount(card)}%</span> : isNew && <span className="badge new">Yangi</span>}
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
        <div className="card-label">
          {card.rank ? <span>Sotuvda {card.rank}-o'rin</span> : card.lowest && <span className="good">30 kunda eng arzon</span>}
        </div>
        <AddButton name={card.name} variants={options} />
        {left > 0 && <div className="left-bar"><i style={{ width: `${Math.min(100, Math.max(8, left * 4))}%` }} /><span>{left} ta qoldi</span></div>}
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
