"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { ZodError, type z } from "zod";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { AD_COOKIE } from "@/lib/ads";
import { fold } from "@/lib/search";
import { UserError } from "@/lib/errors";
import type { ExchangeRequest } from "@/lib/exchange";
import { normalizePhone } from "@/lib/format";
import { getLang, getTr, sayError, trLabel } from "@/server/i18n";
import { tellOrder } from "@/server/customer-news";
import { localPath } from "@/lib/i18n/core";
import { alertExchange, alertLowStock, alertNewOrder } from "@/server/alerts";
import { getAllCards, getCategories, getCompanions, oneEach, popular } from "@/server/catalog";
import { currentCustomer } from "@/server/customer-session";
import { cancelOwnExchange, requestExchange } from "@/server/exchanges";
import { applyForJob, askQuestion, askRestock, sendContact } from "@/server/inquiries";
import { cartOrdered, saveCart } from "@/server/cart-reminders";
import { claim } from "@/server/limits";
import { quoteOffers, type Offers } from "@/server/promo";
import { checkoutSchema, placeOrder, quoteCart, type CartLine } from "@/server/orders";
import { getClosedFor } from "@/server/closed";
import { listNotices } from "@/server/notices";
import { listMyOrders } from "@/server/my-orders";
import { findByPhoto, indexPhotos } from "@/server/photo-search";
import { clientIp } from "@/server/request";
import { searchCatalog, searchTips } from "@/server/search";
import { markHelpful, writeReview } from "@/server/reviews";
import { notifyStaff } from "@/server/telegram";
import { recordOrdered } from "@/server/visits";

const TOKEN = /^[0-9a-f-]{36}$/;

export type PricedLine = CartLine & { sizes: { id: number; label: string; available: number }[] };

/** Savat qatorlari: narx, qoldiq va shu rangning boshqa razmerlari */
export async function getCart(items: { variantId: number; qty: number }[]): Promise<PricedLine[]> {
  const lines = await quoteCart(items.slice(0, 50));
  if (!lines.length) return [];
  const [cards, tr] = await Promise.all([getAllCards(), getTr()]);
  return lines.map((line) => {
    const variants = cards.find((c) => c.variants.some((v) => v.id === line.variantId))?.variants ?? [];
    return { ...line, productName: tr(line.productName), label: trLabel(tr, line.label), sizes: variants.map(({ id, label, available }) => ({ id, label, available })) };
  });
}

export async function getCards(keys: string[]) {
  const wanted = new Set(keys.slice(0, 200).map(String));
  return (await getAllCards()).filter((c) => wanted.has(c.key));
}

/** Qidiruv ochilganda yoki yozilganda chiqadigan takliflar */
export async function suggest(query: string) {
  const words = String(query).trim().slice(0, 80);
  if (!words) {
    const [all, tips] = await Promise.all([getAllCards(), searchTips("")]);
    return { cards: popular(all).slice(0, 6), total: 0, categories: [], tips, fixed: null };
  }
  const [{ cards: found, fixed }, categories, tips] = await Promise.all([searchCatalog(words, true), getCategories(), searchTips(words)]);
  const cards = oneEach(found), typed = fold(words);
  return {
    cards: cards.slice(0, 6),
    total: found.length,
    tips, fixed,
    categories: categories.filter((c) => fold(c.name).includes(typed)).slice(0, 4).map(({ slug, name }) => ({ slug, name })),
  };
}

/** Surat bo'yicha qidiruv: o'xshash kartochkalar kaliti. Suratning o'zi hech qayerda saqlanmaydi */
export async function searchByPhoto(form: FormData): Promise<{ keys?: string[]; error?: string }> {
  const file = form.get("photo");
  if (!(file instanceof File) || !file.size) return { error: await sayError("Surat tanlang") };
  if (file.size > 4 * 1024 * 1024) return { error: await sayError("Surat juda katta. Boshqasini tanlang") };
  const key = `photo-search:${await clientIp()}`;
  if (!(await claim({ key, max: 60, minutes: 60 }))) return { error: await sayError("Juda ko'p qidirdingiz. Birozdan keyin urining") };
  after(() => indexPhotos());
  try {
    return { keys: await findByPhoto(new Uint8Array(await file.arrayBuffer()), Number(form.get("categoryId")) || null) };
  } catch (error) {
    if (error instanceof UserError) return { error: await sayError(error.message) };
    console.error("Surat bo'yicha qidiruv", error);
    return { error: await sayError("Qidirib bo'lmadi. Qayta urining") };
  }
}

