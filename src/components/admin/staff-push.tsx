"use client";

import { useEffect } from "react";
import { followWorkHere } from "@/app/boshqaruv/push-actions";
import { InstallSteps } from "../install";
import { keepPush, PushDenied, usePush } from "../push";
import { useT } from "./i18n";

/** Xodim yoqqan qurilma: qayta kirsa, xabar yana o'zi ulanadi. Xaridor sifatida yoqqani bunga kirmaydi */
const FLAG = "allmira-ish-xabari";
const wanted = () => { try { return localStorage.getItem(FLAG) === "1"; } catch { return false; } };
const want = (on: boolean) => { try { if (on) localStorage.setItem(FLAG, "1"); else localStorage.removeItem(FLAG); } catch { /* yopiq rejim */ } };

export function KeepStaffPush() {
  useEffect(() => { if (wanted() && "Notification" in window) keepPush(followWorkHere).catch(() => {}); }, []);
  return null;
}

export function StaffPush() {
  const t = useT();
  const { state, busy, failed, start, stop } = usePush(async (device) => { const ok = await followWorkHere(device); if (ok) want(true); return ok; });
  if (state === "loading") return null;
  if (state === "none") return <p>{t("Bu brauzer xabarni qo'llamaydi. Chrome yoki Safari'da oching.")}</p>;
  if (state === "install") return <><p>{t("iPhone'da avval ilovani bosh ekranga o'rnating, keyin shu yerdan yoqing.")}</p><InstallSteps /></>;
  if (state === "denied") return <PushDenied />;
  if (state === "on" && wanted()) return (
    <><p><span className="status active">{t("Yoqilgan")}</span></p><div><button type="button" className="button soft" disabled={busy} onClick={() => { want(false); void stop(); }}>{t("Xabarni to'xtatish")}</button></div></>
  );
  return (
    <>
      {failed && <p className="notice bad" role="alert">{t("Xabar yoqilmadi. Birozdan keyin qayta urining")}</p>}
      <div><button type="button" className="button" disabled={busy} onClick={start}>{t("Xabarni yoqish")}</button></div>
    </>
  );
}
