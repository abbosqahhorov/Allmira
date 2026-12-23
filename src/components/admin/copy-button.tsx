"use client";

import { useState } from "react";

/** Havolani nusxalaydi. path: sayt manzilidan keyingi qismi */
export function CopyButton({ path }: { path: string }) {
  const [state, setState] = useState("Nusxa olish");
  return (
    <button
      type="button" className="link" aria-live="polite"
      onClick={() => navigator.clipboard.writeText(location.origin + path).then(() => setState("Olindi"), () => setState(location.origin + path))}
    >{state}</button>
  );
}
