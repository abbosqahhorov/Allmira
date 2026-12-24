"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { getAdded } from "@/app/(shop)/actions";
import { Dialog } from "../dialog";
import { Price } from "./price";
import { useCart } from "./store";
import { toast } from "./toast";
import { Link, useT } from "./i18n";

let open: (variantId: number) => void = () => {};
export const showAdded = (variantId: number) => open(variantId);

type Added = NonNullable<Awaited<ReturnType<typeof getAdded>>> & { label: string };

/** Savatga tushgan tovar va u bilan kiyiladiganlar */
export function AddedDrawer() {
  const t = useT();
  const [added, setAdded] = useState<Added | null>(null);
  const count = useCart().reduce((sum, i) => sum + i.qty, 0);
  useEffect(() => {
    open = (variantId) => {
      const fallback = () => toast({ text: t("Savatga qo'shildi"), link: { href: "/savat", label: t("Savatga o'tish") } });
      getAdded(variantId).then((result) => {
        if (result) setAdded({ ...result, label: result.card.variants.find((v) => v.id === variantId)?.label ?? "" });
        else fallback();
      }, fallback);
    };
    return () => { open = () => {}; };
  }, []);
  if (!added) return null;
  const { card, companions, label } = added;
  const close = () => setAdded(null);
  return (
    <Dialog title={t("Savatga qo'shildi")} className="drawer sheet" onClose={close}>
      <div className="added-item">
        {card.photos[0] && <Image src={card.photos[0]} alt="" width={184} height={228} />}
        <div>
          <b>{card.name}</b>
          <span>{[card.color?.name, label && t("{label} razmer", { label })].filter(Boolean).join(", ")}</span>
          <Price price={card.price} regularPrice={card.regularPrice} />
        </div>
      </div>
      <p className="muted">{t("Savatda {n} ta tovar", { n: count })}</p>
      <Link className="button wide" href="/savat" onClick={close}>{t("Savatga o'tish")}</Link>
      <button type="button" className="button soft wide" onClick={close}>{t("Xaridni davom ettirish")}</button>
      {companions.length > 0 && (
        <>
          <h3>{t("Bu bilan kiying")}</h3>
          <div className="added-more">
            {companions.map((c) => (
              <Link key={c.key} href={c.href} onClick={close}>
                {c.photos[0] && <Image src={c.photos[0]} alt="" width={360} height={450} />}
                <span>{c.name}</span><b>{t.som(c.price)}</b>
              </Link>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
