"use client";

import { useSyncExternalStore } from "react";
import { useT } from "./i18n";

const subscribe = (notify: () => void) => {
  addEventListener("online", notify);
  addEventListener("offline", notify);
  return () => { removeEventListener("online", notify); removeEventListener("offline", notify); };
};

export function OfflineNotice() {
  const t = useT();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return online ? null : <p className="offline" role="status">{t("Internet yo'q. Savatingiz saqlangan, ulanish tiklansa davom etasiz.")}</p>;
}
