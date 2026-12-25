"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import QRCode from "qrcode";
import { db } from "@/db";
import { products, productMedia, productVariants, staff, stock, stores, suppliers } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { orderStatus } from "@/db/schema";
import type { OrderStatus } from "@/lib/format";
import { cleanLang, STAFF_LANG_COOKIE } from "@/lib/i18n/say";
import { acceptReturn, assignCourier, changeStatus, moveToStore } from "@/server/orders";
import { alertCourier } from "@/server/alerts";
import { tellOrder } from "@/server/customer-news";
import { changed, withChanges } from "@/server/changes";
import { indexPhotos } from "@/server/photo-search";
import { createProduct, getProductForAdmin, requireOwner, setProductStatus, updateProduct } from "@/server/products";
import { clientIp } from "@/server/request";
import { confirmSecond, finishSignIn, startSecond, stopSecond } from "@/server/second-code";
import { challengeToken, currentStaff, dropChallenge, dropSessionCookie, keepChallenge, openSession, requireRight, requireStaff, sessionToken } from "@/server/session";
import { audit, checkPassword, setPassword, signIn, signOut } from "@/server/staff-auth";
import { receiveStock, setOnHand } from "@/server/stock";
import { isView } from "@/lib/product-details";
import { hasWholeVideo, saveImage } from "@/server/storage";
import { variantLabel, variantName } from "@/server/variants";
import { amount, attempt, text, wholeNumber, type FormResult } from "./form-tools";

export async function login(_: FormResult, form: FormData): Promise<FormResult> {
  let next = "/boshqaruv";
  const result = await attempt(async () => {
    const entry = await signIn(text(form, "login"), String(form.get("password") ?? ""), await visit());
    if ("token" in entry) await openSession(entry.token);
    else { await keepChallenge(entry.challenge); next = "/boshqaruv/kirish/kod"; }
    return "Kirdingiz";
  });
  if (result?.ok) redirect(next);
  return result;
}

const visit = async () => ({ ip: await clientIp(), userAgent: (await headers()).get("user-agent") ?? "" });

/** Kirishning ikkinchi qadami */
export async function enterCode(_: FormResult, form: FormData): Promise<FormResult> {
  const result = await attempt(async () => {
    await openSession(await finishSignIn(await challengeToken(), text(form, "code"), await visit()));
    await dropChallenge();
    return "Kirdingiz";
  });
  if (result?.ok) redirect("/boshqaruv");
  return result;
}

export type SecondSetup = { qr?: string; secret?: string; link?: string; spares?: string[]; error?: string } | null;

export async function setUpSecond(previous: SecondSetup, form: FormData): Promise<SecondSetup> {
  const actor = await requireStaff();
  let next: SecondSetup = null;
  const result = await attempt(async () => {
    if (text(form, "step") === "code") next = { spares: await confirmSecond(actor, text(form, "code"), await visit(), await sessionToken()) };
    else {
      const { secret, link } = await startSecond(actor, String(form.get("password") ?? ""), await visit());
      next = { secret, link, qr: await QRCode.toString(link, { type: "svg", margin: 2 }) };
    }
    return "Tayyor";
  });
  return result?.error ? { ...previous, error: result.error } : next;
}

export async function turnOffSecond(_: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff();
  const result = await attempt(async () => { await stopSecond(actor, text(form, "code"), await visit()); return "Ikkinchi kod o'chirildi"; });
  revalidatePath("/boshqaruv/profil");
  return result;
}

/** Hisobda saqlanadi. Cookie chiqib ketgandan keyin kirish oynasini ham shu tilda ochadi */
export async function changeLanguage(value: string) {
  const lang = cleanLang(value), actor = await currentStaff();
  if (actor) await db.update(staff).set({ lang }).where(eq(staff.id, actor.id));
  (await cookies()).set(STAFF_LANG_COOKIE, lang, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.SITE_URL?.startsWith("https:"), path: "/boshqaruv", maxAge: 365 * 86_400 });
  revalidatePath("/boshqaruv", "layout");
}

export async function logout() {
  const token = await sessionToken();
  if (token) await signOut(token);
  await dropSessionCookie();
  redirect("/boshqaruv/kirish");
}

