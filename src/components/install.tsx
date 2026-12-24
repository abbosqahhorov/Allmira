"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useT } from "./shop/i18n";

type InstallPrompt = Event & { prompt: () => Promise<{ outcome: "accepted" | "dismissed" }> };
type Way = "installed" | "button" | "iphone" | "inside" | "menu" | "loading";
let prompt: InstallPrompt | null = null, installed = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

const standalone = () => matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && navigator.standalone === true);
function way(): Way {
  const ua = navigator.userAgent;
  if (installed || standalone()) return "installed";
  if (prompt) return "button";
  // Instagram va shunga o'xshash ilovalar ichidagi oynadan o'rnatib bo'lmaydi
  if (/Instagram|FBAN|FBAV|Telegram/i.test(ua)) return "inside";
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iphone" : "menu";
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Har sahifada turadi: yordamchini yoqadi, o'rnatish taklifini ushlab qoladi, ko'rilgan tovarni saqlaydi */
export function AppHelper() {
  const path = usePathname();
  useEffect(() => {
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const offer = (e: Event) => { e.preventDefault(); prompt = e as InstallPrompt; tell(); };
    const done = () => { installed = true; prompt = null; tell(); };
    addEventListener("beforeinstallprompt", offer);
    addEventListener("appinstalled", done);
    return () => { removeEventListener("beforeinstallprompt", offer); removeEventListener("appinstalled", done); };
  }, []);
  useEffect(() => {
    if (!path.includes("/tovar/") || !standalone()) return;
    navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ keep: path + location.search })).catch(() => {});
  }, [path]);
  return null;
}

export function InstallSteps() {
  const t = useT();
  const now = useSyncExternalStore<Way>(subscribe, way, () => "loading");
  if (now === "loading") return null;
  if (now === "installed") return <p>{t("Ilova shu qurilmaga o'rnatilgan.")}</p>;
  if (now === "button") return <div><button type="button" className="button" onClick={async () => { const p = prompt; prompt = null; await p?.prompt(); tell(); }}>{t("Ilovani o'rnatish")}</button></div>;
  const steps = {
    iphone: [t("Shu sahifani Safari'da oching."), t("Pastdagi “Ulashish” belgisini bosing."), t("“Bosh ekranga qo'shish” (Add to Home Screen) ni tanlang."), t("“Qo'shish” ni bosing. Belgi ekranda paydo bo'ladi.")],
    inside: [t("O'ngdagi uch nuqtani bosing."), t("“Brauzerda ochish” ni tanlang."), t("Ochilgan sahifada shu yo'riqnomani davom ettiring.")],
    menu: [t("Brauzer menyusini, uch nuqtani bosing."), t("“Ilovani o'rnatish” yoki “Bosh ekranga qo'shish” ni tanlang."), t("“O'rnatish” ni bosing. Belgi ekranda paydo bo'ladi.")],
  }[now];
  return <ol className="install-steps">{steps.map((s) => <li key={s}>{s}</li>)}</ol>;
}
