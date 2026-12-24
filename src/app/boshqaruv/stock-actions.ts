"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { UserError } from "@/lib/errors";
import type { ExchangeRequest } from "@/lib/exchange";
import { alertCount, alertMissing } from "@/server/alerts";
import { addCountItem, approveCount, cancelCount, recount, saveCount, startCount } from "@/server/counts";
import { approveExchange, completeExchange, rejectExchange, requestExchange } from "@/server/exchanges";
import { tellExchange } from "@/server/customer-news";
import { eveningLink, sendEveningNow, unlinkOwner } from "@/server/evening";
import { requireRight, requireStaff } from "@/server/session";
import { connectBot, disconnectBot, linkGroup, switchShop } from "@/server/telegram";
import { acceptTransfer, cancelTransfer, createTransfer } from "@/server/transfers";
import { attempt, text, wholeNumber, type FormResult } from "./form-tools";

const refresh = () => revalidatePath("/boshqaruv", "layout");
const lines = (form: FormData) => {
  const quantities = form.getAll("qty");
  return form.getAll("variantId").map((id, i) => ({ variantId: Number(id), qty: wholeNumber(quantities[i]) }));
};

// ---------------------------------------------------------------- Ko'chirish

export async function sendTransfer(_: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("qoldiq");
  const result = await attempt(async () => {
    const id = await createTransfer(actor, {
      fromStoreId: Number(form.get("fromStoreId")), toStoreId: Number(form.get("toStoreId")), note: text(form, "note"), lines: lines(form),
    });
    return `№ ${id} ko'chirish yo'lga chiqdi`;
  });
  refresh();
  return result;
}

export async function updateTransfer(transferId: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("qoldiq");
  const result = await attempt(async () => {
    if (text(form, "action") === "cancel") {
      await cancelTransfer(actor, transferId);
      return "Ko'chirish bekor bo'ldi, tovar jo'natgan do'konga qaytdi";
    }
    const missing = await acceptTransfer(actor, transferId, lines(form));
    if (!missing) return "Qabul qilindi";
    after(() => alertMissing(transferId, missing));
    return `Qabul qilindi. ${missing} ta kam keldi, bu egasiga ko'rinadi`;
  });
  refresh();
  return result;
}

// ---------------------------------------------------------------- Inventarizatsiya

export async function openCount(_: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("qoldiq");
  let id = 0;
  const result = await attempt(async () => {
    id = await startCount(actor, { storeId: Number(form.get("storeId")), categoryId: Number(form.get("categoryId")) || null });
    return "Sanoq boshlandi";
  });
  if (result?.ok) redirect(`/boshqaruv/sanoq/${id}`);
  return result;
}

export async function updateCount(countId: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("qoldiq");
  const result = await attempt(async () => {
    switch (text(form, "action")) {
      case "save":
      case "submit": {
        const submit = text(form, "action") === "submit";
        const counted = form.getAll("counted");
        await saveCount(
          actor, countId,
          form.getAll("variantId").map((id, i) => ({ variantId: Number(id), counted: String(counted[i] ?? "").trim() ? wholeNumber(counted[i]) : null })),
          submit,
        );
        if (submit) after(() => alertCount(countId));
        return submit ? "Egasiga yuborildi" : "Saqlandi";
      }
      case "add":
        await addCountItem(actor, countId, Number(form.get("variantId")));
        return "Ro'yxatga qo'shildi";
      case "approve": {
        const reasons = new Map([...form.entries()].flatMap(([key, value]) => (
          key.startsWith("reason-") ? [[Number(key.slice(7)), String(value)] as const] : []
        )));
        const n = await approveCount(actor, countId, reasons);
        return n ? `Tasdiqlandi, ${n} ta tovar qoldig'i to'g'rilandi` : "Tasdiqlandi, farq yo'q";
      }
      case "recount":
        await recount(actor, countId);
        return "Qayta sanashga berildi";
      case "cancel":
        await cancelCount(actor, countId);
        return "Sanoq bekor qilindi";
      default:
        throw new UserError("Noma'lum amal");
    }
  });
  refresh();
  return result;
}

// ---------------------------------------------------------------- Almashtirish

export async function openExchange(orderId: number, input: ExchangeRequest): Promise<{ error: string } | null> {
  const actor = await requireRight("almashtirish");
  let id = 0;
  const result = await attempt(async () => {
    id = await requestExchange({ actor, orderId }, input);
    return "So'rov ochildi";
  });
  if (result?.error) return { error: result.error };
  refresh();
  redirect(`/boshqaruv/almashtirish/${id}`);
}

export async function updateExchange(exchangeId: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("almashtirish");
  const result = await attempt(async () => {
    switch (text(form, "action")) {
      case "approve":
        await approveExchange(actor, exchangeId);
        return "Tasdiqlandi";
      case "reject":
        await rejectExchange(actor, exchangeId, text(form, "note"));
        return "Rad etildi";
      case "complete": {
        const condition = text(form, "condition");
        if (condition !== "good" && condition !== "bad") throw new UserError("Eski tovar holatini tanlang");
        await completeExchange(actor, exchangeId, { restock: condition === "good", paidWith: text(form, "paidWith") === "card" ? "card" : "cash" });
        return "Yopildi, qoldiq o'zgardi";
      }
      default:
        throw new UserError("Noma'lum amal");
    }
  });
  if (result?.ok) after(() => tellExchange(exchangeId));
  refresh();
  return result;
}

// ---------------------------------------------------------------- Telegram

/** Bot suhbatini ochadi: egasi "Start" bosganda hisobot shu suhbatga ulanadi */
export async function connectReport(_: FormResult): Promise<FormResult> {
  const actor = await requireStaff("owner");
  let link = "";
  const result = await attempt(async () => { link = await eveningLink(actor); return "Ulanmoqda"; });
  if (result?.ok) redirect(link);
  return result;
}

export async function updateTelegram(_: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff("owner");
  const result = await attempt(async () => {
    switch (text(form, "action")) {
      case "connect":
        return `@${await connectBot(actor, text(form, "token"))} ulandi`;
      case "group":
        return `“${await linkGroup(actor, text(form, "chatId"))}” guruhi ulandi, sinov xabari yuborildi`;
      case "shop-on":
        await switchShop(actor, true);
        return "Do'kon Telegram ichida ochiladi";
      case "shop-off":
        await switchShop(actor, false);
        return "Do'kon tugmasi botdan olindi";
      case "report":
        await sendEveningNow(actor);
        return "Hisobot Telegram'ingizga yuborildi";
      case "report-off":
        await unlinkOwner(actor);
        return "Kechki hisobot to'xtatildi";
      case "disconnect":
        await disconnectBot(actor);
        return "Telegram uzildi";
      default:
        throw new UserError("Noma'lum amal");
    }
  });
  refresh();
  return result;
}
