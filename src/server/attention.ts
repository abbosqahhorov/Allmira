import { and, count, eq, inArray, lt, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { inquiries, orders, productQuestions, products, productVariants, reviews, stock, stockCounts, stores, transferItems, transfers } from "@/db/schema";
import type { IconName } from "@/components/icon";
import { formatAgo, formatSom } from "@/lib/format";
import { canOpen } from "@/lib/rights";
import { countFailedSignIns } from "./activity";
import { can, isManager, type Actor } from "./actor";
import { isLate, visibleTo } from "./admin-orders";
import { backupProblem } from "./backup";
import { listCourierCash } from "./cash";
import { getClosing } from "./closed";
import { countRequested } from "./exchanges";
import { variantImage, variantLabel } from "./variants";

export type Attention = { icon: IconName; href: string; title: string; text: string; urgent?: boolean };

/** Shundan kam qolsa, "tugayapti" */
export const LOW_STOCK = 3;

/** Sotuvdagi har variant va uning hamma do'kondagi bo'sh qoldig'i */
export const stockLevels = () =>
  db
    .select({
      id: productVariants.id, productId: products.id, name: products.name, label: variantLabel, image: variantImage, barcode: productVariants.barcode,
      free: sql<number>`coalesce(sum(${stock.onHand} - ${stock.reserved}), 0)`.mapWith(Number),
      byStore: sql<Record<string, { onHand: number; reserved: number }>>`coalesce(jsonb_object_agg(${stock.storeId}, jsonb_build_object('onHand', ${stock.onHand}, 'reserved', ${stock.reserved})) filter (where ${stock.storeId} is not null), '{}')`,
      waiting: sql<number>`(select count(*) from ${inquiries} w where w.variant_id = product_variants.id and w.kind = 'restock' and w.handled_at is null)`.mapWith(Number),
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .leftJoin(stock, eq(stock.variantId, productVariants.id))
    .where(and(eq(products.status, "active"), eq(productVariants.isActive, true)))
    .groupBy(productVariants.id, products.id)
    .orderBy(products.name, productVariants.sort, productVariants.id);

const n = async (query: PromiseLike<{ n: number }[]>) => (await query)[0]?.n ?? 0;

/** Bosh oynadagi "E'tibor bering" va bildirishnomalar sahifasi */
export const getAttention = cache(async (actor: Actor): Promise<Attention[]> =>
  // Ocholmaydigan bo'limi haqida xabar ham kerak emas
  (await collect(actor)).filter((a) => canOpen(actor, a.href.replace("/boshqaruv", "").match(/^\/\w+/)?.[0] ?? "")));

async function collect(actor: Actor): Promise<Attention[]> {
  const list: Attention[] = [];
  const late = await db
    .select({ id: orders.id, at: orders.createdAt, name: orders.customerName })
    .from(orders).where(and(visibleTo(actor), isLate)).orderBy(orders.id).limit(5);
  for (const o of late) list.push({ icon: "clock", href: `/boshqaruv/buyurtmalar/${o.id}`, title: `№ ${o.id} kechikmoqda`, text: `${o.name}, ${formatAgo(o.at)}, tasdiqlanmagan`, urgent: true });

  const failed = await n(db.select({ n: count() }).from(orders).where(and(visibleTo(actor), eq(orders.status, "failed"))));
  if (failed) list.push({ icon: "truck", href: "/boshqaruv/buyurtmalar?holat=failed", title: `${failed} ta buyurtma topshirilmagan`, text: "Qayta yuborish yoki bekor qilish kerak", urgent: true });
  if (actor.role === "owner" && await getClosing()) list.push({ icon: "clock", href: "/boshqaruv/sozlamalar", title: "Sayt xaridorlarga yopiq", text: "Texnik ishlar yoqilgan, buyurtma tushmaydi", urgent: true });
  const backup = actor.role === "owner" ? await backupProblem() : null;
  if (backup) list.push({ icon: "box", href: "/boshqaruv/zaxira", title: "Zaxira nusxani tekshiring", text: backup, urgent: true });
  if (actor.role === "courier") return list;

  const back = await n(db.select({ n: count() }).from(orders).where(and(visibleTo(actor), eq(orders.returnPending, true))));
  if (back) list.push({ icon: "exchange", href: "/boshqaruv/buyurtmalar?holat=cancelled", title: `${back} ta tovar kuryerdan qaytmagan`, text: "Bekor qilingan buyurtma tovari do'konga kelishi kerak", urgent: true });

  const requested = await countRequested(actor);
  if (requested) list.push({ icon: "exchange", href: "/boshqaruv/almashtirish", title: `${requested} ta almashtirish so'rovi`, text: "Ko'rib chiqish kerak" });
  const incoming = await n(db.select({ n: count() }).from(transfers).where(and(
    eq(transfers.status, "sent"), lt(transfers.sentAt, sql`now() - interval '1 day'`), isManager(actor) ? undefined : eq(transfers.toStoreId, actor.storeId!),
  )));
  if (incoming) list.push({ icon: "list", href: "/boshqaruv/kochirish", title: `${incoming} ta ko'chirish yo'lda`, text: "Bir kundan beri qabul qilinmagan" });
  if (!isManager(actor)) return list;

  const [questions, pending, messages, counts, levels, cash, missing] = await Promise.all([
    n(db.select({ n: count() }).from(productQuestions).where(sql`${productQuestions.answer} is null`)),
    n(db.select({ n: count() }).from(reviews).where(eq(reviews.status, "pending"))),
    n(db.select({ n: count() }).from(inquiries).where(and(inArray(inquiries.kind, ["contact", "job"]), sql`${inquiries.handledAt} is null`))),
    db.select({ id: stockCounts.id, store: stores.name }).from(stockCounts).innerJoin(stores, eq(stores.id, stockCounts.storeId)).where(eq(stockCounts.status, "submitted")),
    stockLevels(),
    listCourierCash(),
    db.select({ id: transfers.id, n: sql<number>`sum(${transferItems.sentQty} - ${transferItems.receivedQty})`.mapWith(Number) })
      .from(transferItems).innerJoin(transfers, eq(transfers.id, transferItems.transferId))
      .where(and(eq(transfers.status, "received"), sql`${transfers.receivedAt} > now() - interval '7 days'`, sql`${transferItems.receivedQty} < ${transferItems.sentQty}`))
      .groupBy(transfers.id),
  ]);
  if (questions) list.push({ icon: "message", href: "/boshqaruv/murojaatlar?tur=savollar", title: `${questions} ta savol javobsiz`, text: "Xaridorlar javob kutmoqda" });
  if (pending) list.push({ icon: "heart", href: "/boshqaruv/murojaatlar?tur=sharhlar", title: `${pending} ta yangi sharh`, text: "Tekshirib, saytga chiqaring" });
  if (messages) list.push({ icon: "message", href: "/boshqaruv/murojaatlar?tur=xabarlar", title: `${messages} ta xabar`, text: "Aloqa va ish arizalari" });
  for (const m of missing) list.push({ icon: "list", href: "/boshqaruv/kochirish", title: `№ ${m.id} ko'chirishda farq bor`, text: `${m.n} ta kam kelgan`, urgent: true });
  if (can(actor, "sanoq_tasdiq")) for (const c of counts) list.push({ icon: "check", href: `/boshqaruv/sanoq/${c.id}`, title: "Sanoqni tasdiqlash kerak", text: c.store });
  const wrong = actor.role === "owner" ? await countFailedSignIns() : 0;
  if (wrong >= 5) list.push({ icon: "user", href: "/boshqaruv/tarix?bolim=kirishlar", title: `${wrong} marta xato parol bilan kirishga urinilgan`, text: "Oxirgi bir kun ichida. Xodimlardan so'rab ko'ring", urgent: true });
  const money = cash.reduce((sum, c) => sum + Math.max(0, c.owes), 0);
  if (money) list.push({ icon: "wallet", href: "/boshqaruv/kassa", title: "Kuryerlarda pul bor", text: `${formatSom(money)} hali topshirilmagan` });
  const out = levels.filter((v) => v.free <= 0).length, low = levels.filter((v) => v.free > 0 && v.free <= LOW_STOCK).length;
  if (out || low) list.push({ icon: "box", href: `/boshqaruv/qoldiq?tur=${out ? "yoq" : "kam"}`, title: `${out} ta razmer tugagan`, text: `Yana ${low} tasi tugayapti` });
  return list;
}