/** Savatga tushgan tovar va unga mos tovarlar */
export async function getAdded(variantId: number) {
  const card = (await getAllCards()).find((c) => c.variants.some((v) => v.id === variantId));
  if (!card) return null;
  return { card, companions: (await getCompanions([card.productId])).slice(0, 4) };
}

export async function getMyOrders(tokens: string[]) {
  const [list, tr] = await Promise.all([listMyOrders(tokens.map(String).filter((t) => TOKEN.test(t)).slice(0, 30), (await currentCustomer())?.id ?? null), getTr()]);
  return list.map((o) => ({ ...o, items: o.items.map((i) => ({ ...i, name: tr(i.name) })) }));
}
/** Kabinetdagi xabarlar: buyurtma holati, sevimlilar narxi va qayta kelgan razmerlar */
export async function getMyNotices(tokens: string[], favorites: string[]) {
  return listNotices(tokens.map(String).filter((t) => TOKEN.test(t)).slice(0, 30), (await currentCustomer())?.id ?? null, favorites.map(String).slice(0, 200));
}
export type MyOrder = Awaited<ReturnType<typeof getMyOrders>>[number];

export type FormState = { ok?: string; error?: string } | null;

/** Xaridor yuborgan savol, xabar va sharh: bir manzildan soatiga 10 tadan ko'p emas */
async function receive(save: () => Promise<unknown>, thanks: string, alert: string): Promise<FormState> {
  const release = await claim({ key: `feedback:${await clientIp()}`, max: 10, minutes: 60 });
  try {
    if (!release) return { error: await sayError("Juda ko'p yubordingiz. Bir soatdan keyin urining") };
    await save();
    after(() => notifyStaff(alert, "/boshqaruv/murojaatlar"));
    return { ok: await sayError(thanks) };
  } catch (error) {
    await release?.();
    if (error instanceof UserError) return { error: await sayError(error.message) };
    if (error instanceof ZodError) return { error: await sayError(error.issues[0]!.message) };
    console.error("Murojaat saqlanmadi", error);
    return { error: await sayError("Yuborilmadi. Birozdan keyin qayta urining") };
  }
}
const field = (form: FormData, name: string) => String(form.get(name) ?? "");
/** Bo'sh qoldirilgani null */
const number = (form: FormData, name: string) => { const raw = field(form, name).trim(); return raw ? Number(raw.replace(",", ".")) : null; };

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
  if (!TOKEN.test(token)) return { error: await sayError("Buyurtma topilmadi") };
  const fit = field(form, "fit");
  return receive(
    () => writeReview(token, Number(orderItemId), {
      rating: Number(form.get("rating")), fit: fit === "small" || fit === "true" || fit === "large" ? fit : null, text: field(form, "text"),
      quality: number(form, "quality"), comfort: number(form, "comfort"), likePhoto: number(form, "likePhoto"),
      recommend: field(form, "recommend") ? field(form, "recommend") === "ha" : null,
      height: number(form, "height"), weight: number(form, "weight"), childAge: number(form, "childAge"),
    }, form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0)),
    "Rahmat! Sharhingiz ko'rib chiqilgach, saytda chiqadi", "Yangi sharh keldi, ko'rib chiqing",
  );
}

/** Bitta manzildan bitta sharhga ikki kunda bir marta: undan eski hisoblar bazadan o'chib turadi. Bosganini qurilmaning o'zi ham eslaydi */
export async function voteHelpful(reviewId: number) {
  const id = Number(reviewId), ip = await clientIp();
  if (!Number.isSafeInteger(id) || id <= 0) return;
  if (await claim({ key: `helpful:${id}:${ip}`, max: 1, minutes: 2880 }, { key: `helpful:${ip}`, max: 60, minutes: 60 })) await markHelpful(id);
}

/** Buyurtma oynasidagi promo va bonus. Kodni taxmin qilib topib bo'lmasin: xato kod bir manzildan soatiga 20 marta */
export async function getOffers(items: { variantId: number; qty: number }[], rawCode: string): Promise<Offers> {
  const code = String(rawCode).slice(0, 40);
  const [lines, customer, allowed] = await Promise.all([quoteCart(items.slice(0, 50)), currentCustomer(), code ? claim({ key: `promo:${await clientIp()}`, max: 20, minutes: 60 }) : async () => {}]);
  const offers = await quoteOffers(lines, { code: allowed ? code : "", customerId: customer?.id ?? null });
  if (code && !offers.promoError) await allowed?.();
  const promoError = allowed ? offers.promoError : "Juda ko'p urinish. Bir soatdan keyin urining";
  return { ...offers, promoError: promoError && await sayError(promoError) };
}

