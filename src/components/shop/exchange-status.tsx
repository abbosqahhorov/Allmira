"use client";

import { useActionState } from "react";
import { useT } from "./i18n";

/** Mijoz o'z so'rovini tovar almashtirilgunga qadar bekor qila oladi */
export function CancelExchange({ action }: { action: (previous: string | null) => Promise<string | null> }) {
  const t = useT();
  const [error, run, pending] = useActionState(action, null);
  return (
    <form action={run}>
      <button className="link" disabled={pending}>{t("So'rovni bekor qilish")}</button>
      {error && <p className="notice bad" role="alert">{error}</p>}
    </form>
  );
}
