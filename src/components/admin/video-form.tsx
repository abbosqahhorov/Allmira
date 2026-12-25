"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { attachVideo } from "@/app/boshqaruv/actions";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { cleanVideo, MAX_SECONDS, MAX_VIDEO, PART, videoName } from "@/lib/video";
import { FileInput } from "./file-input";
import { useT } from "./i18n";

/** Video uzunligi. Brauzer ocholmagan fayl uchun null */
const secondsOf = (file: File) => new Promise<number | null>((done) => {
  const video = document.createElement("video"), url = URL.createObjectURL(file);
  const end = (value: number | null) => { URL.revokeObjectURL(url); done(value); };
  video.preload = "metadata";
  video.onloadedmetadata = () => end(video.videoWidth ? video.duration : null);
  video.onerror = () => end(null);
  video.src = url;
});

export function VideoForm({ productId, colors }: { productId: number; colors: { id: number; name: string }[] }) {
  const t = useT();
  const router = useRouter();
  // Yuklangach tanlash joyi yangidan ochiladi
  const [round, setRound] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const [colorId, setColorId] = useState(colors[0]?.id ?? null);
  const [percent, setPercent] = useState<number | null>(null);
  const [result, setResult] = useState<FormResult>(null);

  const upload = async (file: File): Promise<FormResult> => {
    if (file.size > MAX_VIDEO) return { error: t("Video {n} MB dan oshmasin. Qisqaroq qilib oling", { n: MAX_VIDEO / 1024 / 1024 }) };
    const seconds = await secondsOf(file);
    if (seconds === null) return { error: t("Bu video ochilmadi. MP4 yuklang") };
    if (seconds > MAX_SECONDS + 1) return { error: t("Video {n} soniyadan oshmasin", { n: MAX_SECONDS }) };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const kind = cleanVideo(bytes);
    if (kind === "boshqa") return { error: t("Bu video ochilmadi. MP4 yuklang") };
    if (kind === "tur") return { error: t("Bu turdagi video ba'zi telefonlarda ochilmaydi. iPhone'da: Sozlamalar, Kamera, Formatlar, Eng mos (Most Compatible) ni tanlab, qayta oling") };
    const name = videoName(crypto.randomUUID(), bytes.length);
    for (let part = 0; part * PART < bytes.length; part++) {
      setPercent(Math.round((part * PART / bytes.length) * 100));
      const response = await fetch(`/boshqaruv/video?nom=${name}&bolak=${part}`, { method: "PUT", body: bytes.subarray(part * PART, (part + 1) * PART) });
      if (!response.ok) return { error: ((await response.json().catch(() => ({}))) as { error?: string }).error ?? t("Video yuklanmadi. Qayta urining") };
    }
    return attachVideo(productId, colorId, name);
  };
  const start = async () => {
    const file = input.current?.files?.[0];
    if (!file) return setResult({ error: t("Videoni tanlang") });
    setResult(null);
    setPercent(0);
    const done = await upload(file).catch((): FormResult => ({ error: t("Internet uzildi. Qayta urining") }));
    setPercent(null);
    setResult(done);
    if (done?.ok) { setRound(round + 1); router.refresh(); }
  };
  return (
    <div className="stack">
      <div className="inline">
        {colors.length > 0 && <label className="field"><span>{t("Rangi")}</span><select value={colorId ?? ""} onChange={(e) => setColorId(Number(e.target.value))}>{colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
        <label className="field"><span>{t("Qisqa video, 10–15 soniya (MP4)")}</span><FileInput key={round} ref={input} accept="video/mp4,video/quicktime" disabled={percent !== null} /></label>
        <button type="button" className="button soft" disabled={percent !== null} onClick={start}>{percent === null ? t("Video yuklash") : t("Yuklanmoqda: {n}%", { n: percent })}</button>
      </div>
      {result?.error && <p className="notice bad" role="alert">{result.error}</p>}
      {result?.ok && <p className="notice good" role="status">{result.ok}</p>}
    </div>
  );
}
