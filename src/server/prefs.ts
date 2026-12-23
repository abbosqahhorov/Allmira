import { cookies } from "next/headers";
import { cache } from "react";
import { PREFS_COOKIE, readPrefs } from "@/lib/prefs";
import { getZones } from "./content";

export const getPrefs = cache(async () => readPrefs((await cookies()).get(PREFS_COOKIE)?.value));

/** Xaridor tanlagan hudud, tanlamagan bo'lsa birinchisi */
export const getMyZone = cache(async () => {
  const [prefs, zones] = await Promise.all([getPrefs(), getZones()]);
  return zones.find((z) => z.id === prefs.zoneId) ?? zones[0] ?? null;
});
