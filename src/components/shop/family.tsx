"use client";

import Image from "next/image";
import { useState } from "react";
import type { FamilySet as Set } from "@/server/family";
import { putAllInCart } from "./buttons";
import { Link, useT } from "./i18n";
import { toast } from "./toast";

/** Ona-bola to'plami: har kiyimning razmeri alohida tanlanadi, hammasi birdan savatga tushadi */
export function FamilyCard({ set }: { set: Set }) {
  const t = useT();
  const [picked, setPicked] = useState<Record<number, number>>(() => Object.fromEntries(set.cards.flatMap((c) => (c.variants.length === 1 ? [[c.productId, c.variants[0]!.id]] : []))));
  const [off, setOff] = useState<number[]>([]);
  const chosen = set.cards.filter((c) => !off.includes(c.productId));
  const priceOf = (c: Set["cards"][number]) => c.variants.find((v) => v.id === picked[c.productId])?.price ?? c.price;
  const add = () => {
    if (chosen.some((c) => !picked[c.productId])) return toast({ text: t("Avval hamma kiyimning razmerini tanlang") });
    putAllInCart(chosen.map((c) => picked[c.productId]!), t);
  };
  return (
    <article className="family">
      <div className={set.image ? "family-photo" : "family-photo many"}>
        {set.image ? <Image src={set.image} alt={set.title} width={900} height={900} sizes="(max-width: 820px) 100vw, 560px" /> : set.cards.slice(0, 3).map((c) => c.photos[0] && <Image key={c.key} src={c.photos[0]} alt={c.name} width={450} height={600} sizes="(max-width: 820px) 50vw, 280px" />)}
      </div>
      <div className="family-body">
        <h2>{set.title}</h2>
        {set.subtitle && <p className="muted">{set.subtitle}</p>}
        <ul>
          {set.cards.map((c) => (
            <li key={c.key}>
              <input type="checkbox" aria-label={c.name} checked={!off.includes(c.productId)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== c.productId) : [...off, c.productId])} />
              <Link href={c.href}>{c.photos[0] && <Image src={c.photos[0]} alt="" width={112} height={140} />}<span>{c.name}<small>{c.department.name}</small><b>{t.som(priceOf(c))}</b></span></Link>
              {c.variants.length > 1 && (
                <select aria-label={t("{name}, razmeri", { name: c.name })} value={picked[c.productId] ?? ""} onChange={(e) => setPicked({ ...picked, [c.productId]: Number(e.target.value) })}>
                  <option value="" disabled>{t("Razmer")}</option>
                  {c.variants.map((v) => <option key={v.id} value={v.id} disabled={v.available <= 0}>{v.label}</option>)}
                </select>
              )}
            </li>
          ))}
        </ul>
        <div className="family-total">
          <span>{t("Jami {n} ta", { n: chosen.length })}<b>{t.som(chosen.reduce((sum, c) => sum + priceOf(c), 0))}</b></span>
          <button type="button" className="button" disabled={!chosen.length} onClick={add}>{t("Hammasini savatga")}</button>
        </div>
      </div>
    </article>
  );
}
