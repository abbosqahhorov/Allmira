"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Icon } from "../icon";
import { LikeButton, putInCart, SizeButtons, type SizeOption } from "./buttons";
import { addToCart } from "./store";
import { toast } from "./toast";

export function Gallery({ name, cardKey, photos, cutout }: { name: string; cardKey: string; photos: string[]; cutout: string | null }) {
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const images = [...photos.map((src) => ({ src, className: undefined })), ...(cutout ? [{ src: cutout, className: "cutout" }] : [])];
  return (
    <div className="gallery">
      <div className="gallery-track" ref={track} tabIndex={0} role="group" aria-label="Tovar suratlari" onScroll={(e) => setCurrent(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {images.map((m, i) => <div key={m.src}><Image className={m.className} src={m.src} alt={`${name}, ${i + 1}-surat`} width={900} height={1200} priority={i === 0} sizes="(max-width: 820px) 100vw, 760px" /></div>)}
      </div>
      <LikeButton cardKey={cardKey} name={name} />
      {images.length > 1 && (
        <div className="gallery-dots">
          {images.map((m, i) => (
            <button key={m.src} type="button" aria-label={`${i + 1}-surat`} aria-pressed={i === current} onClick={() => track.current!.scrollTo({ left: i * track.current!.clientWidth, behavior: "smooth" })}>
              <Image className={m.className} src={m.src} alt="" width={88} height={108} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export type BuyOption = SizeOption & { stores: Record<number, number> };

export function BuyBox({ options, stores, children }: {
  options: BuyOption[]; stores: { id: number; name: string }[]; children: ReactNode;
}) {
  const router = useRouter();
  const single = options.length === 1 && !options[0]!.label ? options[0]! : null;
  const [picked, setPicked] = useState<number | null>(single?.id ?? null);
  const option = options.find((o) => o.id === picked);
  const soldOut = options.every((o) => o.available <= 0);

  const withPicked = (run: (id: number) => void) => () => {
    if (picked === null) toast({ text: "Avval razmerni tanlang" });
    else run(picked);
  };
  return (
    <>
      {!single && (
        <div>
          <span>Razmer{option && <>: <b>{option.label}</b></>}</span>
          <SizeButtons options={options} selected={picked} onPick={setPicked} />
        </div>
      )}
      <div className="buy-actions">
        <button type="button" className="button" disabled={soldOut} onClick={withPicked(putInCart)}>
          {soldOut ? "Tugagan" : picked === null ? "Razmerni tanlang" : "Savatga"}
        </button>
        <button type="button" className="button soft" disabled={soldOut} onClick={withPicked((id) => { addToCart(id); router.push("/buyurtma"); })}>
          Hoziroq olish
        </button>
      </div>
      <ul className="terms">
        {children}
        <li>
          <Icon name="store" />
          <span>
            <b>Do'kondan olish: bepul</b>
            {option ? stores.map((s) => `${s.name}: ${option.stores[s.id] ? `${option.stores[s.id]} ta` : "yo'q"}`).join(", ") : "Razmerni tanlang, qaysi do'konda borligi chiqadi"}
          </span>
        </li>
      </ul>
    </>
  );
}
