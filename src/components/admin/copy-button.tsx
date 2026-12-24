"use client";

import { useState } from "react";
import { useT } from "./i18n";

/** Havolani nusxalaydi. path: sayt manzilidan keyingi qismi */
export function CopyButton({ path }: { path: string }) {
  const t = useT();
  const [state, setState] = useState(t("Nusxa olish"));
  return (
    <button
      type="button" className="link" aria-live="polite"
      onClick={() => navigator.clipboard.writeText(location.origin + path).then(() => setState(t("Olindi")), () => setState(location.origin + path))}
    >{state}</button>
  );
}
