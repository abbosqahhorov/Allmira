"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Icon } from "../icon";
import { useT } from "./i18n";

/** Surat yoki video tanlash joyi. Bosiladi yoki fayl ustiga tashlanadi, tanlangani ko'rinib turadi */
export function FileInput({ onChange, ...rest }: Omit<ComponentProps<"input">, "type" | "className">) {
  const t = useT();
  const box = useRef<HTMLSpanElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const input = () => box.current!.querySelector("input")!;
  useEffect(() => {
    const urls = files.filter((f) => f.type.startsWith("image/")).slice(0, 3).map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  // Yuborilgandan keyin forma tozalanadi: ko'rinishi ham bo'shaydi
  useEffect(() => {
    const form = input().form, clear = () => setFiles([]);
    form?.addEventListener("reset", clear);
    return () => form?.removeEventListener("reset", clear);
  }, []);
  const video = rest.accept?.startsWith("video");
  const empty = video ? t("Video tanlang") : rest.multiple ? t("Suratlarni tanlang") : t("Surat tanlang");
  return (
    <span ref={box} className={`upload${files.length ? " full" : ""}${over ? " over" : ""}`} onDragOver={() => setOver(true)} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}>
      {previews.length ? previews.map((url) => <img key={url} src={url} alt="" />) : <i><Icon name={video ? "play" : "image"} /></i>}
      <span aria-live="polite">{files.length > 1 ? t("{n} ta surat tanlandi", { n: files.length }) : files[0]?.name ?? empty}{!files.length && <small>{t("yoki shu yerga tashlang")}</small>}</span>
      <input {...rest} type="file" onChange={(e) => { setFiles([...e.target.files ?? []]); onChange?.(e); }} />
      {files.length > 0 && !rest.disabled && <button type="button" aria-label={t("Tanlanganini bekor qilish")} onClick={() => { input().value = ""; setFiles([]); }}><Icon name="close" /></button>}
    </span>
  );
}
