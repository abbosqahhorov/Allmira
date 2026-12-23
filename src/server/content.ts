import { and, asc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { banners, deliveryZones } from "@/db/schema";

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
