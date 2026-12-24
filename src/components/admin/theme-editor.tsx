"use client";

import { useState, useTransition, type CSSProperties } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { changeTheme } from "@/app/boshqaruv/site-actions";
import {
  CORNERS, DEFAULT_THEME, FONT_IDS, FONTS, fontStack, HEADING_ONLY, HEX, PALETTES, PREVIEW_COOKIE, themeColors, themeVars, writePreview,
  type Corners, type FontId, type Theme,
} from "@/lib/theme";
import { Icon } from "../icon";
import { useT } from "./i18n";

const COLORS = [["accent", "Asosiy rang", "Tugma, havola va logotip"], ["background", "Sahifa foni", "Och rang bo'lsin"], ["sale", "Chegirma rangi", "Narx va belgilar"]] as const;
const same = (a: Theme, b: Theme) => (Object.keys(DEFAULT_THEME) as (keyof Theme)[]).every((k) => a[k] === b[k]);

export function ThemeEditor({ saved, logo }: { saved: Theme; logo: string }) {
  const t = useT();
  const [theme, setTheme] = useState(saved);
  const [live, setLive] = useState(saved);
  const [result, setResult] = useState<FormResult>(null);
  const [pending, start] = useTransition();
  const set = (patch: Partial<Theme>) => { setTheme({ ...theme, ...patch }); setResult(null); };
  const shown = themeColors(theme);
  const adjusted = COLORS.filter(([key]) => shown[key] !== theme[key]).map(([, name]) => t.say(name).toLowerCase());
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
          <h2>{t("Ranglar")}</h2>
          <div className="palettes" role="group" aria-label={t("Tayyor ranglar")}>
            {PALETTES.map((p) => (
              <button key={p.name} type="button" aria-pressed={p.accent === theme.accent && p.background === theme.background && p.sale === theme.sale} onClick={() => set({ accent: p.accent, background: p.background, sale: p.sale })}>
                <i style={{ background: `linear-gradient(135deg, ${p.accent} 0 60%, ${p.background} 60% 80%, ${p.sale} 80%)` }} />{t.say(p.name)}
              </button>
            ))}
          </div>
          <div className="color-inputs">
            {COLORS.map(([key, name, hint]) => (
              <label key={key}><input type="color" value={theme[key]} onChange={(e) => HEX.test(e.target.value) && set({ [key]: e.target.value })} /><span><b>{t.say(name)}</b><small>{t.say(hint)}</small></span></label>
            ))}
          </div>
          {adjusted.length > 0 && <p className="muted note">{t("Yozuvlar o'qilishi uchun {colors} saytda biroz moslab ishlatiladi. O'ngdagi ko'rinishda xuddi saytdagidek.", { colors: adjusted.join(", ") })}</p>}
        </section>
        <section className="panel stack">
          <h2>{t("Shriftlar")}</h2>
          <div><p className="options-title">{t("Sarlavhalar")}</p>{fontButtons("headingFont", FONT_IDS)}</div>
          <div><p className="options-title">{t("Oddiy matn")}</p>{fontButtons("bodyFont", FONT_IDS.filter((id) => !HEADING_ONLY.includes(id)))}</div>
        </section>
        <section className="panel stack">
          <h2>{t("Burchaklar")}</h2>
          <div className="font-options">
            {(Object.keys(CORNERS) as Corners[]).map((id) => <button key={id} type="button" aria-pressed={theme.corners === id} style={{ borderRadius: CORNERS[id].small }} onClick={() => set({ corners: id })}>{t.say(CORNERS[id].name)}</button>)}
          </div>
        </section>
      </div>
      <div className="stack sticky">
        <ThemePreview theme={theme} logo={logo} />
        <section className="panel stack save-bar">
          <div className="buttons">
            <button type="button" className="button" disabled={pending || same(theme, live)} onClick={() => save(theme)}>{t("Saytga qo'yish")}</button>
            <button type="button" className="button soft" onClick={() => { document.cookie = `${PREVIEW_COOKIE}=${writePreview(theme)}; path=/; max-age=7200; samesite=lax`; open("/", "_blank"); }}>{t("Butun saytda sinash")}</button>
          </div>
          {!same(theme, DEFAULT_THEME) && <button type="button" className="link" disabled={pending} onClick={() => setTheme(DEFAULT_THEME)}>{t("Asl ko'rinishni tanlash")}</button>}
          {result?.error && <p className="notice bad" role="alert">{result.error}</p>}
          {result?.ok && <p className="notice good" role="status">{result.ok}</p>}
          <p className="muted note">{t("Sinash faqat shu brauzerda ishlaydi, xaridorlar eski ko'rinishni ko'radi.")}</p>
        </section>
      </div>
    </div>
  );
}

function ThemePreview({ theme, logo }: { theme: Theme; logo: string }) {
  const t = useT();
  return (
    <div className="theme-preview" style={themeVars(theme) as CSSProperties} role="img" aria-label={t("Sayt qanday ko'rinishi")}>
      <div className="tp-head"><b className="tp-logo">{logo}</b><span className="tp-search"><Icon name="search" /> {t("Palto, kurtka")}</span><Icon name="heart" /><Icon name="bag" /></div>
      <div className="tp-body">
        <div className="tp-hero"><div><h2>{t("Yangi mavsum kiyimlari")}</h2><p>{t("Uyga yetkazamiz yoki do'kondan olasiz")}</p><span className="button">{t("Ko'rish")}</span></div>{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/namuna/palto-k.webp" alt="" /></div>
        <div className="tp-cards">
          {[["koylak", t("Atlas ko'ylak"), "389 000", "450 000"], ["jinsi", t("Keng jinsi"), "299 000", ""]].map(([img, name, price, old]) => (
            <div key={img}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/namuna/${img}.webp`} alt="" />{old && <span className="tp-badge">−14%</span>}<b className={old ? "sale" : undefined}>{t("{price} so'm", { price: price! })}</b>{old && <s className="muted">{old}</s>}<span>{name}</span><span className="button soft">{t("Savatga")}</span></div>
          ))}
        </div>
      </div>
      <div className="tp-foot"><b className="tp-logo">{logo}</b><span>{t("Yetkazish va to'lov")}</span></div>
    </div>
  );
}
