"use client";

import { useState, useTransition, type CSSProperties } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { changeTheme } from "@/app/boshqaruv/site-actions";
import {
  CORNERS, DEFAULT_THEME, FONT_IDS, FONTS, fontStack, HEADING_ONLY, HEX, PALETTES, PREVIEW_COOKIE, themeColors, themeVars, writePreview,
  type Corners, type FontId, type Theme,
} from "@/lib/theme";
import { Icon } from "../icon";

const COLORS = [["accent", "Asosiy rang", "Tugma, havola va logotip"], ["background", "Sahifa foni", "Och rang bo'lsin"], ["sale", "Chegirma rangi", "Narx va belgilar"]] as const;
const same = (a: Theme, b: Theme) => (Object.keys(DEFAULT_THEME) as (keyof Theme)[]).every((k) => a[k] === b[k]);

export function ThemeEditor({ saved, logo }: { saved: Theme; logo: string }) {
  const [theme, setTheme] = useState(saved);
  const [live, setLive] = useState(saved);
  const [result, setResult] = useState<FormResult>(null);
  const [pending, start] = useTransition();
  const set = (patch: Partial<Theme>) => { setTheme({ ...theme, ...patch }); setResult(null); };
  const shown = themeColors(theme);
  const adjusted = COLORS.filter(([key]) => shown[key] !== theme[key]).map(([, name]) => name.toLowerCase());
  const clearPreview = () => { document.cookie = `${PREVIEW_COOKIE}=; path=/; max-age=0`; };
  const save = (next: Theme | null) => start(async () => {
    const r = await changeTheme(next);
    setResult(r);
    if (r?.ok) { const now = next ?? DEFAULT_THEME; setTheme(now); setLive(now); clearPreview(); }
  });
  const fontButtons = (key: "headingFont" | "bodyFont", ids: readonly FontId[]) => (
    <div className="font-options">
      {ids.map((id) => <button key={id} type="button" aria-pressed={theme[key] === id} style={{ fontFamily: fontStack(id) }} onClick={() => set({ [key]: id })}>{FONTS[id].name}</button>)}
    </div>
  );
  return (
    <div className="theme-editor">
      <div className="stack">
        <section className="panel stack">
          <h2>Ranglar</h2>
          <div className="palettes" role="group" aria-label="Tayyor ranglar">
            {PALETTES.map((p) => (
              <button key={p.name} type="button" aria-pressed={p.accent === theme.accent && p.background === theme.background && p.sale === theme.sale} onClick={() => set({ accent: p.accent, background: p.background, sale: p.sale })}>
                <i style={{ background: `linear-gradient(135deg, ${p.accent} 0 60%, ${p.background} 60% 80%, ${p.sale} 80%)` }} />{p.name}
              </button>
            ))}
          </div>
          <div className="color-inputs">
            {COLORS.map(([key, name, hint]) => (
              <label key={key}><input type="color" value={theme[key]} onChange={(e) => HEX.test(e.target.value) && set({ [key]: e.target.value })} /><span><b>{name}</b><small>{hint}</small></span></label>
            ))}
          </div>
          {adjusted.length > 0 && <p className="muted note">Yozuvlar o'qilishi uchun {adjusted.join(", ")} saytda biroz moslab ishlatiladi. O'ngdagi ko'rinishda xuddi saytdagidek.</p>}
        </section>
        <section className="panel stack">
          <h2>Shriftlar</h2>
          <div><p className="options-title">Sarlavhalar</p>{fontButtons("headingFont", FONT_IDS)}</div>
          <div><p className="options-title">Oddiy matn</p>{fontButtons("bodyFont", FONT_IDS.filter((id) => !HEADING_ONLY.includes(id)))}</div>
        </section>
        <section className="panel stack">
          <h2>Burchaklar</h2>
          <div className="font-options">
            {(Object.keys(CORNERS) as Corners[]).map((id) => <button key={id} type="button" aria-pressed={theme.corners === id} style={{ borderRadius: CORNERS[id].small }} onClick={() => set({ corners: id })}>{CORNERS[id].name}</button>)}
          </div>
        </section>
      </div>
      <div className="stack sticky">
        <ThemePreview theme={theme} logo={logo} />
        <section className="panel stack save-bar">
          <div className="buttons">
            <button type="button" className="button" disabled={pending || same(theme, live)} onClick={() => save(theme)}>Saytga qo'yish</button>
            <button type="button" className="button soft" onClick={() => { document.cookie = `${PREVIEW_COOKIE}=${writePreview(theme)}; path=/; max-age=7200; samesite=lax`; open("/", "_blank"); }}>Butun saytda sinash</button>
          </div>
          {!same(theme, DEFAULT_THEME) && <button type="button" className="link" disabled={pending} onClick={() => setTheme(DEFAULT_THEME)}>Asl ko'rinishni tanlash</button>}
          {result?.error && <p className="notice bad" role="alert">{result.error}</p>}
          {result?.ok && <p className="notice good" role="status">{result.ok}</p>}
          <p className="muted note">Sinash faqat shu brauzerda ishlaydi, xaridorlar eski ko'rinishni ko'radi.</p>
        </section>
      </div>
    </div>
  );
}

function ThemePreview({ theme, logo }: { theme: Theme; logo: string }) {
  return (
    <div className="theme-preview" style={themeVars(theme) as CSSProperties} role="img" aria-label="Sayt qanday ko'rinishi">
      <div className="tp-head"><b className="tp-logo">{logo}</b><span className="tp-search"><Icon name="search" /> Palto, kurtka</span><Icon name="heart" /><Icon name="bag" /></div>
      <div className="tp-body">
        <div className="tp-hero"><div><h2>Yangi mavsum kiyimlari</h2><p>Uyga yetkazamiz yoki do'kondan olasiz</p><span className="button">Ko'rish</span></div>{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/namuna/palto-k.webp" alt="" /></div>
        <div className="tp-cards">
          {[["koylak", "Atlas ko'ylak", "389 000", "450 000"], ["jinsi", "Keng jinsi", "299 000", ""]].map(([img, name, price, old]) => (
            <div key={img}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/namuna/${img}.webp`} alt="" />{old && <span className="tp-badge">−14%</span>}<b className={old ? "sale" : undefined}>{price} so'm</b>{old && <s className="muted">{old}</s>}<span>{name}</span><span className="button soft">Savatga</span></div>
          ))}
        </div>
      </div>
      <div className="tp-foot"><b className="tp-logo">{logo}</b><span>Yetkazish va to'lov</span></div>
    </div>
  );
}
