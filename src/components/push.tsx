"use client";

import { useEffect, useState } from "react";
import { followOrderHere, getPushKey, stopPushHere } from "@/app/(shop)/push-actions";
import { Icon } from "./icon";
import { Link, useT } from "./shop/i18n";
import { useMyOrders } from "./shop/store";

/** install: iPhone xabarni faqat bosh ekranga o'rnatilgan ilovaga beradi */
export type PushState = "loading" | "none" | "install" | "ask" | "denied" | "on";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const subscription = async () => (supported() ? (await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()) ?? null : null);

export async function pushState(): Promise<PushState> {
  if (!supported()) return /iPhone|iPad|iPod/.test(navigator.userAgent) ? "install" : "none";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && (await subscription()) ? "on" : "ask";
}

/** Ruxsat so'raydi va qurilmani follow bilan serverga yozadi */
export async function startPush(follow: (device: PushSubscriptionJSON) => Promise<boolean>): Promise<PushState | "failed"> {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return permission === "denied" ? "denied" : "ask";
    const { pushManager } = await navigator.serviceWorker.ready;
    const device = (await pushManager.getSubscription()) ?? (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: await getPushKey() }));
    return (await follow(device.toJSON())) ? "on" : "failed";
  } catch (error) {
    console.error("Xabar yoqilmadi", error);
    return "failed";
  }
}

/** Avval yoqilgan bo'lsa, shu qurilmani yana yozib qo'yadi */
export async function keepPush(follow: (device: PushSubscriptionJSON) => Promise<boolean>) {
  const device = Notification.permission === "granted" ? await subscription() : null;
  if (device) await follow(device.toJSON());
}

export async function stopPush() {
  const device = await subscription().catch(() => null);
  if (!device) return;
  await Promise.allSettled([stopPushHere(device.endpoint), device.unsubscribe()]);
}

export function usePush(follow: (device: PushSubscriptionJSON) => Promise<boolean>) {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { pushState().then(setState, () => setState("none")); }, []);
  const run = async (work: () => Promise<PushState | "failed">) => {
    setBusy(true); setFailed(false);
    const next = await work();
    setBusy(false);
    if (next === "failed") setFailed(true); else setState(next);
  };
  return { state, busy, failed, start: () => run(() => startPush(follow)), stop: () => run(async () => { await stopPush(); return "ask"; }) };
}

export function PushDenied() {
  return <p className="muted">{useT()("Xabarga ruxsat berilmagan. Brauzer sozlamasidan shu saytga ruxsat bering.")}</p>;
}

/** Buyurtma sahifasida: "xabar beraylikmi?". O'z buyurtmasida ruxsat oldin berilgan bo'lsa, qayta so'ramaydi */
export function OrderPush({ token }: { token: string }) {
  const t = useT();
  const mine = useMyOrders().includes(token);
  const [follows, setFollows] = useState(false);
  const { state, busy, failed, start } = usePush((device) => followOrderHere(device, token));
  useEffect(() => {
    if (state !== "on" || !mine) return;
    keepPush((device) => followOrderHere(device, token)).then(() => setFollows(true), () => {});
  }, [state, mine, token]);
  if (state === "loading" || state === "none") return null;
  if (state === "install") return <p className="muted">{t("iPhone'da xabar olish uchun saytni bosh ekranga o'rnating.")} <Link className="link" href="/ilova">{t("Qanday o'rnatiladi")}</Link></p>;
  if (state === "denied") return <PushDenied />;
  if (state === "on" && follows) return <p className="muted">{t("Holat o'zgarsa, shu qurilmaga xabar boradi.")}</p>;
  if (state === "on" && mine) return null;
  return (
    <div className="push-ask">
      <Icon name="bell" />
      <div>
        <b>{t("Buyurtma haqida xabar beraylikmi?")}</b>
        <p className="muted">{t("Holati o'zgarganda shu qurilmaga xabar boradi. Reklama yubormaymiz.")}</p>
        {failed && <p className="error" role="alert">{t("Xabar yoqilmadi. Birozdan keyin qayta urining")}</p>}
        <button type="button" className="button small" disabled={busy} onClick={async () => { await start(); setFollows(true); }}>{t("Ha, xabar bering")}</button>
      </div>
    </div>
  );
}

/** Ma'lumotlarim sahifasida: yoqilgan bo'lsa, to'xtatish */
export function PushStatus() {
  const t = useT();
  const { state, busy, stop } = usePush(async () => false);
  if (state !== "on") return null;
  return (
    <section className="panel stack">
      <h2>{t("Shu qurilmadagi xabarlar")}</h2>
      <p>{t("Buyurtma holati o'zgarsa, shu qurilmaga xabar boradi.")}</p>
      <div><button type="button" className="button soft" disabled={busy} onClick={stop}>{t("Xabarni to'xtatish")}</button></div>
    </section>
  );
}
