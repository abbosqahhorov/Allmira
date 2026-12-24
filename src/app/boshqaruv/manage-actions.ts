"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { UserError } from "@/lib/errors";
import { formatSom, type StaffRole } from "@/lib/format";
import type { Repricing } from "@/lib/repricing";
import type { Actor } from "@/server/actor";
import { alertLowStock, alertNewOrder } from "@/server/alerts";
import { acceptCash } from "@/server/cash";
import {
  changeCollectionProduct, createAd, createCategory, removeDiscount, reprice, saveBanner, saveCategory, saveCollection, saveZone, toggleBanner, updateAd,
} from "@/server/marketing";
import { tellOrder } from "@/server/customer-news";
import { placeOrder, type checkoutSchema } from "@/server/orders";
import { createStaff, dropSecond, resetPassword, saveCustomerNote, setStaffActive, updateStaff } from "@/server/people";
import { requireStaff } from "@/server/session";
import { endSession } from "@/server/staff-auth";
import { saveImage } from "@/server/storage";
import type { z } from "zod";
import { amount, attempt, text, type FormResult } from "./form-tools";

const MANAGERS: StaffRole[] = ["owner", "operator"];

/** Ruxsatni tekshiradi, bajaradi va boshqaruv bilan saytni yangilaydi */
async function run(roles: StaffRole[], work: (actor: Actor) => Promise<string>): Promise<FormResult> {
  const actor = await requireStaff(...roles);
  const result = await attempt(() => work(actor));
  revalidatePath("/", "layout");
  return result;
}
const files = (form: FormData, name: string) => form.getAll(name).filter((f): f is File => f instanceof File && f.size > 0);
const optional = (form: FormData, name: string) => (text(form, name) ? amount(form, name) : null);

// ---------------------------------------------------------------- Pul va buyurtma

export async function takeCash(courierId: number, _: FormResult, form: FormData) {
  return run(["owner", "operator", "seller"], async (actor) => {
    const left = await acceptCash(actor, { courierId, storeId: Number(form.get("storeId")), amount: amount(form, "amount"), note: text(form, "note") });
    return left ? `Qabul qilindi. Kuryerda yana ${formatSom(left)} qoldi` : "Hammasi qabul qilindi";
  });
}

export async function phoneOrder(input: Omit<z.input<typeof checkoutSchema>, "giftWrap">): Promise<{ error: string }> {
  const actor = await requireStaff(...MANAGERS);
  let id = 0;
  const result = await attempt(async () => {
    const order = await placeOrder({ ...input, giftWrap: false }, { ip: "", source: "phone", staffId: actor.id });
    id = order.id;
    if (order.isNew) after(() => Promise.all([alertNewOrder(order.token), alertLowStock(order.token), tellOrder(order)]));
    return "Buyurtma ochildi";
  });
  if (result?.error) return { error: result.error };
  revalidatePath("/boshqaruv", "layout");
  redirect(`/boshqaruv/buyurtmalar/${id}`);
}

export async function noteCustomer(id: number, _: FormResult, form: FormData) {
  return run(MANAGERS, async (actor) => { await saveCustomerNote(actor, id, text(form, "note")); return "Izoh saqlandi"; });
}

// ---------------------------------------------------------------- Xodimlar

const personFields = (form: FormData) => ({
  fullName: text(form, "fullName"), phone: text(form, "phone"), role: text(form, "role") as StaffRole, storeId: Number(form.get("storeId")) || null,
});

export async function addStaff(_: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    const { login, password } = await createStaff(actor, { ...personFields(form), login: text(form, "login") });
    return `Xodim qo'shildi. Login: ${login}, parol: ${password}. Hozir yozib oling, parol boshqa ko'rsatilmaydi`;
  });
}

export async function changeStaff(id: number, _: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    switch (text(form, "action")) {
      case "save": await updateStaff(actor, id, personFields(form)); return "Saqlandi";
      case "close": await setStaffActive(actor, id, false); return "Kirish yopildi, hamma qurilmasidan chiqarildi";
      case "open": await setStaffActive(actor, id, true); return "Kirish ochildi";
      case "password": return `Yangi parol: ${await resetPassword(actor, id)}. Hozir yozib oling, boshqa ko'rsatilmaydi`;
      case "second": await dropSecond(actor, id); return "Ikkinchi kod o'chirildi. Xodim endi faqat parol bilan kiradi";
      default: throw new UserError("Noma'lum amal");
    }
  });
}

