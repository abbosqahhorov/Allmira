import Image from "next/image";
import Link from "next/link";
import { formatSom } from "@/lib/format";
import type { Card } from "@/server/catalog";

export const ProductLine = ({ card }: { card: Card }) => (
  <Link className="panel product-line" href={card.href}>
    {card.photos[0] && <Image src={card.photos[0]} alt="" width={116} height={140} />}
    <span><b>{card.name}</b>{formatSom(card.price)}</span>
    <em>Tovarga qaytish</em>
  </Link>
);
