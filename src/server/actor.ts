import type { StaffRole } from "@/lib/format";
import { UserError } from "@/lib/errors";
import type { Lang } from "@/lib/i18n/core";
import { hasRight, type Right, type RightChanges } from "@/lib/rights";

/** Amalni bajarayotgan xodim */
export type Actor = { id: number; fullName: string; role: StaffRole; storeId: number | null; lang?: Lang; rights?: RightChanges };

export const isManager = (actor: Actor) => actor.role === "owner" || actor.role === "operator";

export const can = (actor: Actor, right: Right) => hasRight(actor, right);
/** Har o'zgartiradigan amal shundan boshlanadi */
export function need(actor: Actor, right: Right) {
  if (!can(actor, right)) throw new UserError("Bunga ruxsatingiz yo'q");
}

/** Shu do'kondagi tovar bilan ishlay oladimi: rahbariyat hammasida, do'kon xodimi faqat o'zinikida */
export const worksAt = (actor: Actor, storeId: number) =>
  isManager(actor) || (actor.role === "seller" && actor.storeId === storeId);
