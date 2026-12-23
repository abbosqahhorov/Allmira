import type { StaffRole } from "@/lib/format";

/** Amalni bajarayotgan xodim */
export type Actor = { id: number; fullName: string; role: StaffRole; storeId: number | null };

export const isManager = (actor: Actor) => actor.role === "owner" || actor.role === "operator";
