"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { ZodError, type z } from "zod";
import { db } from "@/db";
import { orderItems, orders } from "@/db/schema";
import { AD_COOKIE } from "@/lib/ads";
import { UserError } from "@/lib/errors";
import type { ExchangeRequest } from "@/lib/exchange";
import { normalizePhone, normalizeSearch } from "@/lib/format";
import { alertExchange, alertNewOrder } from "@/server/alerts";
import { getAllCards, getCategories, getCompanions, oneEach, popular, searchCards } from "@/server/catalog";
import { cancelOwnExchange, requestExchange } from "@/server/exchanges";
import { applyForJob, askQuestion, askRestock, sendContact } from "@/server/inquiries";
import { recordEvent, withinLimit } from "@/server/limits";
import { checkoutSchema, placeOrder, quoteCart, type CartLine } from "@/server/orders";
import { findByPhoto, indexPhotos } from "@/server/photo-search";
import { clientIp } from "@/server/request";
import { writeReview } from "@/server/reviews";
import { notifyStaff } from "@/server/telegram";

const TOKEN = /^[0-9a-f-]{36}$/;

export type PricedLine = CartLine & { sizes: { id: number; label: string; available: number }[] };

/** Savat qatorlari: narx, qoldiq va shu rangning boshqa razmerlari */
export async function getCart(items: { variantId: number; qty: number }[]): Promise<PricedLine[]> {
  const lines = await quoteCart(items.slice(0, 50));
  if (!lines.length) return [];
  const cards = await getAllCards();
  return lines.map((line) => {
    const variants = cards.find((c) => c.variants.some((v) => v.id === line.variantId))?.variants ?? [];
    return { ...line, sizes: variants.map(({ id, label, available }) => ({ id, label, available })) };
  });
}

export async function getCards(keys: string[]) {
  const wanted = new Set(keys.slice(0, 200).map(String));
  return (await getAllCards()).filter((c) => wanted.has(c.key));
}

/** Qidiruv ochilganda yoki yozilganda chiqadigan takliflar */
export async function suggest(query: string) {
  const words = String(query).trim().slice(0, 80);
  if (!words) return { cards: popular(await getAllCards()).slice(0, 6), total: 0, categories: [] };
  const [found, categories] = await Promise.all([searchCards(words), getCategories()]);
  const cards = oneEach(found);
  return {
    cards: cards.slice(0, 6),
    total: found.length,
    categories: categories.filter((c) => normalizeSearch(c.name).includes(normalizeSearch(words))).slice(0, 4).map(({ slug, name }) => ({ slug, name })),
  };
}

/** Surat bo'yicha qidiruv: o'xshash kartochkalar kaliti. Suratning o'zi hech qayerda saqlanmaydi */
export async function searchByPhoto(form: FormData): Promise<{ keys?: string[]; error?: string }> {
  const file = form.get("photo");
  if (!(file instanceof File) || !file.size) return { error: "Surat tanlang" };
  if (file.size > 4 * 1024 * 1024) return { error: "Surat juda katta. Boshqasini tanlang" };
  const key = `photo-search:${await clientIp()}`;
  if (!(await withinLimit({ key, max: 60, minutes: 60 }))) return { error: "Juda ko'p qidirdingiz. Birozdan keyin urining" };
  await recordEvent(key);
  after(() => indexPhotos());
  try {
    return { keys: await findByPhoto(new Uint8Array(await file.arrayBuffer()), Number(form.get("categoryId")) || null) };
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    console.error("Surat bo'yicha qidiruv", error);
    return { error: "Qidirib bo'lmadi. Qayta urining" };
  }
}

/** Savatga tushgan tovar va unga mos tovarlar */
export async function getAdded(variantId: number) {
  const card = (await getAllCards()).find((c) => c.variants.some((v) => v.id === variantId));
  if (!card) return null;
  return { card, companions: (await getCompanions([card.productId])).slice(0, 4) };
}

export async function getMyOrders(tokens: string[]) {
  const own = tokens.map(String).filter((t) => TOKEN.test(t)).slice(0, 30);
  if (!own.length) return [];
  return db
    .select({
      token: orders.token, id: orders.id, status: orders.status, total: orders.total, createdAt: orders.createdAt, pickup: sql<boolean>`${orders.deliveryType} = 'pickup'`,
      items: sql<{ name: string; image: string | null }[]>`(
        select coalesce(json_agg(json_build_object('name', i.product_name, 'image', i.image) order by i.id), '[]'::json)
        from ${orderItems} i where i.order_id = orders.id and i.exchange_id is null
      )`,
    })
    .from(orders)
    .where(inArray(orders.token, own))
    .orderBy(desc(orders.id));
}
export type MyOrder = Awaited<ReturnType<typeof getMyOrders>>[number];

export type FormState = { ok?: string; error?: string } | null;

/** Xaridor yuborgan savol, xabar va sharh: bir manzildan soatiga 10 tadan ko'p emas */
async function receive(save: () => Promise<unknown>, thanks: string, alert: string): Promise<FormState> {
  const key = `feedback:${await clientIp()}`;
  try {
    if (!(await withinLimit({ key, max: 10, minutes: 60 }))) return { error: "Juda ko'p yubordingiz. Bir soatdan keyin urining" };
    await save();
    await recordEvent(key);
    after(() => notifyStaff(alert, "/boshqaruv/murojaatlar"));
    return { ok: thanks };
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    if (error instanceof ZodError) return { error: error.issues[0]!.message };
    console.error("Murojaat saqlanmadi", error);
    return { error: "Yuborilmadi. Birozdan keyin qayta urining" };
  }
}
const field = (form: FormData, name: string) => String(form.get(name) ?? "");

export async function submitQuestion(productId: number, _: FormState, form: FormData) {
  return receive(
    () => askQuestion({ productId: Number(productId), phone: field(form, "phone"), question: field(form, "text") }),
    "Savolingiz yuborildi. Operator qo'ng'iroq qilib javob beradi", "Tovar bo'yicha yangi savol keldi",
  );
}
export async function submitRestock(variantId: number, _: FormState, form: FormData) {
  return receive(
    () => askRestock({ variantId: Number(variantId), phone: field(form, "phone") }),
    "Yozib qo'ydik. Razmer kelsa, operator qo'ng'iroq qiladi", "Tugagan razmer so'raldi",
  );
}
export async function submitContact(_: FormState, form: FormData) {
  return receive(
    () => sendContact({ name: field(form, "name"), phone: field(form, "phone"), text: field(form, "text") }),
    "Xabaringiz yuborildi. Operator siz bilan bog'lanadi", "Saytdan yangi xabar keldi",
  );
}
export async function submitJob(_: FormState, form: FormData) {
  return receive(
    () => applyForJob({ name: field(form, "name"), phone: field(form, "phone"), topic: field(form, "topic"), text: field(form, "text") }),
    "Arizangiz yuborildi. Siz bilan bog'lanamiz", "Ishga yangi ariza keldi",
  );
}
export async function submitReview(token: string, orderItemId: number, _: FormState, form: FormData): Promise<FormState> {
  if (!TOKEN.test(token)) return { error: "Buyurtma topilmadi" };
  const fit = field(form, "fit");
  return receive(
    () => writeReview(token, Number(orderItemId), {
      rating: Number(form.get("rating")), fit: fit === "small" || fit === "true" || fit === "large" ? fit : null, text: field(form, "text"),
    }),
    "Rahmat! Sharhingiz ko'rib chiqilgach, saytda chiqadi", "Yangi sharh keldi, ko'rib chiqing",
  );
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
  redirect(`/buyurtma/${order.token}?meniki=1`);
}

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
