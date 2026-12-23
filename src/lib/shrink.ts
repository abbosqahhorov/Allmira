/** Telefon surati 5–10 MB bo'ladi, server esa bir martada 4 MB gacha qabul qiladi. Shuning uchun yuborishdan oldin kichraytiriladi */
export async function shrink(file: File, quality: number, maxSide = 2000) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file; // surat emas: xatoni server aytadi
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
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
