"use client";

import { createContext, use, useMemo, useTransition, type ReactNode } from "react";
import { changeLanguage } from "@/app/boshqaruv/actions";
import { I18nProvider } from "@/components/shop/i18n";
import { LANG_INFO, LANGS, type Lang } from "@/lib/i18n/core";
import { makeStaffT } from "@/lib/i18n/say";

const Context = createContext(makeStaffT("uz", new Map()));

/** Sayt bilan umumiy oynalar (almashtirish so'rovi, yulduzlar) ham xodim tilida chiqadi */
export function StaffI18n({ lang, words, children }: { lang: Lang; words: Record<string, string>; children: ReactNode }) {
  const t = useMemo(() => makeStaffT(lang, new Map(Object.entries(words))), [lang, words]);
  return <I18nProvider lang={lang} words={words}><Context value={t}><div lang={lang} className="contents">{children}</div></Context></I18nProvider>;
}

export const useT = () => use(Context);

/** Xodim tili: hisobida saqlanadi, boshqa qurilmada ham shu til ochiladi */
export function StaffLanguages() {
  const { lang } = useT();
  const [pending, start] = useTransition();
  return (
    <div className="segments" role="group" aria-label="Til, язык, language">
      {LANGS.map((l) => <button key={l} type="button" lang={l} aria-pressed={l === lang} disabled={pending} onClick={() => start(() => changeLanguage(l))}>{LANG_INFO[l].name}</button>)}
    </div>
  );
}
