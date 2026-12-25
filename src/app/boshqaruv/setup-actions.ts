"use server";

import { removeSearchWords, saveSearchWords } from "@/server/search";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { UserError } from "@/lib/errors";
import { OTHER_LANGS } from "@/lib/i18n/core";
import type { Actor } from "@/server/actor";
import { createAttribute, deleteBrand, deleteValue, moveValue, saveBrand, saveValue, setCategoryAttributes, setCategoryMeasures, type AttributeRole } from "@/server/attributes";
import { backupNow } from "@/server/backup";
import { closeSite, openSite, PASS_COOKIE } from "@/server/closed";
import { saveLateMinutes } from "@/server/lateness";
import { addVariants, changeCompanion, saveDetails, setVariantActive } from "@/server/product-setup";
import { copyInfo, saveMeasures, saveModels, setPhotoView } from "@/server/product-info";
import { saveSearchCodes } from "@/server/seo";
import { requireStaff } from "@/server/session";
import { saveTranslations } from "@/server/translations";
import { saveSupplier } from "@/server/suppliers";
import { FITS, type Fit } from "@/lib/product-details";
import { amount, attempt, text, type FormResult } from "./form-tools";

async function run(work: (actor: Actor) => Promise<string>): Promise<FormResult> {
  const actor = await requireStaff();
  const result = await attempt(() => work(actor));
  revalidatePath("/", "layout");
  return result;
}

// ---------------------------------------------------------------- Xususiyatlar va brendlar

export async function addAttribute(_: FormResult, form: FormData) {
  return run(async (actor) => {
    await createAttribute(actor, { name: text(form, "name"), type: text(form, "type") as "choice", unit: text(form, "unit") });
    return "Qo'shildi. Endi uni kategoriya sozlamasida yoqing";
  });
}

export async function editValue(attributeId: number, id: number | null, _: FormResult, form: FormData) {
  return run(async (actor) => {
    const action = text(form, "action");
    if (id && action === "delete") { await deleteValue(actor, id); return "O'chirildi"; }
    if (id && (action === "up" || action === "down")) { await moveValue(actor, id, action === "up" ? -1 : 1); return "Tartibi o'zgardi"; }
    await saveValue(actor, attributeId, id, { value: text(form, "value"), swatch: text(form, "swatch") || null });
    return id ? "Saqlandi" : "Qo'shildi";
  });
}

export async function editCategoryAttributes(categoryId: number, _: FormResult, form: FormData) {
  return run(async (actor) => {
    await setCategoryAttributes(actor, categoryId, form.getAll("attributeId").map((id) => ({
      attributeId: Number(id), role: text(form, `role-${id}`) as AttributeRole,
      isFilter: form.get(`filter-${id}`) === "on", isRequired: form.get(`required-${id}`) === "on",
    })));
    return "Saqlandi";
  });
}

export async function editCategoryMeasures(categoryId: number, _: FormResult, form: FormData) {
  return run(async (actor) => { await setCategoryMeasures(actor, categoryId, form.getAll("measure").map(String)); return "Saqlandi"; });
}

export async function editBrand(id: number | null, _: FormResult, form: FormData) {
  return run(async (actor) => {
    if (id && text(form, "action") === "delete") { await deleteBrand(actor, id); return "O'chirildi"; }
    await saveBrand(actor, id, text(form, "name"));
    return id ? "Saqlandi" : "Qo'shildi";
  });
}

// ---------------------------------------------------------------- Tovar tuzilishi

export async function addProductVariants(productId: number, _: FormResult, form: FormData) {
  return run(async (actor) => {
    const n = await addVariants(actor, productId, { valueIds: form.getAll("valueId").map(Number), price: amount(form, "price") });
    return `${n} ta variant qo'shildi. Sotuvga chiqishi uchun kirim qiling`;
  });
}

export async function showVariant(productId: number, variantId: number, show: boolean, _: FormResult) {
  return run(async (actor) => {
    await setVariantActive(actor, productId, variantId, show);
    return show ? "Saytda ko'rinadi" : "Yashirildi";
  });
}

export async function editDetails(productId: number, _: FormResult, form: FormData) {
  return run(async (actor) => {
    await saveDetails(actor, productId, {
      categoryId: Number(form.get("categoryId")), brandId: Number(form.get("brandId")) || null,
      facts: form.getAll("factId").map((id) => ({ attributeId: Number(id), valueIds: form.getAll(`fact-${id}`).map(Number).filter(Boolean), text: text(form, `text-${id}`) })),
    });
    return "Saqlandi";
  });
}

