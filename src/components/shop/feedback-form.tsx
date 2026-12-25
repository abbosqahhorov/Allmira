"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import type { FormState } from "@/app/(shop)/actions";
import { shrink } from "@/lib/shrink";
import { formatPhone, normalizePhone } from "@/lib/format";
import { useProfile } from "./store";
import { useT } from "./i18n";

/** Besh surat ham bitta so'rovga sig'adi */
async function shrinkPhotos(form: FormData) {
  const photos = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  form.delete("photos");
  for (const photo of photos) form.append("photos", await shrink(photo, 0.8, 1400));
  return form;
}

/** Xaridor yuboradigan qisqa forma. Yuborilgach o'rnida javob chiqadi */
export function FeedbackForm({ action, button, children }: {
  action: (previous: FormState, form: FormData) => Promise<FormState>; button: string; children: ReactNode;
}) {
  const t = useT();
  const [state, run, pending] = useActionState(action, null);
  if (state?.ok) return <p className="notice good" role="status">{state.ok}</p>;
  return (
    <form
      className="feedback"
      onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(async () => { const ready = await shrinkPhotos(data); startTransition(() => run(ready)); }); }}
    >
      {children}
      {state?.error && <p className="error" role="alert">{state.error}</p>}
      <button className="button" disabled={pending}>{pending ? t("Yuborilmoqda") : button}</button>
    </form>
  );
}

export function NameField() {
  const t = useT();
  const profile = useProfile();
  return <label className="field"><span>{t("Ismingiz")}</span><input key={profile?.name} name="name" autoComplete="given-name" required maxLength={80} defaultValue={profile?.name} /></label>;
}

export function PhoneField() {
  const t = useT();
  const profile = useProfile();
  return (
    <label className="field">
      <span>{t("Telefon raqamingiz")}</span>
      <input
        key={profile?.phone} name="phone" type="tel" autoComplete="tel" required placeholder="+998 90 123 45 67" defaultValue={profile?.phone}
        onBlur={(e) => { const phone = normalizePhone(e.target.value); if (phone) e.target.value = formatPhone(phone); }}
      />
    </label>
  );
}
