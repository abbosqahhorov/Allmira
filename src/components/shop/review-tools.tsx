"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { voteHelpful } from "@/app/(shop)/actions";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { useT } from "./i18n";
import { addHelped, useHelped } from "./store";
import { toast } from "./toast";

/** Sharhdagi suratlar: bosilsa, kattasi ochiladi */
export function ReviewPhotos({ photos, name }: { photos: string[]; name: string }) {
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  const move = (by: number) => setOpen((at) => (at! + by + photos.length) % photos.length);
  return (
    <div className="review-photos">
      {photos.map((src, i) => <button key={src} type="button" onClick={() => setOpen(i)} aria-label={t("{i}-suratni ochish", { i: i + 1 })}><Image src={src} alt="" width={144} height={180} /></button>)}
      {open !== null && (
        <Dialog title={t("{name} yuborgan surat", { name })} className="review-photo" onClose={() => setOpen(null)}>
          <Image src={photos[open]!} alt={t("{name} yuborgan surat", { name })} width={900} height={1200} />
          {photos.length > 1 && (
            <div className="buttons">
              <button type="button" className="button soft" onClick={() => move(-1)}>{t("Oldingisi")}</button>
              <span>{open + 1} / {photos.length}</span>
              <button type="button" className="button soft" onClick={() => move(1)}>{t("Keyingisi")}</button>
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}

export function HelpfulButton({ id, count }: { id: number; count: number }) {
  const t = useT();
  const mine = useHelped().includes(id);
  const [fresh, setFresh] = useState(false);
  const vote = () => {
    addHelped(id);
    setFresh(true);
    voteHelpful(id).catch(() => {});
  };
  const shown = count + (fresh ? 1 : 0);
  return <button type="button" className="helpful" disabled={mine} aria-pressed={mine} onClick={vote}>{mine ? t("Foydali, rahmat") : t("Foydali bo'ldi")}{shown > 0 && ` (${shown})`}</button>;
}

/** Sharhga surat tanlash. Tanlanganlari yuborishdan oldin ko'rinadi */
export function PhotoPicker({ max }: { max: number }) {
  const t = useT();
  const [shown, setShown] = useState<string[]>([]);
  useEffect(() => () => shown.forEach((url) => URL.revokeObjectURL(url)), [shown]);
  return (
    <div className="photo-picker">
      <label className="drop">
        <Icon name="image" />
        <b>{shown.length ? t("Boshqa surat tanlash") : t("Surat qo'shish")}</b>
        <span>{t("{n} tagacha", { n: max })}</span>
        <input
          type="file" name="photos" accept="image/*" multiple
          onChange={(e) => {
            const files = [...e.target.files ?? []];
            if (files.length > max) {
              toast({ text: t("Ko'pi bilan {n} ta surat tanlang", { n: max }) });
              e.target.value = "";
              return setShown([]);
            }
            setShown(files.map((f) => URL.createObjectURL(f)));
          }}
        />
      </label>
      {shown.length > 0 && <div className="review-photos">{shown.map((src) => <img key={src} src={src} alt="" />)}</div>}
    </div>
  );
}
