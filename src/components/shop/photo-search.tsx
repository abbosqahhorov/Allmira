"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { searchByPhoto } from "@/app/(shop)/actions";
import { shrink } from "@/lib/shrink";
import { Icon } from "../icon";

/** Surat tanlanadi, kichraytirilib yuboriladi. Natija manzilda turadi: orqaga qaytilganda ham saqlanadi */
export function PhotoSearch({ categories, children }: { categories: { id: number; name: string }[]; children: ReactNode }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const find = (file: File, category: string) => start(async () => {
    setError("");
    const form = new FormData();
    form.set("photo", await shrink(file, 0.85, 800));
    form.set("categoryId", category);
    const result = await searchByPhoto(form).catch(() => ({ error: "Internet uzildi. Qayta urining", keys: undefined }));
    if (result.keys) router.replace(`/surat?n=${result.keys.join(",")}`, { scroll: false });
    else setError(result.error ?? "Qidirib bo'lmadi. Qayta urining");
  });
  const choose = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Bu fayl surat emas. JPG, PNG yoki WebP tanlang");
    setPhoto({ file, url: URL.createObjectURL(file) });
    find(file, categoryId);
  };
  const picker = <input ref={input} type="file" accept="image/*" aria-label="Surat tanlash" disabled={pending} onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />;

  if (!photo && !children) {
    return (
      <div className="photo-start">
        <label className="photo-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files[0]); }}>
          <Icon name="image" /><b>Surat tanlang yoki rasmga oling</b><span>Instagram'dan olingan skrinshot ham bo'ladi</span>{picker}
        </label>
        {error && <p className="notice bad" role="alert">{error}</p>}
        <p className="muted">Kiyim to'liq ko'ringan, yorug' surat yaxshi topiladi. Suratingiz faqat qidirish uchun ishlatiladi va saqlanmaydi.</p>
      </div>
    );
  }
  return (
    <div className="photo-found">
      <div className="photo-own">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img src={photo.url} alt="Siz tanlagan surat" />}
        <div>
          <label className="button soft photo-again">Boshqa surat{picker}</label>
          {photo && (
            <label className="field"><span>Qaysi bo'limdan</span>
              <select value={categoryId} disabled={pending} onChange={(e) => { setCategoryId(e.target.value); find(photo.file, e.target.value); }}>
                <option value="">Hammasidan</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
        </div>
      </div>
      <div aria-busy={pending} className={pending ? "waiting" : undefined}>
        {error && <p className="notice bad" role="alert">{error}</p>}
        <p role="status" className="muted">{pending && "Qidirilmoqda…"}</p>
        {children}
      </div>
    </div>
  );
}
