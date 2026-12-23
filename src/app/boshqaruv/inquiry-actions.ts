"use server";

import { revalidatePath } from "next/cache";
import { saveContacts } from "@/server/contacts";
import { markHandled } from "@/server/inquiries";
import { answerQuestion, moderateReview } from "@/server/reviews";
import { requireStaff } from "@/server/session";
import { saveStore } from "@/server/stores";
import { attempt, text, type FormResult } from "./form-tools";

/** Javob va sharh saytda ham darrov yangilanishi kerak */
const refresh = () => revalidatePath("/", "layout");

export async function replyQuestion(id: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff("owner", "operator");
  const result = await attempt(async () => {
    const isPublic = form.get("isPublic") === "on";
    await answerQuestion(actor, id, text(form, "answer"), isPublic);
    return isPublic ? "Javob saqlandi va tovar sahifasida chiqdi" : "Javob saqlandi, saytda ko'rinmaydi";
  });
  refresh();
  return result;
}

export async function decideReview(id: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff("owner", "operator");
  const result = await attempt(async () => {
    const show = text(form, "action") === "publish";
    await moderateReview(actor, id, show ? "published" : "hidden", text(form, "reply"));
    return show ? "Sharh saytda chiqdi" : "Sharh yashirildi";
  });
  refresh();
  return result;
}

export async function closeInquiry(id: number, _: FormResult, _form: FormData): Promise<FormResult> {
  const actor = await requireStaff("owner", "operator");
  const result = await attempt(async () => {
    await markHandled(actor, id);
    return "Yopildi";
  });
  refresh();
  return result;
}

export async function updateContacts(_: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff("owner");
  const result = await attempt(async () => {
    await saveContacts(actor, { telegram: text(form, "telegram"), operator: text(form, "operator"), instagram: text(form, "instagram"), phone: text(form, "phone") });
    return "Saqlandi, saytda yangilandi";
  });
  refresh();
  return result;
}

export async function updateStore(id: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff("owner");
  const result = await attempt(async () => {
    const name = await saveStore(actor, id, {
      name: text(form, "name"), address: text(form, "address"), landmark: text(form, "landmark"),
      phone: text(form, "phone"), hours: text(form, "hours"), mapUrl: text(form, "mapUrl"),
    });
    return `${name} saqlandi`;
  });
  refresh();
  return result;
}
