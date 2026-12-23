"use client";

import { useSyncExternalStore } from "react";

const subscribe = (notify: () => void) => {
  addEventListener("online", notify);
  addEventListener("offline", notify);
  return () => { removeEventListener("online", notify); removeEventListener("offline", notify); };
};

export function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return online ? null : <p className="offline" role="status">Internet yo'q. Savatingiz saqlangan, ulanish tiklansa davom etasiz.</p>;
}
