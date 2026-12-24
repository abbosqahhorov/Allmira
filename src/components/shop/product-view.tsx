"use client";

import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import { submitRestock } from "@/app/(shop)/actions";
import { sizeGroup } from "@/lib/sizes";
import type { Card } from "@/server/catalog";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { LikeButton, putAllInCart, putInCart, SizeButtons, type SizeOption } from "./buttons";
import { FeedbackForm, PhoneField } from "./feedback-form";
import { SizeFinder } from "./size-finder";
import { addToCart } from "./store";
import { toast } from "./toast";
import { Link, useRouter, useT } from "./i18n";

export function Gallery({ name, cardKey, photos, cutout, badge }: { name: string; cardKey: string; photos: string[]; cutout: string | null; badge: ReactNode }) {
  const t = useT();
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const main = photos[0];
  // Bitta suratli tovarda uchinchi kadr: shu suratning yaqindan ko'rinishi
  const images = [
    ...photos.map((src) => ({ src, className: undefined as string | undefined })),
    ...(cutout ? [{ src: cutout, className: "cutout" }] : []),
    ...(photos.length === 1 && main ? [{ src: main, className: "close-up" }] : []),
  ];
  return (
    <div className="gallery">
      {images.length > 1 && (
        <div className="gallery-thumbs">
          {images.map((m, i) => (
            <button key={i} type="button" aria-label={t("{i}-surat", { i: i + 1 })} aria-pressed={i === current} onClick={() => track.current!.scrollTo({ left: i * track.current!.clientWidth, behavior: "smooth" })}>
              <Image className={m.className} src={m.src} alt="" width={184} height={230} />
            </button>
          ))}
        </div>
      )}
      <div className="gallery-main">
        <div className="gallery-track" ref={track} tabIndex={0} role="group" aria-label={t("Tovar suratlari")} onScroll={(e) => setCurrent(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          {images.map((m, i) => <div key={i}><Image className={m.className} src={m.src} alt={t("{name}, {i}-surat", { name, i: i + 1 })} width={900} height={1200} priority={i === 0} sizes="(max-width: 820px) 100vw, 760px" /></div>)}
        </div>
        {badge}
        <LikeButton cardKey={cardKey} name={name} />
        {images.length > 1 && <span className="gallery-count">{current + 1} / {images.length}</span>}
      </div>
    </div>
  );
}

export type BuyOption = SizeOption & { stores: Record<number, number> };

export function BuyBox({ price, color, options, stores, children, after }: {
  /** Telefonda pastdagi tugma yonida ko'rinadi */
  price: ReactNode; color: string | undefined; options: BuyOption[]; stores: { id: number; name: string }[]; children: ReactNode; after: ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const single = options.length === 1 && !options[0]!.label ? options[0]! : null;
  const [picked, setPicked] = useState<number | null>(single?.id ?? null);
  const [missing, setMissing] = useState<number | null>(null);
  const option = options.find((o) => o.id === picked);
  const wanted = options.find((o) => o.id === missing);
  const soldOut = options.every((o) => o.available <= 0);
  const group = sizeGroup(options.map((o) => o.label));

  const withPicked = (run: (id: number) => void) => () => {
    if (picked === null) toast({ text: t("Avval razmerni tanlang") });
    else run(picked);
  };
  return (
    <>
      {!single && (
        <div>
          <div className="size-head">
            <span>{t("Razmer")}{option && <>: <b>{option.label}</b></>}</span>
            {group && <SizeFinder group={group} options={options} onPick={setPicked} />}
          </div>
          <SizeButtons options={options} selected={picked} onPick={setPicked} onMissing={setMissing} />
        </div>
      )}
      <div className="buy-actions">
        <div className="buy-bar">
          <span>{price}{[color, option?.label].filter(Boolean).join(", ")}</span>
          <button type="button" className="button" disabled={soldOut} onClick={withPicked(putInCart)}>
            {soldOut ? t("Tugagan") : picked === null ? t("Razmerni tanlang") : t("Savatga")}
          </button>
        </div>
        <button type="button" className="button soft" disabled={soldOut} onClick={withPicked((id) => { addToCart(id); router.push("/buyurtma"); })}>
          {t("Hoziroq olish")}
        </button>
      </div>
      {single && soldOut && <button type="button" className="link" onClick={() => setMissing(single.id)}>{t("Kelsa, xabar bering")}</button>}
      <ul className="terms">
        {children}
        <li>
          <Icon name="store" />
          <span>
            <b>{t("Do'kondan olish: bepul")}</b>
            {option ? stores.map((s) => `${s.name}: ${option.stores[s.id] ? t("{n} ta", { n: option.stores[s.id]! }) : t("yo'q")}`).join(", ") : t("Razmerni tanlang, qaysi do'konda borligi chiqadi")}
          </span>
        </li>
        {after}
      </ul>
      {wanted && (
        <Dialog title={t("Kelsa, xabar beramiz")} className="size-dialog" onClose={() => setMissing(null)}>
          <FeedbackForm action={submitRestock.bind(null, wanted.id)} button={t("Xabar bering")}>
            <p className="muted">{wanted.label ? t("{label} razmer hozir tugagan.", { label: wanted.label }) : t("Bu tovar hozir tugagan.")} {t("Raqamingizni qoldiring, kelsa operator qo'ng'iroq qiladi.")}</p>
            <PhoneField />
          </FeedbackForm>
        </Dialog>
      )}
    </>
  );
}

/** "Birga olsangiz": belgilangan tovarlar birga savatga tushadi */
export function Together({ cards }: { cards: Card[] }) {
  const t = useT();
  const [off, setOff] = useState<string[]>([]);
  const chosen = cards.filter((c) => !off.includes(c.key));
  return (
    <div className="together">
      <div className="together-list">
        {cards.map((c, i) => (
          <div key={c.key}>
            <input
              type="checkbox" aria-label={c.name} checked={!off.includes(c.key)} disabled={i === 0}
              onChange={(e) => setOff(e.target.checked ? off.filter((k) => k !== c.key) : [...off, c.key])}
            />
            <Link href={c.href}>{c.photos[0] && <Image src={c.photos[0]} alt="" width={224} height={280} />}</Link>
            <span>{c.name}<b>{t.som(c.price)}</b></span>
          </div>
        ))}
      </div>
      <div className="together-total">
        <span>{t.rich("Jami {b} ta", { n: chosen.length, b: <b key="n">{chosen.length}</b> })}</span>
        <b>{t.som(chosen.reduce((sum, c) => sum + c.price, 0))}</b>
        <button type="button" className="button" onClick={() => putAllInCart(chosen.map((c) => c.variants.find((v) => v.available > 0)!.id), t)}>{t("Savatga")}</button>
      </div>
    </div>
  );
}
