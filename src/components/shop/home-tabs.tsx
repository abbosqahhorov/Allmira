"use client";

import Image from "next/image";
import { useState } from "react";
import type { Card } from "@/server/catalog";
import { CardGrid, CardRail } from "./card";
import { putAllInCart } from "./buttons";
import { Link, useT } from "./i18n";

const STEP = 10;

/** Yangi kelganlar, ko'p sotilganlar va boshqa tanlovlar */
export function ProductTabs({ tabs }: { tabs: { name: string; cards: Card[] }[] }) {
  const t = useT();
  const [tab, setTab] = useState(0);
  const [count, setCount] = useState(STEP);
  const cards = tabs[tab]!.cards;
  return (
    <>
      <div className="tab-row" role="group" aria-label={t("Tanlov")}>
        {tabs.map((t, i) => <button key={t.name} type="button" aria-pressed={i === tab} onClick={() => { setTab(i); setCount(STEP); }}>{t.name}</button>)}
      </div>
      <CardGrid cards={cards.slice(0, count)} />
      <div className="more">
        {count < cards.length
          ? <button type="button" className="button soft" onClick={() => setCount(count + STEP)}>{t("Yana ko'rsatish")}</button>
          : <Link className="button soft" href="/katalog">{t("Barcha tovarlar")}</Link>}
      </div>
    </>
  );
}

export type AgeGroup = { id: string; name: string; sizes: string; image: string | null; cards: Card[] };

export function AgePicker({ groups }: { groups: AgeGroup[] }) {
  const t = useT();
  const [picked, setPicked] = useState(groups[Math.min(2, groups.length - 1)]!.id);
  const group = groups.find((g) => g.id === picked) ?? groups[0]!;
  return (
    <>
      <div className="ages" role="group" aria-label={t("Yosh")}>
        {groups.map((g) => (
          <button key={g.id} type="button" aria-pressed={g === group} onClick={() => setPicked(g.id)}>
            {g.image && <Image src={g.image} alt="" width={124} height={188} />}
            <span><b>{g.name}</b>{t("{sizes} razmer", { sizes: g.sizes })}</span>
          </button>
        ))}
      </div>
      <CardRail key={group.id} cards={group.cards} label={t("{name} uchun tovarlar", { name: group.name })} />
    </>
  );
}

/** Obrazdagi hamma tovar: har biridan bor birinchi razmer */
export function AddLook({ variantIds }: { variantIds: number[] }) {
  const t = useT();
  return <button type="button" className="button" onClick={() => putAllInCart(variantIds, t)}>{t("Hammasini savatga")}</button>;
}
