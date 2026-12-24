"use client";

import { useEffect, useState } from "react";
import { getCards } from "@/app/(shop)/actions";
import type { Card } from "@/server/catalog";
import { Icon } from "../icon";
import { CardGrid } from "./card";
import { useFavorites } from "./store";
import { Link, useT } from "./i18n";

export function FavoritesView() {
  const t = useT();
  const keys = useFavorites();
  const [cards, setCards] = useState<Card[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    getCards(keys).then((c) => { if (current) setCards(c); }, () => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [keys]);
  if (failed) return <p className="notice bad" role="alert">{t("Sevimlilar yuklanmadi. Internetni tekshirib, sahifani yangilang.")}</p>;
  if (!cards) return <p className="muted" role="status">{t("Yuklanmoqda")}</p>;
  const shown = cards.filter((c) => keys.includes(c.key));
  if (shown.length) return <CardGrid cards={shown} />;
  return (
    <div className="empty">
      <Icon name="heart" /><b>{t("Hali hech narsa tanlamadingiz")}</b>
      <p>{t("Yoqqan tovardagi yurakchani bosing, shu yerda saqlanadi.")}</p>
      <Link className="button" href="/katalog">{t("Barcha tovarlar")}</Link>
    </div>
  );
}
