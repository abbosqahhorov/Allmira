import type { StaffRole } from "@/lib/format";
import type { Lang } from "@/lib/i18n/core";

/** Amalni bajarayotgan xodim */
export type Actor = { id: number; fullName: string; role: StaffRole; storeId: number | null; lang?: Lang };

export const isManager = (actor: Actor) => actor.role === "owner" || actor.role === "operator";

/** Shu do'kondagi tovar bilan ishlay oladimi: rahbariyat hammasida, do'kon xodimi faqat o'zinikida */
export const worksAt = (actor: Actor, storeId: number) =>
  isManager(actor) || (actor.role === "seller" && actor.storeId === storeId);
