"use client";

import { PREVIEW_COOKIE } from "@/lib/theme";

/** Egasi yangi ko'rinishni saqlamasdan sinab ko'rayotganda chiqadi */
export function PreviewBar() {
  return (
    <div className="preview-bar" role="status">
      <span><b>Sinov ko'rinishi.</b> Buni faqat siz ko'ryapsiz, xaridorlarga hali chiqmagan.</span>
      <button type="button" onClick={() => { document.cookie = `${PREVIEW_COOKIE}=; path=/; max-age=0`; location.assign("/boshqaruv/korinish"); }}>Sinovni tugatish</button>
    </div>
  );
}
