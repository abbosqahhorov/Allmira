"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { enterFromTelegram } from "@/app/(shop)/kabinet/kirish/actions";
import { toast } from "./toast";
import { usePath, useRouter, useT } from "./i18n";

/** Do'kon Telegram ichida (mini-ilova) ochilgandagi yordamchi. Oddiy brauzerda Telegram kodi umuman yuklanmaydi */
type WebApp = {
  initData: string;
  isVersionAtLeast: (version: string) => boolean;
  ready: () => void;
  expand: () => void;
  disableVerticalSwipes: () => void;
  enableClosingConfirmation: () => void;
  disableClosingConfirmation: () => void;
  setHeaderColor: (color: string) => void;
  setBackgroundColor: (color: string) => void;
  openLink: (url: string) => void;
  openTelegramLink: (url: string) => void;
  requestContact: (done: (shared: boolean) => void) => void;
  BackButton: { show: () => void; hide: () => void; onClick: (run: () => void) => void; offClick: (run: () => void) => void };
};
declare global { interface Window { Telegram?: { WebApp?: WebApp } } }

const SCRIPT = "https://telegram.org/js/telegram-web-app.js";
const OPENED = "allmira-telegram", ENTERED = "allmira-telegram-kirdi";
const remembered = (key: string) => { try { return sessionStorage.getItem(key); } catch { return null; } };
const remember = (key: string, value: string) => { try { sessionStorage.setItem(key, value); } catch { /* xotira yopiq */ } };

let app: WebApp | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
/** Telegram ichida bo'lsa, uning imkoniyatlari. Boshqa joyda null */
export const useTelegram = () => useSyncExternalStore(subscribe, () => app, () => null);
/** Hodisa ichida so'rash uchun: sahifa Telegram ichida ochilganmi */
export const inTelegram = () => app !== null || remembered(OPENED) !== null;
/** Brauzerdagi Telegram saytni o'z oynasi ichida ochadi, cookie u yerda boshqacha yoziladi */
export const isFramed = () => window.self !== window.top;

function load() {
  if (app || document.querySelector(`script[src="${SCRIPT}"]`)) return;
  const script = document.createElement("script");
  script.src = SCRIPT;
  script.onload = () => {
    const found = window.Telegram?.WebApp;
    if (!found?.initData) return;
    app = found;
    listeners.forEach((l) => l());
  };
  document.head.append(script);
}

const hex = (color: string) => (/^#[0-9a-f]{6}$/i.test(color) ? color : "#ffffff");

export function MiniApp() {
  const telegram = useTelegram(), path = usePath(), router = useRouter();

  useEffect(() => {
    // Telegram ochgan manzil oxirida o'z belgisini qo'yadi, keyingi sahifalarda u bo'lmaydi
    if (!location.hash.includes("tgWebAppData=") && !remembered(OPENED)) return;
    remember(OPENED, "1");
    load();
  }, []);

  useEffect(() => {
    if (!telegram) return;
    const color = hex(getComputedStyle(document.documentElement).getPropertyValue("--card").trim());
    document.documentElement.dataset.telegram = "";
    if (telegram.isVersionAtLeast("6.9")) telegram.setHeaderColor(color);
    if (telegram.isVersionAtLeast("6.1")) telegram.setBackgroundColor(color);
    // Ro'yxatni pastga surganda do'kon yopilib ketmasin
    if (telegram.isVersionAtLeast("7.7")) telegram.disableVerticalSwipes();
    telegram.expand();
    telegram.ready();
    // Har ochilishda bir marta: chiqib ketgan xaridor shu ochilishda qaytadan kirgizilmaydi
    if (remembered(ENTERED) !== telegram.initData) {
      enterFromTelegram(telegram.initData, isFramed()).then((state) => {
        if (state === "in" || state === "same") remember(ENTERED, telegram.initData);
        if (state === "in") router.refresh();
      }, () => {});
    }
    const follow = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || event.defaultPrevented || !/^https?:$/.test(link.protocol) || link.origin === location.origin) return;
      event.preventDefault();
      if (/^(t|telegram)\.me$/.test(link.hostname)) telegram.openTelegramLink(link.href);
      else telegram.openLink(link.href);
    };
    document.addEventListener("click", follow);
    return () => document.removeEventListener("click", follow);
  }, [telegram]);

  useEffect(() => {
    if (!telegram?.isVersionAtLeast("6.2")) return;
    if (path === "/buyurtma") telegram.enableClosingConfirmation();
    else telegram.disableClosingConfirmation();
    const { BackButton } = telegram;
    if (path === "/") { BackButton.hide(); return; }
    const back = () => {
      // Xabardagi tugma ichki sahifani ochgan bo'lsa, ortda sahifa yo'q va hech narsa bo'lmaydi: bosh sahifaga o'tadi
      const home = setTimeout(() => router.push("/"), 400);
      addEventListener("popstate", () => clearTimeout(home), { once: true });
      history.back();
    };
    BackButton.show();
    BackButton.onClick(back);
    return () => BackButton.offClick(back);
  }, [telegram, path, router]);
  return null;
}

/** Raqamni Telegram botga yuboradi, bot uni kabinetga ulaydi. Shuni kutib, kirib olinadi */
const TRIES = 10;
export function useTelegramSignIn(telegram: WebApp | null) {
  const t = useT(), router = useRouter();
  const [state, setState] = useState<"idle" | "waiting" | "failed">("idle");
  if (!telegram?.isVersionAtLeast("6.9")) return null;
  const check = async () => {
    for (let i = 0; i < TRIES; i++) {
      const found = await enterFromTelegram(telegram.initData, isFramed()).catch(() => null);
      if (found === "in" || found === "same") {
        remember(ENTERED, telegram.initData);
        toast({ text: t("Kabinetga kirdingiz") });
        router.replace("/kabinet");
        router.refresh();
        return;
      }
      await new Promise((done) => setTimeout(done, 1000));
    }
    setState("failed");
  };
  return {
    state,
    start: async () => {
      setState("waiting");
      // Raqami oldin ulangan bo'lsa, qayta so'ralmaydi
      const known = await enterFromTelegram(telegram.initData, isFramed()).catch(() => null);
      if (known === "in" || known === "same") return check();
      if (known === null) return setState("failed");
      telegram.requestContact((shared) => { if (shared) void check(); else setState("idle"); });
    },
  };
}
