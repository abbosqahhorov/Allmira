import { ADULT_LABELS, CHILD_LABELS } from "./sizes";

/** Xaridorning tanlovi shu qurilmadagi cookie'da turadi: hudud, o'zining va bolasining razmeri */
export type Prefs = { zoneId: number | null; adult: string; child: string };
export const PREFS_COOKIE = "allmira-tanlov";
export const NO_PREFS: Prefs = { zoneId: null, adult: "", child: "" };

/** "3.M.116" */
export const writePrefs = (p: Prefs) => [p.zoneId ?? "", p.adult, p.child].join(".");

export function readPrefs(raw: string | undefined): Prefs {
  const [zone, adult = "", child = ""] = (raw ?? "").split(".");
  return {
    zoneId: zone && /^\d{1,9}$/.test(zone) ? Number(zone) : null,
    adult: ADULT_LABELS.includes(adult) ? adult : "",
    child: CHILD_LABELS.includes(child) ? child : "",
  };
}

export const mySizes = (p: Prefs) => [p.adult, p.child].filter(Boolean);
