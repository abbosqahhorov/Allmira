import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { formatSom } from "@/lib/format";
import type { Card } from "@/server/catalog";
import { AddButton, LikeButton } from "./buttons";

export const discount = (c: { price: number; regularPrice: number }) => Math.round((1 - c.price / c.regularPrice) * 100);

export const swatchStyle = (swatch: string | null | undefined) => ({ "--swatch": swatch ?? "#ccc" }) as CSSProperties;

export function Price({ price, regularPrice, from }: { price: number; regularPrice: number; from?: boolean }) {
  const onSale = price < regularPrice;
  return (
    <span className="price">
      <b className={onSale ? "sale" : undefined}>{formatSom(price)}{from && "dan"}</b>
      {onSale && <s>{formatSom(regularPrice)}</s>}
    </span>
  );
}

const NEW_FOR_MS = 30 * 86_400_000;

export function ProductCard({ card }: { card: Card }) {
  const alt = [card.name, card.color?.name.toLowerCase()].filter(Boolean).join(", ");
  const isNew = Date.now() - card.publishedAt < NEW_FOR_MS;
  return (
    <article className="card">
      <div className="card-media">
        <Link href={card.href} tabIndex={-1} aria-hidden="true">
          {card.photos[0] && <Image src={card.photos[0]} alt={alt} width={450} height={600} sizes="(max-width: 820px) 50vw, 280px" />}
          {card.cutout && <Image className="cutout" src={card.cutout} alt="" width={339} height={600} sizes="280px" />}
        </Link>
        {card.onSale ? <span className="badge">−{discount(card)}%</span> : isNew && <span className="badge new">Yangi</span>}
        <LikeButton cardKey={card.key} name={card.name} />
      </div>
      <div className="card-body">
        <Price price={card.price} regularPrice={card.regularPrice} from={card.priceVaries} />
        <Link className="card-name" href={card.href}>{card.name}</Link>
        <div className="card-colors">
          {card.siblings.length > 1 && card.siblings.map((s) => (
            <Link key={s.key} href={s.href} className="swatch" style={swatchStyle(s.swatch)} aria-label={`${card.name}, ${s.name}`} aria-current={s.key === card.key ? "true" : undefined} />
          ))}
        </div>
        <AddButton name={card.name} variants={card.variants.map(({ id, label, available }) => ({ id, label, available }))} />
      </div>
    </article>
  );
}

export const CardGrid = ({ cards }: { cards: Card[] }) => (
  <div className="grid">{cards.map((c) => <ProductCard key={c.key} card={c} />)}</div>
);
export const CardRail = ({ cards, label }: { cards: Card[]; label: string }) => (
  <div className="rail" tabIndex={0} role="group" aria-label={label}>{cards.map((c) => <ProductCard key={c.key} card={c} />)}</div>
);
