import { and, asc, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { products, productVariants, staff, stock, stores, transferItems, transfers } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { isManager, worksAt, need, type Actor } from "./actor";
import { audit } from "./staff-auth";
import { receiveTransfer, sendStock, type Line } from "./stock";
import { variantLabel, variantName } from "./variants";

const fromStore = alias(stores, "from_store");
const toStore = alias(stores, "to_store");
const sender = alias(staff, "sender");
const receiver = alias(staff, "receiver");

/** Kuryer do'kon tovari bilan ishlamaydi */
export function requireStoreWork(actor: Actor) {
  need(actor, "qoldiq");
}

/** Har do'konda sotuvga bo'sh turgan tovarlar: jo'natish oynasi shundan tanlaydi */
export async function listFreeStock(actor: Actor) {
  const rows = await db
    .select({
      storeId: stock.storeId, variantId: productVariants.id, product: products.name, label: variantLabel,
      free: sql<number>`${stock.onHand} - ${stock.reserved}`,
    })
    .from(stock)
    .innerJoin(productVariants, eq(productVariants.id, stock.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(gt(stock.onHand, stock.reserved), isManager(actor) ? undefined : eq(stock.storeId, actor.storeId ?? 0)))
    .orderBy(asc(products.name), asc(productVariants.sort), asc(productVariants.id));
  return rows.map(({ product, label, ...r }) => ({ ...r, name: variantName(product, label) }));
}

export async function createTransfer(
  actor: Actor, input: { fromStoreId: number; toStoreId: number; note: string; lines: Line[] },
) {
  requireStoreWork(actor);
  if (!worksAt(actor, input.fromStoreId)) throw new UserError("Faqat o'z do'koningizdan jo'natasiz");
  if (input.fromStoreId === input.toStoreId) throw new UserError("Boshqa-boshqa do'kon tanlang");
  const merged = new Map<number, number>();
  for (const l of input.lines) merged.set(l.variantId, (merged.get(l.variantId) ?? 0) + l.qty);
  if (!merged.size) throw new UserError("Tovarni tanlang");
  return db.transaction(async (tx) => {
    const active = await tx
      .select({ id: stores.id })
      .from(stores)
      .where(and(inArray(stores.id, [input.fromStoreId, input.toStoreId]), eq(stores.isActive, true)));
    if (active.length !== 2) throw new UserError("Do'kon topilmadi");
    const [transfer] = await tx
      .insert(transfers)
      .values({ fromStoreId: input.fromStoreId, toStoreId: input.toStoreId, sentBy: actor.id, note: input.note.trim().slice(0, 300) })
      .returning({ id: transfers.id });
    await sendStock(tx, {
      transferId: transfer!.id, storeId: input.fromStoreId, staffId: actor.id,
      lines: [...merged].map(([variantId, qty]) => ({ variantId, qty })),
    });
    await audit(tx, actor.id, "transfer_sent", "transfer", transfer!.id, { count: [...merged.values()].reduce((a, n) => a + n, 0) });
    return transfer!.id;
  });
}

/** Kelgan son yozib qabul qilinadi. Farq bo'lsa, kam kelgan sonni qaytaradi */
export async function acceptTransfer(actor: Actor, transferId: number, received: Line[]) {
  requireStoreWork(actor);
  return db.transaction(async (tx) => {
    const [transfer] = await tx.select().from(transfers).where(eq(transfers.id, transferId)).for("update");
    if (!transfer || !worksAt(actor, transfer.toStoreId)) throw new UserError("Ko'chirish topilmadi");
    if (transfer.status !== "sent") throw new UserError("Bu ko'chirish allaqachon yopilgan");
    const items = await tx.select().from(transferItems).where(eq(transferItems.transferId, transferId)).orderBy(asc(transferItems.id));
    const left = new Map(received.map((l) => [l.variantId, l.qty]));
    const parts = [];
    for (const item of items) {
      const came = left.get(item.variantId);
      if (came === undefined || !Number.isSafeInteger(came) || came < 0) throw new UserError("Har tovardan nechta kelganini yozing");
      const qty = Math.min(came, item.sentQty);
      left.set(item.variantId, came - qty);
      await tx.update(transferItems).set({ receivedQty: qty }).where(eq(transferItems.id, item.id));
      parts.push({ batchId: item.batchId, variantId: item.variantId, qty });
    }
    if ([...left.values()].some((extra) => extra > 0)) {
      throw new UserError("Jo'natilganidan ko'p yozildi. Ortiqchasi bo'lsa, jo'natgan do'kon yangi ko'chirish ochsin");
    }
    await receiveTransfer(tx, { transferId, storeId: transfer.toStoreId, staffId: actor.id, parts });
    await tx.update(transfers).set({ status: "received", receivedBy: actor.id, receivedAt: new Date() }).where(eq(transfers.id, transferId));
    const missing = items.reduce((sum, i) => sum + i.sentQty, 0) - parts.reduce((sum, p) => sum + p.qty, 0);
    await audit(tx, actor.id, "transfer_received", "transfer", transferId, { count: parts.reduce((sum, p) => sum + p.qty, 0) });
    if (missing) await audit(tx, actor.id, "transfer_missing", "transfer", transferId, { missing });
    return missing;
  });
}

/** Jo'natma yetib bormadi yoki xato ochildi: hammasi jo'natgan do'konga qaytadi */
export async function cancelTransfer(actor: Actor, transferId: number) {
  requireStoreWork(actor);
  await db.transaction(async (tx) => {
    const [transfer] = await tx.select().from(transfers).where(eq(transfers.id, transferId)).for("update");
    if (!transfer || !worksAt(actor, transfer.fromStoreId)) throw new UserError("Ko'chirish topilmadi");
    if (transfer.status !== "sent") throw new UserError("Bu ko'chirish allaqachon yopilgan");
    const items = await tx.select().from(transferItems).where(eq(transferItems.transferId, transferId));
    await receiveTransfer(tx, {
      transferId, storeId: transfer.fromStoreId, staffId: actor.id,
      parts: items.map((i) => ({ batchId: i.batchId, variantId: i.variantId, qty: i.sentQty })),
    });
    await tx.update(transfers).set({ status: "cancelled", receivedAt: new Date() }).where(eq(transfers.id, transferId));
    await audit(tx, actor.id, "transfer_cancelled", "transfer", transferId);
  });
}

export async function listTransfers(actor: Actor) {
  const rows = await db
    .select({ transfer: transfers, from: fromStore.name, to: toStore.name, sender: sender.fullName, receiver: receiver.fullName })
    .from(transfers)
    .innerJoin(fromStore, eq(fromStore.id, transfers.fromStoreId))
    .innerJoin(toStore, eq(toStore.id, transfers.toStoreId))
    .leftJoin(sender, eq(sender.id, transfers.sentBy))
    .leftJoin(receiver, eq(receiver.id, transfers.receivedBy))
    .where(isManager(actor) ? undefined : or(eq(transfers.fromStoreId, actor.storeId ?? 0), eq(transfers.toStoreId, actor.storeId ?? 0)))
    .orderBy(sql`${transfers.status} = 'sent' desc`, desc(transfers.id))
    .limit(100);
  if (!rows.length) return [];
  const items = await db
    .select({
      transferId: transferItems.transferId, variantId: productVariants.id, product: products.name, label: variantLabel,
      // Bitta tovar bir nechta partiyadan ketgan bo'lishi mumkin, xodimga bitta qator ko'rinadi
      sent: sql<number>`sum(${transferItems.sentQty})`.mapWith(Number),
      received: sql<number | null>`sum(${transferItems.receivedQty})`.mapWith((v) => (v === null ? null : Number(v))),
    })
    .from(transferItems)
    .innerJoin(productVariants, eq(productVariants.id, transferItems.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(inArray(transferItems.transferId, rows.map((r) => r.transfer.id)))
    .groupBy(transferItems.transferId, productVariants.id, products.name)
    .orderBy(asc(products.name), asc(productVariants.id));
  return rows.map((r) => ({
    ...r,
    canAccept: r.transfer.status === "sent" && worksAt(actor, r.transfer.toStoreId),
    canCancel: r.transfer.status === "sent" && worksAt(actor, r.transfer.fromStoreId),
    items: items
      .filter((i) => i.transferId === r.transfer.id)
      .map((i) => ({ variantId: i.variantId, name: variantName(i.product, i.label), sent: i.sent, received: i.received })),
  }));
}
