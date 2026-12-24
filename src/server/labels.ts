import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { products, productVariants } from "@/db/schema";
import { ownBarcode } from "@/lib/barcode";
import { UserError } from "@/lib/errors";
import { need, type Actor } from "./actor";
import { currentPrice } from "./pricing";
import { isUniqueViolation } from "./products";
import { audit } from "./staff-auth";
import { variantLabel } from "./variants";

export const MAX_LABEL_PRODUCTS = 100;

export async function listLabels(productIds: number[]) {
  if (!productIds.length) return [];
  const rows = await db
    .select({
      id: productVariants.id, name: products.name, label: variantLabel, barcode: productVariants.barcode, price: productVariants.price,
      salePrice: productVariants.salePrice, saleFrom: productVariants.saleFrom, saleUntil: productVariants.saleUntil,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(inArray(products.id, productIds), eq(productVariants.isActive, true)))
    .orderBy(asc(products.name), asc(products.id), asc(productVariants.sort), asc(productVariants.id));
  return rows.map((v) => ({ id: v.id, name: v.name, label: v.label, barcode: v.barcode, ...currentPrice(v) }));
}

/** Kodi yo'q variantlarga do'konning ichki kodini beradi, borlariga tegmaydi */
export async function assignBarcodes(actor: Actor, productIds: number[]) {
  need(actor, "tovar_ozgartirish");
  if (!productIds.length) throw new UserError("Tovar tanlanmagan");
  try {
    return await db.transaction(async (tx) => {
      const rows = await tx.select({ id: productVariants.id }).from(productVariants)
        .where(and(inArray(productVariants.productId, productIds), eq(productVariants.isActive, true), isNull(productVariants.barcode)))
        .orderBy(asc(productVariants.id)).for("update");
      for (const { id } of rows) await tx.update(productVariants).set({ barcode: ownBarcode(id) }).where(eq(productVariants.id, id));
      if (rows.length) await audit(tx, actor.id, "barcodes_assigned", "product", productIds.join(", "), { count: rows.length });
      return rows.length;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("Bu kodlardan biri boshqa tovarga qo'lda yozilgan. Tovar sahifasida kodni o'zingiz yozing");
    throw error;
  }
}
