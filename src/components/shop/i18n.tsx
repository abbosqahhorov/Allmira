"use client";

import NextLink from "next/link";
import { usePathname, useRouter as useNextRouter } from "next/navigation";
import { createContext, use, useMemo, type ComponentProps, type ReactNode } from "react";
import { localPath, makeT, splitPath, type Lang, type Params, type T } from "@/lib/i18n/core";
import type { UiKey } from "@/lib/i18n/ui";

const Context = createContext<T<UiKey>>(makeT("uz", () => undefined));

/** Yozuvlar serverdan faqat tanlangan tilda keladi */
export function I18nProvider({ lang, words, children }: { lang: Lang; words: Record<string, string>; children: ReactNode }) {
  const t = useMemo(() => makeT<UiKey>(lang, (key) => words[key]), [lang, words]);
  return <Context value={t}>{children}</Context>;
}

export const useT = () => use(Context);

/** Server ham, brauzer ham chizadigan komponent ichidagi yozuv */
export const Say = ({ k, v }: { k: UiKey; v?: Params }) => useT()(k, v);

/** Sayt ichidagi havola: xaridor tanlagan tilida qoladi */
export function Link({ href, ...rest }: Omit<ComponentProps<typeof NextLink>, "href"> & { href: string }) {
  return <NextLink href={localPath(useT().lang, href)} {...rest} />;
}

/** Til belgisisiz manzil: /ru/savat ham "/savat" */
export const usePath = () => splitPath(usePathname()).path;

export function useRouter() {
  const router = useNextRouter(), { lang } = useT();
  return useMemo(() => ({
    refresh: router.refresh,
    push: (path: string) => router.push(localPath(lang, path)),
    replace: (path: string, options?: { scroll?: boolean }) => router.replace(localPath(lang, path), options),
  }), [router, lang]);
}