/** Egasi hamma qurilmani, xodim o'zinikini. Tekshiruv endSession ichida */
export async function closeSession(id: string, _: FormResult) {
  return run([], async (actor) => {
    await endSession(actor, id);
    return "Qurilma chiqarildi";
  });
}

// ---------------------------------------------------------------- Savdo

export async function changePrices(_: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    const kind = text(form, "kind") as Repricing["kind"];
    const n = await reprice(actor, {
      productIds: form.getAll("productId").map(Number), kind, unit: text(form, "unit") as Repricing["unit"], value: amount(form, "value"),
      from: kind === "sale" ? text(form, "from") : "", until: kind === "sale" ? text(form, "until") : "",
    });
    return kind === "sale" ? `${n} ta tovarga chegirma qo'yildi` : `${n} ta tovar narxi o'zgardi`;
  });
}

export async function endDiscount(productId: number, _: FormResult) {
  return run(["owner"], async (actor) => { await removeDiscount(actor, productId); return "Chegirma olib tashlandi"; });
}

export async function editBanner(id: number | null, _: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    const action = text(form, "action");
    if (id && (action === "show" || action === "hide")) {
      await toggleBanner(actor, id, action === "show");
      return action === "show" ? "Saytda ko'rinadi" : "Yashirildi";
    }
    const photos = files(form, "images");
    if (photos.length > 3) throw new UserError("Bannerga 3 tagacha surat qo'yiladi");
    const images: string[] = [];
    for (const photo of photos) images.push(await saveImage(photo));
    await saveBanner(actor, id, {
      title: text(form, "title"), subtitle: text(form, "subtitle"), buttonText: text(form, "buttonText"), href: text(form, "href"),
      theme: text(form, "theme") as "violet", sort: amount(form, "sort"), until: text(form, "until"),
    }, images);
    return "Saqlandi, saytda yangilandi";
  });
}

export async function editCollection(id: number | null, _: FormResult, form: FormData) {
  let saved = 0;
  const result = await run(["owner"], async (actor) => {
    const [photo] = files(form, "image");
    saved = await saveCollection(actor, id, {
      name: text(form, "name"), subtitle: text(form, "subtitle"), isActive: !id || form.get("isActive") === "on",
    }, photo ? await saveImage(photo) : null);
    return "Saqlandi";
  });
  if (!id && result?.ok) redirect(`/boshqaruv/toplamlar/${saved}`);
  return result;
}

export async function collectionProduct(id: number, _: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    const add = text(form, "action") === "add";
    await changeCollectionProduct(actor, id, Number(form.get("productId")), add);
    return add ? "Qo'shildi" : "Olib tashlandi";
  });
}

export async function addAd(_: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    await createAd(actor, { name: text(form, "name"), channel: text(form, "channel"), spend: optional(form, "spend") ?? 0 });
    return "Havola tayyor, ro'yxatdan nusxasini oling";
  });
}

export async function editAd(id: number, _: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    await updateAd(actor, id, { spend: optional(form, "spend") ?? 0, isActive: form.get("isActive") === "on" });
    return "Saqlandi";
  });
}

// ---------------------------------------------------------------- Sozlamalar

export async function editZone(id: number | null, _: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    await saveZone(actor, id, {
      name: text(form, "name"), price: amount(form, "price"), freeFrom: optional(form, "freeFrom"),
      daysMin: amount(form, "daysMin"), daysMax: amount(form, "daysMax"), isActive: !id || form.get("isActive") === "on",
    });
    return "Saqlandi, saytda yangilandi";
  });
}

export async function editCategory(id: number, _: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    await saveCategory(actor, id, {
      name: text(form, "name"), returnPolicy: text(form, "returnPolicy") as "defect_only", returnDays: amount(form, "returnDays"), description: text(form, "description"), isActive: form.get("isActive") === "on",
    });
    return "Saqlandi";
  });
}

export async function addCategory(_: FormResult, form: FormData) {
  return run(["owner"], async (actor) => {
    await createCategory(actor, { name: text(form, "name"), parentId: Number(form.get("parentId")) || null, likeId: Number(form.get("likeId")) || null });
    return "Qo'shildi";
  });
}
