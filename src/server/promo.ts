import { desc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Executor, type Tx } from "@/db";
import { customers, orders, promoCodes } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { formatSom, tashkentDay } from "@/lib/format";
import { bonusFor, bonusLimit, promoDiscount } from "@/lib/offers";
import { need, type Actor } from "./actor";
import { bonusBalance, getBonusRules } from "./bonus";
import { changed, withChanges } from "./changes";
import type { CartLine } from "./orders";
import { isUniqueViolation } from "./products";
import { audit } from "./staff-auth";

export type Promo = typeof promoCodes.$inferSelect;
export const cleanCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "");
const used = sql<number>`(select count(*) from ${orders} o where o.promo_id = promo_codes.id and o.status <> 'cancelled')`.mapWith(Number);

/** Kod yaroqliligini tekshiradi. customerId bo'lmasa (raqam hali yozilmagan), mijozga bog'liq shartlar buyurtma ochilganda tekshiriladi */
export async function findPromo(ex: Executor, raw: string, lines: CartLine[], customerId: number | null, lock = false): Promise<{ promo: Promo; discount: number }> {
  const query = ex.select().from(promoCodes).where(eq(promoCodes.code, cleanCode(raw)));
  const [promo] = await (lock ? query.for("update") : query);
  const today = tashkentDay();
  if (!promo?.isActive || (promo.startsOn && promo.startsOn > today)) throw new UserError("Bunday promo-kod yo'q");
  if (promo.endsOn && promo.endsOn < today) throw new UserError("Promo-kod muddati tugagan");
  const itemsTotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  if (itemsTotal < promo.minTotal) throw new UserError(`Bu kod ${formatSom(promo.minTotal)}dan boshlab ishlaydi`);
  const [count] = await ex.select({
    all: sql<number>`count(*) filter (where ${orders.promoId} = ${promo.id})`.mapWith(Number),
    mine: sql<number>`count(*) filter (where ${orders.promoId} = ${promo.id} and ${orders.customerId} = ${customerId})`.mapWith(Number),
    orders: sql<number>`count(*) filter (where ${orders.customerId} = ${customerId})`.mapWith(Number),
  }).from(orders).where(ne(orders.status, "cancelled"));
  if (promo.totalLimit !== null && count!.all >= promo.totalLimit) throw new UserError("Bu promo-kod tugadi");
  if (promo.perCustomer !== null && count!.mine >= promo.perCustomer) throw new UserError("Siz bu promo-kodni ishlatib bo'lgansiz");
  if (promo.firstOnly && count!.orders > 0) throw new UserError("Bu kod faqat birinchi xarid uchun");
  const discount = promoDiscount(promo, lines);
  if (!discount) throw new UserError("Bu kod chegirmadagi tovarlarga ishlamaydi");
  return { promo, discount };
}

export type Offers = { code: string; promo: number; promoError: string; balance: number; bonus: number; earn: number; bonusOn: boolean };

/** Buyurtma oynasidagi hisob. bonus: hozir ko'pi bilan qancha ishlatsa bo'ladi */
export async function quoteOffers(lines: CartLine[], raw: { code: string; customerId: number | null }): Promise<Offers> {
  const rules = await getBonusRules(), code = cleanCode(raw.code);
  let promo = 0, promoError = "";
  if (code) {
    try { promo = (await findPromo(db, code, lines, raw.customerId)).discount; } catch (error) {
      if (!(error instanceof UserError)) throw error;
      promoError = error.message;
    }
  }
  const payable = lines.reduce((sum, l) => sum + l.lineTotal, 0) - promo;
  const balance = raw.customerId ? await bonusBalance(raw.customerId) : 0;
  return { code: promo ? code : "", promo, promoError, balance, bonus: bonusLimit(rules, payable, balance), earn: bonusFor(rules, payable), bonusOn: rules.on };
}

export const customerByPhone = async (phone: string) =>
  (await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone)))[0]?.id ?? null;

// ---------------------------------------------------------------- Boshqaruv

export const listPromos = () => db.select({
  promo: promoCodes, used,
  discount: sql<number>`(select coalesce(sum(o.promo_discount), 0) from ${orders} o where o.promo_id = promo_codes.id and o.status = 'delivered')`.mapWith(Number),
  revenue: sql<number>`(select coalesce(sum(o.items_total - o.promo_discount - o.bonus_used), 0) from ${orders} o where o.promo_id = promo_codes.id and o.status = 'delivered')`.mapWith(Number),
}).from(promoCodes).orderBy(desc(promoCodes.isActive), desc(promoCodes.id));

const count = z.number({ error: "Sonni raqam bilan yozing" }).int().min(1).max(1_000_000).nullable();
const day = z.iso.date({ error: "Kunni tanlang" }).nullable();
const promoSchema = z.object({
  code: z.string().transform(cleanCode).pipe(z.string().regex(/^[A-Z0-9-]{3,30}$/, "Kod 3–30 ta lotin harfi yoki raqam bo'lsin")),
  kind: z.enum(["percent", "sum"]),
  value: z.number({ error: "Chegirmani raqam bilan yozing" }).int().min(1, "Chegirmani yozing").max(100_000_000),
  maxDiscount: z.number().int().min(1).nullable(), minTotal: z.number().int().min(0).max(1_000_000_000),
  startsOn: day, endsOn: day, totalLimit: count, perCustomer: count,
  firstOnly: z.boolean(), withSale: z.boolean(), isActive: z.boolean(), note: z.string().trim().max(200),
}).refine((v) => v.kind === "sum" || v.value <= 100, "Foiz 100 dan oshmasin")
  .refine((v) => !v.startsOn || !v.endsOn || v.startsOn <= v.endsOn, "Tugash kuni boshlanishidan oldin bo'lmasin")
  .transform((v) => ({ ...v, maxDiscount: v.kind === "percent" ? v.maxDiscount : null }));
export type PromoInput = z.input<typeof promoSchema>;

export async function savePromo(actor: Actor, id: number | null, raw: PromoInput) {
  need(actor, "promo");
  const values = promoSchema.parse(raw);
  try {
    await db.transaction(async (tx: Tx) => {
      const [before] = id ? await tx.select().from(promoCodes).where(eq(promoCodes.id, id)).for("update") : [];
      if (id && !before) throw new UserError("Bunday promo-kod yo'q");
      const [row] = id ? await tx.update(promoCodes).set(values).where(eq(promoCodes.id, id)).returning() : await tx.insert(promoCodes).values(values).returning();
      await audit(tx, actor.id, "promo_saved", "promo", row!.id, { name: values.code, ...withChanges(changed(before, values, {
        code: "Kod", kind: ["Turi", "word", { percent: "Foiz", sum: "So'm" }], value: "Chegirma", maxDiscount: ["Eng ko'pi", "som"], minTotal: ["Eng kam xarid", "som"], startsOn: "Boshlanishi", endsOn: "Tugashi",
        totalLimit: "Hammasi bo'lib necha marta", perCustomer: "Bir mijozga necha marta", firstOnly: "Faqat birinchi xarid", withSale: "Chegirmadagi tovarga ham", isActive: "Ishlaydi", note: "Izoh",
      })) });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("Bunday kod bor, boshqasini yozing");
    throw error;
  }
}
