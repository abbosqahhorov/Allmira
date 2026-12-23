"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { shrink } from "@/lib/shrink";

const BIG = 1_000_000;

/** Katta suratlar yuborishdan oldin kichrayadi. Kichigiga tegilmaydi: shaffof fon saqlanib qoladi */
async function shrinkBig(form: FormData) {
  for (const name of new Set(form.keys())) {
    const values = form.getAll(name);
    if (!values.some((v) => v instanceof File && v.size > BIG && v.type.startsWith("image/"))) continue;
    form.delete(name);
    for (const v of values) form.append(name, v instanceof File && v.size > BIG ? await shrink(v, 0.84) : v);
  }
  return form;
}

/** Server amaliga ulangan forma: natija yoki xatoni o'zi ko'rsatadi */
export function ActionForm({ action, className, resetOnOk, prepare, children }: {
  action: (previous: FormResult, form: FormData) => Promise<FormResult>;
  className?: string;
  resetOnOk?: boolean;
  prepare?: (form: FormData) => Promise<FormData>;
  children: ReactNode;
}) {
  const [result, run, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (resetOnOk && result?.ok) form.current?.reset(); }, [resetOnOk, result]);
  return (
    <form
      ref={form}
      className={className}
      // onSubmit orqali: xato chiqqanda yozilganlar o'chib ketmaydi
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter;
        const data = new FormData(e.currentTarget, submitter);
        startTransition(async () => { const ready = await (prepare ?? shrinkBig)(data); startTransition(() => run(ready)); });
      }}
    >
      <fieldset disabled={pending} className="plain">{children}</fieldset>
      {result?.error && <p className="notice bad" role="alert">{result.error}</p>}
      {result?.ok && <p className="notice good" role="status">{result.ok}</p>}
    </form>
  );
}