export async function changePassword(_: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff();
  return attempt(async () => {
    const [row] = await db.select({ login: staff.login }).from(staff).where(eq(staff.id, actor.id));
    const next = String(form.get("next") ?? "");
    if (next !== String(form.get("repeat") ?? "")) throw new UserError("Yangi parol ikki joyda bir xil emas");
    // Eski parolni kirishdagi kabi tekshiramiz, urinishlar chegarasi ham o'sha
    await checkPassword(row!.login, String(form.get("current") ?? ""), await visit())
      .catch((error: unknown) => {
        throw error instanceof UserError && error.message.startsWith("Login") ? new UserError("Hozirgi parol noto'g'ri") : error;
      });
    await setPassword(actor.id, next, await sessionToken());
    return "Parol almashdi. Boshqa qurilmalardan chiqarildi";
  });
}

// ---------------------------------------------------------------- Buyurtmalar

export async function updateOrder(orderId: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff();
  const result = await attempt(async () => {
    switch (text(form, "action")) {
      case "status": {
        const to = text(form, "to") as OrderStatus;
        if (!orderStatus.enumValues.includes(to)) throw new UserError("Holat noto'g'ri");
        const paidWith = text(form, "paidWith");
        await changeStatus(actor, orderId, to, {
          note: text(form, "note"),
          pickupCode: text(form, "pickupCode"),
          paidWith: paidWith === "cash" || paidWith === "card" ? paidWith : undefined,
        });
        after(() => tellOrder({ id: orderId }));
        return "Holat o'zgardi";
      }
      case "courier":
        await assignCourier(actor, orderId, Number(form.get("courierId")));
        after(() => alertCourier(orderId));
        return "Kuryer biriktirildi";
      case "store":
        await moveToStore(actor, orderId, Number(form.get("storeId")));
        return "Do'kon o'zgardi";
      case "return":
        await acceptReturn(actor, orderId);
        return "Qaytgan tovar qabul qilindi";
      default:
        throw new UserError("Noma'lum amal");
    }
  });
  revalidatePath("/boshqaruv", "layout");
  return result;
}

// ---------------------------------------------------------------- Tovarlar

export async function addProduct(_: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("tovar_ozgartirish");
  let id = 0;
  const result = await attempt(async () => {
    id = await createProduct(actor, {
      name: text(form, "name"),
      description: text(form, "description"),
      categoryId: amount(form, "categoryId"),
      price: amount(form, "price"),
      valueIds: form.getAll("valueId").map(Number),
    });
    return "Tovar ochildi";
  });
  if (result?.ok) redirect(`/boshqaruv/tovarlar/${id}`);
  return result;
}

