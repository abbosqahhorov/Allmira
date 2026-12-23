"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getCards } from "@/app/(shop)/actions";
import { formatSom } from "@/lib/format";
import type { Card } from "@/server/catalog";
import { markSeen, useSeen } from "./store";

/** Tovar sahifasi ochilganda ro'yxatga qo'shadi */
export function MarkSeen({ cardKey }: { cardKey: string }) {
  useEffect(() => markSeen(cardKey), [cardKey]);
  return null;
}

export function SeenRow({ except }: { except?: string }) {
  const keys = useSeen();
  const wanted = keys.filter((k) => k !== except).slice(0, 8);
  const signature = wanted.join();
  const [cards, setCards] = useState<Card[]>([]);
  useEffect(() => {
    if (!signature) return;
    let current = true;
    // Yordamchi qator: yuklanmasa, sahifa usiz ham to'liq ishlaydi
    getCards(signature.split(",")).then((c) => { if (current) setCards(c); }, () => {});
    return () => { current = false; };
  }, [signature]);
  const shown = wanted.flatMap((k) => cards.find((c) => c.key === k) ?? []);
  if (shown.length < 2) return null;
  return (
    <section className="wrap section">
      <div className="section-head"><h2>Yaqinda ko'rganlaringiz</h2></div>
      <div className="seen-row">
        {shown.map((c) => (
          <Link key={c.key} href={c.href}>
            {c.photos[0] && <Image src={c.photos[0]} alt="" width={264} height={328} />}
            <b>{formatSom(c.price)}</b><span>{c.name}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
