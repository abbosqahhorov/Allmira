"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ZodError } from "zod";
import { db } from "@/db";
import { productMedia, staff, suppliers } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { orderStatus } from "@/db/schema";
import type { OrderStatus } from "@/lib/format";
import { acceptReturn, assignCourier, changeStatus, moveToStore } from "@/server/orders";
import { createProduct, getProductForAdmin, requireOwner, setProductStatus, updateProduct } from "@/server/products";
import { clientIp } from "@/server/request";
import { dropSessionCookie, openSession, requireStaff, sessionToken } from "@/server/session";
import { audit, setPassword, signIn, signOut } from "@/server/staff-auth";
import { receiveStock, setOnHand } from "@/server/stock";
import { saveImage } from "@/server/storage";

export type FormResult = { ok?: string; error?: string } | null;

/** Foydalanuvchi xatosini matn qilib qaytaradi, qolganini yozib qo'yib, umumiy xabar beradi */
async function attempt(run: () => Promise<string>): Promise<FormResult> {
  try {
    return { ok: await run() };
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    if (error instanceof ZodError) return { error: error.issues[0]!.message };
    console.error("Boshqaruv amali bajarilmadi", error);
    return { error: "Bajarilmadi. Sahifani yangilab, qayta urining" };
  }
}

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
/** "120 000" -> 120000, bo'sh yoki noto'g'ri yozuv -> NaN */
function amount(form: FormData, name: string) {
  const raw = text(form, name).replace(/\s/g, "");
  return /^\d+$/.test(raw) ? Number(raw) : NaN;
}

export async function login(_: FormResult, form: FormData): Promise<FormResult> {
  const result = await attempt(async () => {
    const userAgent = (await headers()).get("user-agent") ?? "";
    await openSession(await signIn(text(form, "login"), String(form.get("password") ?? ""), { ip: await clientIp(), userAgent }));
    return "Kirdingiz";
  });
  if (result?.ok) redirect("/boshqaruv");
  return result;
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
    const probe = await signIn(row!.login, String(form.get("current") ?? ""), { ip: await clientIp(), userAgent: "" })
      .catch((error: unknown) => {
        throw error instanceof UserError && error.message.startsWith("Login") ? new UserError("Hozirgi parol noto'g'ri") : error;
      });
    await signOut(probe);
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
        return "Holat o'zgardi";
      }
      case "courier":
        await assignCourier(actor, orderId, Number(form.get("courierId")));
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
  const actor = await requireStaff("owner");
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
  const actor = await requireStaff("owner");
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
  const actor = await requireStaff("owner");
  const result = await attempt(async () => {
    await setProductStatus(actor, productId, status);
    return status === "active" ? "Tovar saytga chiqdi" : "Tovar saytdan yashirildi";
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

export async function uploadPhotos(productId: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff("owner");
  const result = await attempt(async () => {
    const product = await getProductForAdmin(productId);
    if (!product) throw new UserError("Tovar topilmadi");
    const colorId = Number(form.get("colorId")) || null;
    if (product.colors.length ? !product.colors.some((c) => c.id === colorId) : colorId !== null) throw new UserError("Rangni tanlang");
    const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) throw new UserError("Surat tanlang");
    if (files.length > 10) throw new UserError("Bir martada 10 tagacha surat yuklang");
    let sort = Math.max(-1, ...product.media.map((m) => m.sort)) + 1;
    for (const file of files) {
      const path = await saveImage(file);
      await db.insert(productMedia).values({ productId, valueId: colorId, path, sort: sort++ });
    }
    await audit(db, actor.id, "photos_added", "product", productId, { count: files.length });
    return `${files.length} ta surat yuklandi`;
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

export async function removePhoto(productId: number, mediaId: number, _: FormResult): Promise<FormResult> {
  const actor = await requireStaff("owner");
  const result = await attempt(async () => {
    const product = await getProductForAdmin(productId);
    if (product?.status === "active" && product.media.filter((m) => m.kind === "photo").length <= 1) {
      throw new UserError("Saytdagi tovarda kamida bitta surat qolsin. Avval yangisini yuklang");
    }
    await db.delete(productMedia).where(and(eq(productMedia.id, mediaId), eq(productMedia.productId, productId)));
    await audit(db, actor.id, "photo_removed", "product", productId, { mediaId });
    return "Surat olib tashlandi";
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

export async function correctStock(variantId: number, storeId: number, _: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff("owner");
  const result = await attempt(async () => {
    requireOwner(actor);
    const onHand = amount(form, "onHand");
    const note = text(form, "note");
    await db.transaction(async (tx) => {
      await setOnHand(tx, { storeId, variantId, onHand, staffId: actor.id, note });
      await audit(tx, actor.id, "stock_corrected", "variant", variantId, { storeId, onHand, note });
    });
    return "Qoldiq tuzatildi";
  });
  revalidatePath("/boshqaruv/tovarlar", "layout");
  return result;
}

export async function addReceipt(_: FormResult, form: FormData): Promise<FormResult> {
  const actor = await requireStaff("owner");
  const result = await attempt(async () => {
    const storeId = Number(form.get("storeId"));
    if (!storeId) throw new UserError("Do'konni tanlang");
    const receivedOn = text(form, "receivedOn");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn)) throw new UserError("Sanani tanlang");
    const quantities = form.getAll("qty");
    const costs = form.getAll("cost");
    const lines = form.getAll("variantId").map((id, i) => {
      const clean = (value: FormDataEntryValue | undefined) => {
        const raw = String(value ?? "").replace(/\s/g, "");
        return /^\d+$/.test(raw) ? Number(raw) : NaN;
      };
      return { variantId: Number(id), qty: clean(quantities[i]), unitCost: clean(costs[i]) };
    });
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
