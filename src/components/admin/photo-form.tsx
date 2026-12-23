"use client";

import type { ReactNode } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { ActionForm } from "./form";

const MAX_SIDE = 2000;

/** Telefon surati 5–10 MB bo'ladi, server esa bir martada 4 MB gacha qabul qiladi. Shuning uchun yuborishdan oldin kichraytiriladi */
async function shrink(file: File, quality: number) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file; // surat emas: xatoni server aytadi
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
  return blob && blob.size < file.size ? new File([blob], "surat.jpg", { type: "image/jpeg" }) : file;
}

async function shrinkAll(form: FormData) {
  const photos = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  form.delete("photos");
  for (const photo of photos) form.append("photos", await shrink(photo, photos.length > 4 ? 0.72 : 0.86));
  return form;
}

export function PhotoForm({ action, children }: {
  action: (previous: FormResult, form: FormData) => Promise<FormResult>;
  children: ReactNode;
}) {
  return <ActionForm action={action} prepare={shrinkAll} resetOnOk>{children}</ActionForm>;
}