export async function saveProduct(productId: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("tovar_ozgartirish");
  const result = await attempt(async () => {
    await updateProduct(actor, productId, {
      name: text(form, "name"),
      description: text(form, "description"),
      variants: form.getAll("variantId").map((id) => ({
        id: Number(id),
        price: amount(form, `price-${id}`),
        salePrice: text(form, `sale-${id}`) ? amount(form, `sale-${id}`) : null,
        barcode: text(form, `barcode-${id}`),
      })),
    });
    return "Saqlandi";
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

export async function publishProduct(productId: number, status: "active" | "hidden", _: FormResult): Promise<FormResult> {
  const actor = await requireRight("tovar_ozgartirish");
  const result = await attempt(async () => {
    await setProductStatus(actor, productId, status);
    return status === "active" ? "Tovar saytga chiqdi" : "Tovar saytdan yashirildi";
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

export async function uploadPhotos(productId: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("tovar_ozgartirish");
  const result = await attempt(async () => {
    const product = await getProductForAdmin(productId);
    if (!product) throw new UserError("Tovar topilmadi");
    const colorId = Number(form.get("colorId")) || null;
    if (product.colors.length ? !product.colors.some((c) => c.id === colorId) : colorId !== null) throw new UserError("Rangni tanlang");
    const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) throw new UserError("Surat tanlang");
    if (files.length > 10) throw new UserError("Bir martada 10 tagacha surat yuklang");
    const view = text(form, "view");
    let sort = Math.max(-1, ...product.media.map((m) => m.sort)) + 1;
    for (const file of files) {
      const path = await saveImage(file);
      await db.insert(productMedia).values({ productId, valueId: colorId, path, view: isView(view) ? view : null, sort: sort++ });
    }
    await audit(db, actor.id, "photos_added", "product", productId, { name: product.name, count: files.length });
    after(() => indexPhotos());
    return `${files.length} ta surat yuklandi`;
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

/** Bo'laklari /boshqaruv/video orqali yetib kelgan videoni tovarga biriktiradi. Har rangda bitta video turadi */
export async function attachVideo(productId: number, colorId: number | null, name: string): Promise<FormResult> {
  const actor = await requireRight("tovar_ozgartirish");
  const result = await attempt(async () => {
    const product = await getProductForAdmin(productId);
    if (!product) throw new UserError("Tovar topilmadi");
    if (product.colors.length ? !product.colors.some((c) => c.id === colorId) : colorId !== null) throw new UserError("Rangni tanlang");
    if (!(await hasWholeVideo(name))) throw new UserError("Video yuklanmadi. Qayta urining");
    await db.transaction(async (tx) => {
      await tx.delete(productMedia).where(and(eq(productMedia.productId, productId), eq(productMedia.kind, "video"), colorId === null ? isNull(productMedia.valueId) : eq(productMedia.valueId, colorId)));
      await tx.insert(productMedia).values({ productId, valueId: colorId, kind: "video", path: `/video/${name}`, sort: 1000 });
      await audit(tx, actor.id, "video_added", "product", productId, { name: product.name });
    });
    return "Video yuklandi";
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

export async function removePhoto(productId: number, mediaId: number, _: FormResult): Promise<FormResult> {
  const actor = await requireRight("tovar_ozgartirish");
  const result = await attempt(async () => {
    const product = await getProductForAdmin(productId);
    const removed = product?.media.find((m) => m.id === mediaId);
    if (removed?.kind === "photo" && product?.status === "active" && product.media.filter((m) => m.kind === "photo").length <= 1) {
      throw new UserError("Saytdagi tovarda kamida bitta surat qolsin. Avval yangisini yuklang");
    }
    await db.delete(productMedia).where(and(eq(productMedia.id, mediaId), eq(productMedia.productId, productId)));
    await audit(db, actor.id, "photo_removed", "product", productId, { name: product?.name });
    return removed?.kind === "video" ? "Video olib tashlandi" : "Surat olib tashlandi";
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

export async function correctStock(variantId: number, storeId: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("sanoq_tasdiq");
  const result = await attempt(async () => {
    const onHand = amount(form, "onHand");
    const note = text(form, "note");
    await db.transaction(async (tx) => {
      const [before] = await tx.select({ onHand: stock.onHand }).from(stock).where(and(eq(stock.storeId, storeId), eq(stock.variantId, variantId)));
      const [item] = await tx.select({ product: products.name, label: variantLabel, store: stores.name }).from(productVariants)
        .innerJoin(products, eq(products.id, productVariants.productId)).innerJoin(stores, eq(stores.id, storeId)).where(eq(productVariants.id, variantId));
      await setOnHand(tx, { storeId, variantId, onHand, staffId: actor.id, note });
      await audit(tx, actor.id, "stock_corrected", "variant", variantId, { name: item && [variantName(item.product, item.label), item.store].join(", "), note, ...withChanges(changed({ onHand: before?.onHand ?? 0 }, { onHand }, { onHand: "Soni" })) });
    });
    return "Qoldiq tuzatildi";
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

export async function addReceipt(_: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireRight("kirim");
  const result = await attempt(async () => {
    const storeId = Number(form.get("storeId"));
    if (!storeId) throw new UserError("Do'konni tanlang");
    const receivedOn = text(form, "receivedOn");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn)) throw new UserError("Sanani tanlang");
    const quantities = form.getAll("qty");
    const costs = form.getAll("cost");
    const lines = form.getAll("variantId").map((id, i) => (
      { variantId: Number(id), qty: wholeNumber(quantities[i]), unitCost: wholeNumber(costs[i]) }
    ));
    await db.transaction(async (tx) => {
      const name = text(form, "supplier").slice(0, 120);
      const [supplier] = name
        ? await tx.insert(suppliers).values({ name }).onConflictDoUpdate({ target: suppliers.name, set: { name } }).returning({ id: suppliers.id })
        : [];
      const id = await receiveStock(tx, {
        storeId, supplierId: supplier?.id, staffId: actor.id, receivedOn, note: text(form, "note").slice(0, 500), lines,
      });
      await audit(tx, actor.id, "receipt_created", "receipt", id, { storeId, lines: lines.length });
    });
    return `Kirim yozildi: ${lines.reduce((sum, l) => sum + l.qty, 0)} ta tovar`;
  });
  revalidatePath("/boshqaruv", "layout");
  return result;
}
