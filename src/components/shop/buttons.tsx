"use client";

import { useState } from "react";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { showAdded } from "./added";
import { addToCart, toggleFavorite, useFavorites } from "./store";
import { toast } from "./toast";

export function LikeButton({ cardKey, name }: { cardKey: string; name: string }) {
  const liked = useFavorites().includes(cardKey);
  return (
    <button
      type="button"
      className="like"
      aria-pressed={liked}
      aria-label={`${name}, sevimlilarga`}
      onClick={() => {
        toggleFavorite(cardKey);
        toast({ text: liked ? "Sevimlilardan olindi" : "Sevimlilarga qo'shildi" });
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

const sizeNote = (n: number) => (n <= 0 ? "tugagan" : n < 4 ? `${n} ta qoldi` : "bor");

/** onMissing berilsa, tugagan razmer ham bosiladi: xaridor "kelsa xabar bering" deb yozib qoldiradi */
export function SizeButtons({ options, selected, onPick, onMissing }: {
  options: SizeOption[]; selected?: number | null; onPick: (id: number) => void; onMissing?: (id: number) => void;
}) {
  return (
    <div className="sizes">
      {options.map((o) => o.available <= 0 && onMissing ? (
        <button key={o.id} type="button" className="missing" aria-label={`${o.label} razmer tugagan, kelsa xabar olish`} onClick={() => onMissing(o.id)}>
          <b>{o.label}</b><small>xabar bering</small>
        </button>
      ) : (
        <button key={o.id} type="button" disabled={o.available <= 0} aria-pressed={selected === undefined ? undefined : selected === o.id} onClick={() => onPick(o.id)}>
          <b>{o.label}</b><small>{sizeNote(o.available)}</small>
        </button>
      ))}
    </div>
  );
}

/** Sichqoncha kartochka ustiga kelganda chiqadigan razmerlar */
export function QuickSizes({ name, variants }: { name: string; variants: SizeOption[] }) {
  if (variants.length < 2) return null;
  return (
    <div className="quick-sizes">
      {variants.map((v) => (
        <button key={v.id} type="button" disabled={v.available <= 0} aria-label={`${name}, ${v.label} razmer, savatga`} onClick={() => putInCart(v.id)}>{v.label}</button>
      ))}
    </div>
  );
}

export function AddButton({ name, variants }: { name: string; variants: SizeOption[] }) {
  const [open, setOpen] = useState(false);
  if (variants.every((v) => v.available <= 0)) {
    return <button type="button" className="card-add" disabled>Tugagan</button>;
  }
  const only = variants.length === 1 ? variants[0]! : null;
  return (
    <>
      <button type="button" className="card-add" aria-label={`${name}, savatga`} onClick={() => (only ? putInCart(only.id) : setOpen(true))}>
        <Icon name="bag" /> Savatga
      </button>
      {open && (
        <Dialog title={name} className="size-dialog" onClose={() => setOpen(false)}>
          <p className="muted">Razmerni bosing, savatga tushadi.</p>
          <SizeButtons options={variants} onPick={(id) => { putInCart(id); setOpen(false); }} />
        </Dialog>
      )}
    </>
  );
}

/** Bir nechta tovarni birga qo'shadi. Razmerlarni savatda almashtirsa bo'ladi */
export function putAllInCart(variantIds: number[]) {
  variantIds.forEach(addToCart);
  toast({ text: `${variantIds.length} ta tovar savatda. Razmerlarini tekshiring`, link: { href: "/savat", label: "Savatga o'tish" } });
}
