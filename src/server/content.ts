import { and, asc, eq, gt, isNull, lte, min, or, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { banners, categories, deliveryZones } from "@/db/schema";

export const getBanners = cache(() =>
  db
    .select()
    .from(banners)
    .where(and(
      eq(banners.isActive, true),
      or(isNull(banners.startsAt), lte(banners.startsAt, sql`now()`)),
      or(isNull(banners.endsAt), gt(banners.endsAt, sql`now()`)),
    ))
    .orderBy(asc(banners.sort)),
);

export const getZones = cache(() =>
  db.select().from(deliveryZones).where(eq(deliveryZones.isActive, true)).orderBy(asc(deliveryZones.sort), asc(deliveryZones.id)),
);

/** Hamma bo'limda amal qiladigan almashtirish muddati: eng qisqasi */
export const getReturnDays = cache(async () => {
  const [row] = await db.select({ days: min(categories.returnDays) }).from(categories).where(eq(categories.isActive, true));
  return row?.days ?? 14;
});
