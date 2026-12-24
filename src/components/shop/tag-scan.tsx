"use client";

import { useState } from "react";
import { ScanButton } from "../scanner";
import { useRouter, useT } from "./i18n";

export function TagScan() {
  const t = useT(), router = useRouter();
  const [typed, setTyped] = useState("");
  const go = (code: string) => { if (code.trim()) router.push(`/skaner?kod=${encodeURIComponent(code.trim())}`); };
  return (
    <div className="panel stack tag-scan">
      <p>{t("Do'kondagi kiyim yorlig'ini skanerlang: narxi, razmerlari va qaysi do'konda borligi chiqadi.")}</p>
      <ScanButton once onCode={go} />
      <form className="tag-form" onSubmit={(e) => { e.preventDefault(); go(typed); }}>
        <label className="field"><span>{t("Yoki yorliqdagi raqamni yozing")}</span><input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={64} required /></label>
        <button className="button soft">{t("Topish")}</button>
      </form>
    </div>
  );
}
