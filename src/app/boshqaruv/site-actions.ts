"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { UserError } from "@/lib/errors";
import type { HomeSection, TextPart } from "@/lib/page-texts";
import type { Theme } from "@/lib/theme";
import { deleteFamilySet, saveFamilySet } from "@/server/family";
import { deleteLook, saveLook, showLook } from "@/server/looks";
import { requireRight } from "@/server/session";
import { resetPageText, saveHomeSections, saveLogo, savePageText, savePicture, saveTheme } from "@/server/site";
import { saveImage } from "@/server/storage";
import type { Actor } from "@/server/actor";
import { attempt, text, type FormResult } from "./form-tools";

async function run(work: (actor: Actor) => Promise<string>): Promise<FormResult> {
  const actor = await requireRight("sayt");
  const result = await attempt(() => work(actor));
  revalidatePath("/", "layout");
  return result;
}
const photo = (form: FormData) => { const f = form.get("image"); return f instanceof File && f.size > 0 ? f : null; };

export const changeTheme = async (theme: Theme | null) => run(async (actor) => {
  await saveTheme(actor, theme);
  return theme ? "Saqlandi, sayt yangilandi" : "Asl ko'rinish qaytdi";
});

export const changeLogo = async (_: FormResult, form: FormData) => run(async (actor) => {
  const file = photo(form);
  await saveLogo(actor, text(form, "logoText"), form.get("removeImage") === "on" ? null : file ? await saveImage(file) : undefined);
  return "Saqlandi, sayt yangilandi";
});

export const changePicture = async (slot: string, id: number, _: FormResult, form: FormData) => run(async (actor) => {
  const file = photo(form);
  if (!file) throw new UserError("Surat tanlang");
  await savePicture(actor, slot, id, await saveImage(file));
  return "Surat almashdi";
});

export const changeHome = async (sections: HomeSection[]) => run(async (actor) => {
  await saveHomeSections(actor, sections);
  return "Saqlandi, bosh sahifa yangilandi";
});

export const changeText = async (id: string, parts: TextPart[], approved: boolean) => run(async (actor) => {
  await savePageText(actor, id, { parts, approved });
  return "Saqlandi, saytda yangilandi";
});

export const resetText = async (id: string) => run(async (actor) => {
  await resetPageText(actor, id);
  return "Asl matn qaytdi";
});

// ---------------------------------------------------------------- Ona-bola to'plamlari

export const editFamily = async (id: number | null, _: FormResult, form: FormData) => run(async (actor) => {
  const file = photo(form);
  await saveFamilySet(actor, id, { title: text(form, "title"), subtitle: text(form, "subtitle"), isActive: form.get("isActive") === "on", productIds: form.getAll("productId").map(Number) }, file ? await saveImage(file) : null);
  return "Saqlandi";
});

export const dropFamily = async (id: number, _: FormResult, __: FormData) => run(async (actor) => {
  await deleteFamilySet(actor, id);
  return "O'chirildi";
});

// ---------------------------------------------------------------- Obrazlar

export async function editLook(id: number | null, _: FormResult, form: FormData) {
  let saved = 0;
  const result = await run(async (actor) => {
    const file = photo(form);
    // Nuqtalar oynada yig'iladi, saveLook har birini tekshiradi
    const points = JSON.parse(text(form, "points") || "[]");
    saved = await saveLook(actor, id, { title: text(form, "title"), subtitle: text(form, "subtitle"), points }, file ? await saveImage(file) : null);
    return "Saqlandi";
  });
  if (!id && result?.ok) redirect(`/boshqaruv/obrazlar/${saved}`);
  return result;
}

export async function switchLook(id: number, _: FormResult, form: FormData) {
  const action = text(form, "action");
  const result = await run(async (actor) => {
    if (action === "delete") { await deleteLook(actor, id); return "O'chirildi"; }
    await showLook(actor, id, action === "show");
    return action === "show" ? "Bosh sahifaga chiqdi" : "Bosh sahifadan olindi";
  });
  if (action === "delete" && result?.ok) redirect("/boshqaruv/obrazlar");
  return result;
}