/** Kirgan xaridorning savati eslatma uchun saqlanadi */
export async function keepCart(items: { variantId: number; qty: number }[]) {
  const customer = await currentCustomer();
  if (customer) await saveCart(customer.id, items).catch((e: unknown) => console.error("Savat saqlanmadi", e));
}

export type CheckoutResult = { token: string } | { error: string; fields?: Record<string, string> };

/** inTelegram: faqat "qayerdan sotildi" hisobi uchun, narx va huquqqa ta'sir qilmaydi */
export async function submitOrder(input: z.input<typeof checkoutSchema>, inTelegram = false): Promise<CheckoutResult> {
  try {
    const closed = await getClosedFor();
    if (closed && !closed.passed) return { error: await sayError("Saytni yangilayapmiz. Birozdan keyin buyurtma bering, savatingiz saqlanib turibdi") };
    const { token, isNew } = await placeOrder(input, { ip: await clientIp(), source: inTelegram === true ? "app" : "site", adCode: (await cookies()).get(AD_COOKIE)?.value, customerId: (await currentCustomer())?.id });
    // Mijoz Telegram javobini kutib qolmaydi
    if (isNew) {
      const visitor = { ip: await clientIp(), userAgent: (await headers()).get("user-agent") ?? "" };
      after(() => Promise.all([alertNewOrder(token), alertLowStock(token), tellOrder({ token }), cartOrdered(token).catch((e: unknown) => console.error("Savat yopilmadi", e)), recordOrdered(visitor).catch((e: unknown) => console.error("Tashrif yozilmadi", e))]));
    }
    return { token };
  } catch (error) {
    if (error instanceof ZodError) {
      const fields = Object.fromEntries(await Promise.all(error.issues.map(async (i) => [String(i.path[0]), await sayError(i.message)] as const)));
      return { error: await sayError("Belgilangan joylarni to'g'rilang"), fields };
    }
    if (error instanceof UserError) return { error: await sayError(error.message) };
    console.error("Buyurtma ochilmadi", error);
    return { error: await sayError("Buyurtma ochilmadi. Birozdan keyin qayta urining") };
  }
}

export async function trackOrder(_: string | null, form: FormData): Promise<string | null> {
  const id = Number(String(form.get("number")).replace(/\D/g, ""));
  const phone = normalizePhone(String(form.get("phone")));
  if (!id || id > 2_147_483_647 || !phone) return sayError("Raqam va telefonni to'liq yozing");
  const key = `track:${await clientIp()}`;
  const release = await claim({ key, max: 20, minutes: 15 });
  if (!release) return sayError("Juda ko'p urinish. 15 daqiqadan keyin qayta urining");
  const [order] = await db
    .select({ token: orders.token })
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.customerPhone, phone)));
  if (!order) return sayError("Bunday buyurtma topilmadi. Raqam va telefonni tekshiring");
  await release();
  redirect(localPath(await getLang(), `/buyurtma/${order.token}?meniki=1`));
}

export async function askExchange(token: string, input: ExchangeRequest): Promise<{ error: string } | null> {
  if (!TOKEN.test(token)) return { error: await sayError("Buyurtma topilmadi") };
  const release = await claim({ key: `exchange:${token}`, max: 5, minutes: 60 });
  try {
    if (!release) return { error: await sayError("Juda ko'p urinish. Bir soatdan keyin urining yoki bizga qo'ng'iroq qiling") };
    const id = await requestExchange({ token }, {
      orderItemId: Number(input.orderItemId), qty: Number(input.qty), reason: String(input.reason),
      newVariantId: input.newVariantId === null ? null : Number(input.newVariantId), storeId: Number(input.storeId), byCourier: input.byCourier === true,
    });
    after(() => alertExchange(id));
  } catch (error) {
    await release?.();
    if (error instanceof UserError) return { error: await sayError(error.message) };
    console.error("Almashtirish so'rovi ochilmadi", error);
    return { error: await sayError("So'rov yuborilmadi. Birozdan keyin qayta urining") };
  }
  redirect(localPath(await getLang(), `/buyurtma/${token}`));
}

export async function cancelExchange(token: string, exchangeId: number, _: string | null): Promise<string | null> {
  if (!TOKEN.test(token)) return sayError("Buyurtma topilmadi");
  try {
    await cancelOwnExchange(token, Number(exchangeId));
  } catch (error) {
    if (error instanceof UserError) return sayError(error.message);
    console.error("Almashtirish bekor qilinmadi", error);
    return sayError("Bekor qilinmadi. Birozdan keyin qayta urining");
  }
  revalidatePath(`/buyurtma/${token}`);
  return null;
}
