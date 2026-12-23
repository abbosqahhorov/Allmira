"use client";

import { useActionState } from "react";

/** Mijoz o'z so'rovini tovar almashtirilgunga qadar bekor qila oladi */
export function CancelExchange({ action }: { action: (previous: string | null) => Promise<string | null> }) {
  const [error, run, pending] = useActionState(action, null);
  return (
    <form action={run}>
      <button className="link" disabled={pending}>So'rovni bekor qilish</button>
      {error && <p className="notice bad" role="alert">{error}</p>}
    </form>
  );
}
