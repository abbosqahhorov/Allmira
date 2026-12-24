"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createReader, onceUntilGone } from "@/lib/scan";
import { Icon } from "./icon";
import { useT } from "./shop/i18n";

const READ_EVERY = 120;
type Torch = MediaTrackConstraintSet & { torch?: boolean };

/** Kamera oynasi. Surat hech qayerga yuborilmaydi: kod telefonning o'zida o'qiladi */
export function Scanner({ onCode, onClose, children }: { onCode: (code: string) => void; onClose: () => void; children?: React.ReactNode }) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<"denied" | "none" | null>(null);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [light, setLight] = useState(false);
  const found = useEffectEvent((code: string) => { navigator.vibrate?.(60); onCode(code); });

  useEffect(() => {
    let open = true, stream: MediaStream | null = null, timer: ReturnType<typeof setTimeout> | undefined;
    const isNew = onceUntilGone();
    (async () => {
      if (!navigator.mediaDevices) return setProblem("none");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } });
      } catch (error) {
        return void (open && setProblem(error instanceof DOMException && error.name === "NotAllowedError" ? "denied" : "none"));
      }
      const stop = () => stream?.getTracks().forEach((x) => x.stop());
      if (!open) return stop();
      const screen = video.current!;
      screen.srcObject = stream;
      setTrack(stream.getVideoTracks()[0] ?? null);
      try {
        const [read] = await Promise.all([createReader(), screen.play()]);
        const look = async () => {
          if (!open) return;
          const code = screen.videoWidth ? await read(screen).catch(() => null) : null;
          if (open && code && isNew(code, performance.now())) found(code);
          if (open) timer = setTimeout(look, READ_EVERY);
        };
        void look();
      } catch {
        if (open) setProblem("none");
      }
    })();
    return () => { open = false; clearTimeout(timer); stream?.getTracks().forEach((x) => x.stop()); };
  }, []);

  const hasTorch = track && "torch" in (track.getCapabilities?.() ?? {});
  return (
    <div className="scanner">
      {problem ? (
        <p role="alert">{problem === "denied" ? t("Kameraga ruxsat berilmagan. Brauzer sozlamasidan ruxsat bering yoki kodni qo'lda yozing.") : t("Kamera ochilmadi. Kodni qo'lda yozing.")}</p>
      ) : (
        <div className="scanner-view"><video ref={video} muted playsInline /><i /></div>
      )}
      <div className="scanner-foot">
        <span>{!problem && t("Yorliqdagi shtrix-kodni ramkaga to'g'rilang")}</span>
        {hasTorch && <button type="button" className="button soft small" aria-pressed={light} onClick={() => { track.applyConstraints({ advanced: [{ torch: !light } as Torch] }).then(() => setLight(!light), () => {}); }}>{t("Chiroq")}</button>}
        <button type="button" className="button soft small" onClick={onClose}><Icon name="close" />{t("Yopish")}</button>
      </div>
      {children}
    </div>
  );
}

/** Yopiq turadigan tugma: bosilganda kamera ochiladi */
export function ScanButton({ onCode, once }: { onCode: (code: string) => void; once?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" className="button soft scan-button" onClick={() => setOpen(true)}><Icon name="scan" />{t("Kamera bilan o'qish")}</button>;
  return <Scanner onClose={() => setOpen(false)} onCode={(code) => { if (once) setOpen(false); onCode(code); }} />;
}
