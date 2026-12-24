"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import type { T } from "@/lib/i18n/core";
import type { UiKey } from "@/lib/i18n/ui";
import { sizeGroup } from "@/lib/sizes";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { showAdded } from "./added";
import { SizeFinder } from "./size-finder";
import { addToCart, toggleFavorite, useCart, useFavorites } from "./store";
import { toast } from "./toast";
import { useT } from "./i18n";

export function LikeButton({ cardKey, name }: { cardKey: string; name: string }) {
  const t = useT();
  const liked = useFavorites().includes(cardKey);
  return (
    <button
      type="button"
      className="like"
      aria-pressed={liked}
      aria-label={t("{name}, sevimlilarga", { name })}
      onClick={() => {
        toggleFavorite(cardKey);
        toast({ text: liked ? t("Sevimlilardan olindi") : t("Sevimlilarga qo'shildi") });
      }}
    >
      <Icon name="heart" />
    </button>
  );
}

export type SizeOption = { id: number; label: string; available: number };

export function putInCart(variantId: number) {
  addToCart(variantId);
  showAdded(variantId);
}

const sizeNote = (t: T<UiKey>, n: number) => (n <= 0 ? t("tugagan") : n < 4 ? t("{n} ta qoldi", { n }) : t("bor"));

/** onMissing berilsa, tugagan razmer ham bosiladi: xaridor "kelsa xabar bering" deb yozib qoldiradi */
export function SizeButtons({ options, selected, onPick, onMissing }: {
  options: SizeOption[]; selected?: number | null; onPick: (id: number) => void; onMissing?: (id: number) => void;
}) {
  const t = useT();
  return (
    <div className="sizes">
      {options.map((o) => o.available <= 0 && onMissing ? (
        <button key={o.id} type="button" className="missing" aria-label={t("{label} razmer tugagan, kelsa xabar olish", { label: o.label })} onClick={() => onMissing(o.id)}>
          <b>{o.label}</b><small>{t("xabar bering")}</small>
        </button>
      ) : (
        <button key={o.id} type="button" disabled={o.available <= 0} aria-pressed={selected === undefined ? undefined : selected === o.id} onClick={() => onPick(o.id)}>
          <b>{o.label}</b><small>{sizeNote(t, o.available)}</small>
        </button>
      ))}
    </div>
  );
}

/** Sichqoncha kartochka ustiga kelganda chiqadigan razmerlar */
export function QuickSizes({ name, variants }: { name: string; variants: SizeOption[] }) {
  const t = useT();
  if (variants.length < 2) return null;
  return (
    <div className="quick-sizes">
      {variants.map((v) => (
        <button key={v.id} type="button" disabled={v.available <= 0} aria-label={t("{name}, {label} razmer, savatga", { name, label: v.label })} onClick={() => putInCart(v.id)}>{v.label}</button>
      ))}
    </div>
  );
}

export function AddButton({ name, variants, photo, price }: { name: string; variants: SizeOption[]; photo?: string; price: ReactNode }) {
  const t = useT();
  const cart = useCart();
  const inCart = cart.reduce((sum, i) => (variants.some((v) => v.id === i.variantId) ? sum + i.qty : sum), 0);
  const [open, setOpen] = useState(false);
  if (variants.every((v) => v.available <= 0)) {
    return <button type="button" className="card-add" disabled>{t("Tugagan")}</button>;
  }
  const pick = (id: number) => { putInCart(id); setOpen(false); };
  const group = sizeGroup(variants.map((v) => v.label));
  const only = variants.length === 1 ? variants[0]! : null;
  return (
    <>
      <button type="button" className={`card-add ${inCart ? "in" : ""}`} aria-label={t("{name}, savatga", { name })} onClick={() => (only ? putInCart(only.id) : setOpen(true))}>
        {inCart ? <><Icon name="check" /> {t("Savatda: {n}", { n: inCart })}</> : <><Icon name="bag" /> {t("Savatga")}</>}
      </button>
      {open && (
        <Dialog title={t("Razmerni tanlang")} className="size-dialog sheet" onClose={() => setOpen(false)}>
          <div className="added-item">
            {photo && <Image src={photo} alt="" width={184} height={228} />}
            <div><b>{name}</b>{price}</div>
          </div>
          <div className="size-head"><span className="muted">{t("Razmerni bosing, savatga tushadi.")}</span></div>
          <SizeButtons options={variants} onPick={pick} />
          {group && <SizeFinder group={group} options={variants} onPick={pick} />}
        </Dialog>
      )}
    </>
  );
}

/** Bir nechta tovarni birga qo'shadi. Razmerlarni savatda almashtirsa bo'ladi */
export function putAllInCart(variantIds: number[], t: T<UiKey>) {
  variantIds.forEach(addToCart);
  toast({ text: t("{n} ta tovar savatda. Razmerlarini tekshiring", { n: variantIds.length }), link: { href: "/savat", label: t("Savatga o'tish") } });
}
