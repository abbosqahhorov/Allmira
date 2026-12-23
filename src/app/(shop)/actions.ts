"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { ZodError, type z } from "zod";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { AD_COOKIE } from "@/lib/ads";
import { UserError } from "@/lib/errors";
import type { ExchangeRequest } from "@/lib/exchange";
import { normalizePhone } from "@/lib/format";
import { alertExchange, alertNewOrder } from "@/server/alerts";
import { getAllCards } from "@/server/catalog";
import { cancelOwnExchange, requestExchange } from "@/server/exchanges";
import { recordEvent, withinLimit } from "@/server/limits";
import { checkoutSchema, placeOrder, quoteCart, type CartLine } from "@/server/orders";
import { clientIp } from "@/server/request";

export async function getCart(items: { variantId: number; qty: number }[]): Promise<CartLine[]> {
  return quoteCart(items.slice(0, 50));
}

export async function getFavorites(keys: string[]) {
  const wanted = new Set(keys.slice(0, 200).map(String));
  return (await getAllCards()).filter((c) => wanted.has(c.key));
}

export type CheckoutResult = { token: string } | { error: string; fields?: Record<string, string> };

export async function submitOrder(input: z.input<typeof checkoutSchema>): Promise<CheckoutResult> {
  try {
    const { token, isNew } = await placeOrder(input, { ip: await clientIp(), adCode: (await cookies()).get(AD_COOKIE)?.value });
    // Mijoz Telegram javobini kutib qolmaydi
    if (isNew) after(() => alertNewOrder(token));
    return { token };
  } catch (error) {
    if (error instanceof ZodError) {
      const fields = Object.fromEntries(error.issues.map((i) => [String(i.path[0]), i.message]));
      return { error: "Belgilangan joylarni to'g'rilang", fields };
    }
    if (error instanceof UserError) return { error: error.message };
    console.error("Buyurtma ochilmadi", error);
    return { error: "Buyurtma ochilmadi. Birozdan keyin qayta urining" };
  }
}

export async function trackOrder(_: string | null, form: FormData): Promise<string | null> {
  const id = Number(String(form.get("number")).replace(/\D/g, ""));
  const phone = normalizePhone(String(form.get("phone")));
  if (!id || id > 2_147_483_647 || !phone) return "Raqam va telefonni to'liq yozing";
  const key = `track:${await clientIp()}`;
  if (!(await withinLimit({ key, max: 20, minutes: 15 }))) return "Juda ko'p urinish. 15 daqiqadan keyin qayta urining";
  const [order] = await db
    .select({ token: orders.token })
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.customerPhone, phone)));
  if (!order) {
    await recordEvent(key);
    return "Bunday buyurtma topilmadi. Raqam va telefonni tekshiring";
  }
  redirect(`/buyurtma/${order.token}`);
}

const TOKEN = /^[0-9a-f-]{36}$/;

export async function askExchange(token: string, input: ExchangeRequest): Promise<{ error: string } | null> {
  if (!TOKEN.test(token)) return { error: "Buyurtma topilmadi" };
  const key = `exchange:${token}`;
  try {
    if (!(await withinLimit({ key, max: 5, minutes: 60 }))) return { error: "Juda ko'p urinish. Bir soatdan keyin urining yoki bizga qo'ng'iroq qiling" };
    const id = await requestExchange({ token }, {
      orderItemId: Number(input.orderItemId), qty: Number(input.qty), reason: String(input.reason),
      newVariantId: input.newVariantId === null ? null : Number(input.newVariantId), storeId: Number(input.storeId), byCourier: input.byCourier === true,
    });
    await recordEvent(key);
    after(() => alertExchange(id));
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    console.error("Almashtirish so'rovi ochilmadi", error);
    return { error: "So'rov yuborilmadi. Birozdan keyin qayta urining" };
  }
  redirect(`/buyurtma/${token}`);
}

export async function cancelExchange(token: string, exchangeId: number, _: string | null): Promise<string | null> {
  if (!TOKEN.test(token)) return "Buyurtma topilmadi";
  try {
    await cancelOwnExchange(token, Number(exchangeId));
  } catch (error) {
    if (error instanceof UserError) return error.message;
    console.error("Almashtirish bekor qilinmadi", error);
    return "Bekor qilinmadi. Birozdan keyin qayta urining";
  }
  revalidatePath(`/buyurtma/${token}`);
  return null;
}
