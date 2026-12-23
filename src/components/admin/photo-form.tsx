"use client";

import type { ReactNode } from "react";
import type { FormResult } from "@/app/boshqaruv/form-tools";
import { shrink } from "@/lib/shrink";
import { ActionForm } from "./form";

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
