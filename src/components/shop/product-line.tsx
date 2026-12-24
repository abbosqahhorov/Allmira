import Image from "next/image";
import type { Card } from "@/server/catalog";
import { Link } from "./i18n";
import { getT } from "@/server/i18n";

export const ProductLine = async ({ card }: { card: Card }) => {
  const t = await getT();
  return (
    <Link className="panel product-line" href={card.href}>
      {card.photos[0] && <Image src={card.photos[0]} alt="" width={116} height={140} />}
      <span><b>{card.name}</b>{t.som(card.price)}</span>
      <em>{t("Tovarga qaytish")}</em>
    </Link>
  );
};
