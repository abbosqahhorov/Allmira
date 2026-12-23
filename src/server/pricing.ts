import type { productVariants } from "@/db/schema";

type PriceFields = Pick<typeof productVariants.$inferSelect, "price" | "salePrice" | "saleFrom" | "saleUntil">;

/** Hozir amal qiladigan narx. Chegirma muddati tugasa, asosiy narx o'zi qaytadi */
export function currentPrice(v: PriceFields, now = new Date()) {
  const onSale =
    v.salePrice !== null && (!v.saleFrom || v.saleFrom <= now) && (!v.saleUntil || v.saleUntil > now);
  return { price: onSale ? v.salePrice! : v.price, regularPrice: v.price, onSale };
}
