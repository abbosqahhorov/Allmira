"use client";

import { useState } from "react";
import type { T } from "@/lib/i18n/core";
import type { UiKey } from "@/lib/i18n/ui";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { showAdded } from "./added";
import { addToCart, toggleFavorite, useFavorites } from "./store";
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

export function AddButton({ name, variants }: { name: string; variants: SizeOption[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (variants.every((v) => v.available <= 0)) {
    return <button type="button" className="card-add" disabled>{t("Tugagan")}</button>;
  }
  const only = variants.length === 1 ? variants[0]! : null;
  return (
    <>
      <button type="button" className="card-add" aria-label={t("{name}, savatga", { name })} onClick={() => (only ? putInCart(only.id) : setOpen(true))}>
        <Icon name="bag" /> {t("Savatga")}
      </button>
      {open && (
        <Dialog title={name} className="size-dialog" onClose={() => setOpen(false)}>
          <p className="muted">{t("Razmerni bosing, savatga tushadi.")}</p>
          <SizeButtons options={variants} onPick={(id) => { putInCart(id); setOpen(false); }} />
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