/** Maydon nomi "olcham-<razmer>:<qayeri>" */
export async function editMeasures(productId: number, _: FormResult, form: FormData) {
  return run(async (actor) => {
    await saveMeasures(actor, productId, [...form.keys()].filter((name) => name.startsWith("olcham-")).map((name) => {
      const [key = "", measure = ""] = name.slice("olcham-".length).split(":");
      return { key, measure, text: text(form, name) };
    }));
    return "Saqlandi";
  });
}

export async function editModels(productId: number, _: FormResult, form: FormData) {
  return run(async (actor) => {
    const fit = text(form, "fit");
    await saveModels(actor, productId, form.getAll("color").map(String).map((key) => ({ key, size: text(form, `size-${key}`), height: text(form, `height-${key}`) ? amount(form, `height-${key}`) : null })), FITS.includes(fit as Fit) ? fit as Fit : null);
    return "Saqlandi";
  });
}

export async function copyFrom(productId: number, _: FormResult, form: FormData) {
  return run(async (actor) => { await copyInfo(actor, productId, Number(form.get("fromId"))); return "Ko'chirildi. Yorliq bilan solishtirib ko'ring"; });
}

export async function editPhotoView(productId: number, mediaId: number, _: FormResult, form: FormData) {
  return run(async (actor) => { await setPhotoView(actor, productId, mediaId, text(form, "view")); return "Saqlandi"; });
}

export async function editCompanion(productId: number, _: FormResult, form: FormData) {
  return run(async (actor) => {
    const add = text(form, "action") === "add", id = Number(form.get("companionId"));
    if (!id) throw new UserError("Tovarni tanlang");
    await changeCompanion(actor, productId, id, add);
    return add ? "Qo'shildi" : "Olib tashlandi";
  });
}

// ---------------------------------------------------------------- Yetkazib beruvchi va sozlama

export async function editSupplier(id: number | null, _: FormResult, form: FormData) {
  return run(async (actor) => {
    await saveSupplier(actor, id, { name: text(form, "name"), phone: text(form, "phone"), note: text(form, "note") });
    return id ? "Saqlandi" : "Qo'shildi";
  });
}

export async function changeSearchCodes(_: FormResult, form: FormData) {
  return run(async (actor) => {
    await saveSearchCodes(actor, { google: text(form, "google"), yandex: text(form, "yandex"), bing: text(form, "bing") });
    return "Saqlandi";
  });
}

export async function changeTranslations(_: FormResult, form: FormData) {
  return run(async (actor) => {
    const rows = [...form.keys()].filter((name) => name.startsWith("source-")).flatMap((name) => {
      // Brauzer qator oxirini \r\n qilib yuboradi, bazada \n turadi
      const read = (field: string) => String(form.get(field) ?? "").replace(/\r\n/g, "\n");
      return OTHER_LANGS.map((lang) => ({ lang, source: read(name), text: read(name.replace("source", lang)) }));
    });
    await saveTranslations(actor, rows);
    return "Saqlandi";
  });
}

export async function takeBackup(): Promise<FormResult> {
  return run(async (actor) => {
    const state = await backupNow(actor);
    if (!state.ok) throw new UserError("Nusxa olinmadi. Birozdan keyin qayta urining");
    return "Nusxa olindi va tekshirildi";
  });
}

/** Saytni texnik ishlar uchun yopish va ochish. Yopgan brauzer saytni ko'raveradi */
export async function changeClosing(_: FormResult, form: FormData) {
  return run(async (actor) => {
    const jar = await cookies();
    if (text(form, "action") === "open") { await openSite(actor); jar.delete(PASS_COOKIE); return "Sayt ochildi"; }
    const pass = await closeSite(actor, text(form, "until"));
    jar.set(PASS_COOKIE, pass, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.SITE_URL?.startsWith("https:"), path: "/", maxAge: 30 * 86_400 });
    return "Sayt yopildi";
  });
}

export async function changeLateMinutes(_: FormResult, form: FormData) {
  return run(async (actor) => { await saveLateMinutes(actor, amount(form, "minutes")); return "Saqlandi"; });
}

// ---------------------------------------------------------------- Qidiruv lug'ati

export async function editSearchWords(id: number | null, _: FormResult, form: FormData) {
  return run(async (actor) => { await saveSearchWords(actor, id, text(form, "words")); return "Saqlandi, saytda yangilandi"; });
}
export async function dropSearchWords(id: number, _: FormResult, _form: FormData) {
  return run(async (actor) => { await removeSearchWords(actor, id); return "O'chirildi"; });
}
