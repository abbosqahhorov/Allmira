"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { getBanners } from "@/server/content";
import { Icon } from "../icon";
import { Link, useT } from "./i18n";

export type BannerItem = Pick<Awaited<ReturnType<typeof getBanners>>[number], "id" | "title" | "subtitle" | "buttonText" | "href" | "theme" | "images" | "place">;

export function Banners({ items }: { items: BannerItem[] }) {
  const t = useT();
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const move = (step: number) => {
    const el = track.current!;
    el.scrollTo({ left: ((current + step + items.length) % items.length) * el.clientWidth, behavior: "smooth" });
  };
  if (!items.length) return null;
  return (
    <div className="banners">
      <div className="banner-track" ref={track} tabIndex={0} role="group" aria-label={t("Bannerlar")} onScroll={(e) => setCurrent(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
        {items.map((b, i) => {
          const Title = i ? "h2" : "h1";
          return (
            <div key={b.id} className={`banner ${b.theme}`}>
              <div className="banner-text">
                <Title>{b.title}</Title>
                <p>{b.subtitle}</p>
                <Link className="button" href={b.href}>{b.buttonText}</Link>
              </div>
              <div className="banner-images">
                {b.images.map((src) => <Image key={src} src={src} alt="" width={339} height={600} priority={i === 0} sizes="240px" />)}
              </div>
            </div>
          );
        })}
      </div>
      {items.length > 1 && (
        <div className="banner-nav">
          <button type="button" onClick={() => move(-1)} aria-label={t("Oldingi banner")}><Icon name="left" /></button>
          <span>{current + 1} / {items.length}</span>
          <button type="button" onClick={() => move(1)} aria-label={t("Keyingi banner")}><Icon name="right" /></button>
        </div>
      )}
    </div>
  );
}
