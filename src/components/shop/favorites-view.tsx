"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getFavorites } from "@/app/(shop)/actions";
import type { Card } from "@/server/catalog";
import { Icon } from "../icon";
import { CardGrid } from "./card";
import { useFavorites } from "./store";

export function FavoritesView() {
  const keys = useFavorites();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    getFavorites(keys).then((c) => { if (current) setCards(c); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [keys]);
  if (failed) return <p className="notice bad" role="alert">Sevimlilar yuklanmadi. Internetni tekshirib, sahifani yangilang.</p>;
  if (!cards) return <p className="muted" role="status">Yuklanmoqda</p>;
  const shown = cards.filter((c) => keys.includes(c.key));
  if (shown.length) return <CardGrid cards={shown} />;
  return (
    <div className="empty">
      <Icon name="heart" /><b>Hali hech narsa tanlamadingiz</b>
      <p>Yoqqan tovardagi yurakchani bosing, shu yerda saqlanadi.</p>
      <Link className="button" href="/katalog">Barcha tovarlar</Link>
    </div>
  );
}
