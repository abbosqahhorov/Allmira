"use client";

import Image from "next/image";
import { useState } from "react";

/** Telefonda suratlar barmoq bilan suriladi, kompyuterda sichqoncha borganda ikkinchisi chiqadi */
export function CardPhotos({ photos, cutout, alt }: { photos: string[]; cutout: string | null; alt: string }) {
  const [current, setCurrent] = useState(0);
  const count = photos.length + (cutout ? 1 : 0);
  return (
    <>
      <span className="card-photos" onScroll={(e) => setCurrent(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {photos.map((src, i) => <Image key={src} className={i ? "more" : undefined} src={src} alt={i ? "" : alt} width={450} height={600} sizes="(max-width: 820px) 50vw, 280px" />)}
        {cutout && <Image className="cutout" src={cutout} alt="" width={339} height={600} sizes="(max-width: 820px) 50vw, 280px" />}
      </span>
      {count > 1 && <span className="card-dots">{Array.from({ length: count }, (_, i) => <i key={i} className={i === current ? "on" : undefined} />)}</span>}
    </>
  );
}
