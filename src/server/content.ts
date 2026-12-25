import { and, asc, eq, gt, isNull, lte, min, or, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { cache } from "react";
import { db } from "@/db";
import { banners, categories, deliveryZones } from "@/db/schema";
import { getTr } from "./i18n";

/** Boshlanish va tugash vaqti hozirga to'g'ri keladimi */
export const live = (from: AnyPgColumn, until: AnyPgColumn) => and(or(isNull(from), lte(from, sql`now()`)), or(isNull(until), gt(until, sql`now()`)));

const loadBanners = cache(() =>
  db
    .select()
    .from(banners)
    .where(and(eq(banners.isActive, true), live(banners.startsAt, banners.endsAt)))
    .orderBy(asc(banners.sort), asc(banners.id)),
);

const loadZones = cache(() =>
  db.select().from(deliveryZones).where(eq(deliveryZones.isActive, true)).orderBy(asc(deliveryZones.sort), asc(deliveryZones.id)),
);

/** Tarjimasiz, boshqaruv uchun */
export const getRawBanners = () => loadBanners();
export const getBanners = cache(async () => {
  const [rows, tr] = await Promise.all([loadBanners(), getTr()]);
  return rows.map((b) => ({ ...b, title: tr(b.title), subtitle: tr(b.subtitle), buttonText: tr(b.buttonText) }));
});

export const getZones = cache(async () => {
  const [rows, tr] = await Promise.all([loadZones(), getTr()]);
  return rows.map((z) => ({ ...z, name: tr(z.name) }));
});

/** Hamma bo'limda amal qiladigan almashtirish muddati: eng qisqasi */
export const getReturnDays = cache(async () => {
  const [row] = await db.select({ days: min(categories.returnDays) }).from(categories).where(eq(categories.isActive, true));
  return row?.days ?? 14;
});
