/**
 * Qoldiq bilan ishlaydigan yagona joy.
 *
 * Buyurtma tushganda tovar band qilinadi (reserved), topshirilganda partiyalardan
 * chiqariladi (on_hand kamayadi), bekor bo'lsa band bo'shaydi. Har funksiya
 * tranzaksiya ichida chaqiriladi va qatorlarni variant raqami tartibida qulflaydi,
 * shunda ikki buyurtma bir vaqtda kelsa ham bir-birini kutib qolmaydi.
 */
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import {
  orderItemBatches, products, productVariants, receipts, stock, stockBatches, stockCountItems, stockCounts, stockMovements,
  transferItems, type movementReason,
} from "@/db/schema";
import { UserError } from "@/lib/errors";
import { lineTotal } from "@/lib/format";

export type Line = { variantId: number; qty: number };

const inLockOrder = <T extends Line>(lines: T[]) => [...lines].sort((a, b) => a.variantId - b.variantId);

function assertQty(qty: number) {
  if (!Number.isSafeInteger(qty) || qty <= 0) throw new UserError("Soni noto'g'ri");
}

const stockRow = (storeId: number, variantId: number) =>
  and(eq(stock.storeId, storeId), eq(stock.variantId, variantId));

async function addOnHand(tx: Tx, storeId: number, variantId: number, qty: number) {
  await tx
    .insert(stock)
    .values({ storeId, variantId, onHand: qty })
    .onConflictDoUpdate({ target: [stock.storeId, stock.variantId], set: { onHand: sql`${stock.onHand} + ${qty}` } });
}

/** Kirim: har qator alohida partiya bo'ladi, eski partiyalar narxi o'zgarmaydi */
export async function receiveStock(
  tx: Tx,
  input: {
    storeId: number;
    supplierId?: number | null;
    staffId: number | null;
    note?: string;
    receivedOn?: string;
    lines: (Line & { unitCost: number; expiresOn?: string | null })[];
  },
) {
  if (!input.lines.length) throw new UserError("Kirimda tovar yo'q");
  const [receipt] = await tx
    .insert(receipts)
    .values({
      storeId: input.storeId,
      supplierId: input.supplierId ?? null,
      staffId: input.staffId,
      note: input.note ?? "",
      receivedOn: input.receivedOn,
    })
    .returning({ id: receipts.id });
  for (const line of inLockOrder(input.lines)) {
    assertQty(line.qty);
    if (!Number.isSafeInteger(line.unitCost) || line.unitCost < 0) throw new UserError("Olingan narx noto'g'ri");
    await addOnHand(tx, input.storeId, line.variantId, line.qty);
    await tx.insert(stockBatches).values({
      storeId: input.storeId,
      variantId: line.variantId,
      receiptId: receipt!.id,
      qty: line.qty,
      qtyLeft: line.qty,
      unitCost: line.unitCost,
      expiresOn: line.expiresOn ?? null,
      // Oldingi sana bilan kiritilgan kirim navbatda ham oldin turadi
      receivedAt: input.receivedOn ? new Date(`${input.receivedOn}T12:00:00+05:00`) : undefined,
    });
    await tx.insert(stockMovements).values({
      storeId: input.storeId,
      variantId: line.variantId,
      delta: line.qty,
      reason: "receipt",
      refId: receipt!.id,
      staffId: input.staffId,
    });
  }
  return receipt!.id;
}

/** Yetmasa xato beradi va tranzaksiya to'liq qaytadi */
export async function reserveStock(tx: Tx, storeId: number, lines: Line[]) {
  for (const { variantId, qty } of inLockOrder(lines)) {
    assertQty(qty);
    const updated = await tx
      .update(stock)
      .set({ reserved: sql`${stock.reserved} + ${qty}` })
      .where(and(stockRow(storeId, variantId), sql`${stock.onHand} - ${stock.reserved} >= ${qty}`))
      .returning({ variantId: stock.variantId });
    if (!updated.length) throw new UserError("Bu do'konda tovar yetarli emas");
  }
}

export async function releaseStock(tx: Tx, storeId: number, lines: Line[]) {
  for (const { variantId, qty } of inLockOrder(lines)) {
    await tx
      .update(stock)
      .set({ reserved: sql`${stock.reserved} - ${qty}` })
      .where(stockRow(storeId, variantId));
  }
}

/** Avval kelgan partiyadan boshlab qty dona oladi */
async function takeFromBatches(tx: Tx, storeId: number, variantId: number, qty: number) {
  const batches = await tx
    .select({ id: stockBatches.id, qtyLeft: stockBatches.qtyLeft, unitCost: stockBatches.unitCost })
    .from(stockBatches)
    .where(and(eq(stockBatches.storeId, storeId), eq(stockBatches.variantId, variantId), gt(stockBatches.qtyLeft, 0)))
    .orderBy(asc(stockBatches.receivedAt), asc(stockBatches.id))
    .for("update");
  const taken: { batchId: number; qty: number; unitCost: number }[] = [];
  let need = qty;
  for (const batch of batches) {
    if (!need) break;
    const part = Math.min(need, batch.qtyLeft);
    await tx.update(stockBatches).set({ qtyLeft: batch.qtyLeft - part }).where(eq(stockBatches.id, batch.id));
    taken.push({ batchId: batch.id, qty: part, unitCost: batch.unitCost });
    need -= part;
  }
  if (need) throw new Error(`Partiyalar qoldiqqa mos emas: do'kon ${storeId}, variant ${variantId}`);
  return taken;
}

/** Band qilingan tovar mijozga topshirildi. Qaysi partiyadan ketgani va tannarxini qaytaradi */
export async function sellReserved(tx: Tx, storeId: number, line: Line, ref: { orderId: number; staffId: number | null }) {
  await tx
    .update(stock)
    .set({ onHand: sql`${stock.onHand} - ${line.qty}`, reserved: sql`${stock.reserved} - ${line.qty}` })
    .where(stockRow(storeId, line.variantId));
  const batches = await takeFromBatches(tx, storeId, line.variantId, line.qty);
  await tx.insert(stockMovements).values({
    storeId,
    variantId: line.variantId,
    delta: -line.qty,
    reason: "sale",
    refId: ref.orderId,
    staffId: ref.staffId,
  });
  const [product] = await tx
    .select({ unit: products.unit })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(productVariants.id, line.variantId));
  const costTotal = batches.reduce((sum, b) => sum + lineTotal(b.unitCost, b.qty, product!.unit), 0);
  return { batches, costTotal };
}

type Correction = {
  storeId: number; variantId: number; staffId: number; note: string;
  reason: Extract<(typeof movementReason.enumValues)[number], "manual" | "count">; refId?: number;
};

/** Qoldiqni haqiqiy songa keltiradi. Band qilingan sondan kamaytirib bo'lmaydi */
async function correct(tx: Tx, input: Correction, target: (onHand: number) => number) {
  const { storeId, variantId } = input;
  await tx.insert(stock).values({ storeId, variantId }).onConflictDoNothing();
  const [row] = await tx.select().from(stock).where(stockRow(storeId, variantId)).for("update");
  const onHand = target(row!.onHand);
  if (onHand < row!.reserved) {
    throw new UserError(`${row!.reserved} tasi buyurtmaga band. Avval buyurtmani bekor qiling yoki boshqa do'konga o'tkazing`);
  }
  const delta = onHand - row!.onHand;
  if (!delta) return;
  if (delta > 0) {
    const [last] = await tx
      .select({ unitCost: stockBatches.unitCost })
      .from(stockBatches)
      .where(eq(stockBatches.variantId, variantId))
      .orderBy(sql`${stockBatches.receivedAt} desc, ${stockBatches.id} desc`)
      .limit(1);
    if (!last) throw new UserError("Bu tovar hali kirim qilinmagan. Olingan narxi bilan kirim qiling");
    await tx.insert(stockBatches).values({ storeId, variantId, qty: delta, qtyLeft: delta, unitCost: last.unitCost });
  } else {
    await takeFromBatches(tx, storeId, variantId, -delta);
  }
  await tx.update(stock).set({ onHand }).where(stockRow(storeId, variantId));
  await tx.insert(stockMovements).values({
    storeId, variantId, delta, reason: input.reason, refId: input.refId, staffId: input.staffId, note: input.note.trim(),
  });
}

/** Egasi qo'lda tuzatadi */
export async function setOnHand(
  tx: Tx,
  input: { storeId: number; variantId: number; onHand: number; staffId: number; note: string },
) {
  if (!Number.isSafeInteger(input.onHand) || input.onHand < 0) throw new UserError("Soni noto'g'ri");
  if (!input.note.trim()) throw new UserError("Tuzatish sababini yozing");
  const [counting] = await tx
    .select({ id: stockCounts.id })
    .from(stockCountItems)
    .innerJoin(stockCounts, eq(stockCounts.id, stockCountItems.countId))
    .where(and(
      eq(stockCounts.storeId, input.storeId), eq(stockCountItems.variantId, input.variantId),
      inArray(stockCounts.status, ["counting", "submitted"]),
    ));
  // Aks holda bitta farq ham shu yerda, ham sanoq tasdiqlanganda yoziladi
  if (counting) throw new UserError(`Bu tovar № ${counting.id} sanoqda. Avval sanoqni tugating`);
  await correct(tx, { ...input, reason: "manual" }, () => input.onHand);
}

/** Sanoqdagi farq qo'shiladi: sanalgandan keyingi savdo o'z o'rnida qoladi */
export const applyCount = (
  tx: Tx, input: { storeId: number; variantId: number; delta: number; countId: number; staffId: number; note: string },
) => correct(tx, { ...input, reason: "count", refId: input.countId }, (onHand) => onHand + input.delta);

// ---------------------------------------------------------------- Do'konlararo ko'chirish

/** Tovar jo'natuvchi do'kon qoldig'idan chiqadi va qabul qilinmaguncha hech qayerda sotilmaydi */
export async function sendStock(tx: Tx, input: { transferId: number; storeId: number; staffId: number; lines: Line[] }) {
  const { transferId, storeId, staffId } = input;
  for (const { variantId, qty } of inLockOrder(input.lines)) {
    assertQty(qty);
    const updated = await tx
      .update(stock)
      .set({ onHand: sql`${stock.onHand} - ${qty}` })
      .where(and(stockRow(storeId, variantId), sql`${stock.onHand} - ${stock.reserved} >= ${qty}`))
      .returning({ variantId: stock.variantId });
    if (!updated.length) throw new UserError("Jo'natuvchi do'konda tovar yetarli emas yoki buyurtmaga band");
    const batches = await takeFromBatches(tx, storeId, variantId, qty);
    await tx.insert(transferItems).values(batches.map((b) => ({ transferId, variantId, batchId: b.batchId, sentQty: b.qty })));
    await tx.insert(stockMovements).values({ storeId, variantId, delta: -qty, reason: "transfer_out", refId: transferId, staffId });
  }
}

type BatchPart = { batchId: number; variantId: number; qty: number };

/**
 * Tovarni o'z partiyasiga qaytaradi. Boshqa do'konga kelgan bo'lsa, u yerda yangi
 * partiya ochiladi, lekin olingan narxi va navbatdagi o'rni saqlanadi.
 */
async function putBack(
  tx: Tx, storeId: number, parts: BatchPart[],
  movement: { reason: "transfer_in" | "return"; refId: number; staffId: number },
) {
  const byVariant = new Map<number, BatchPart[]>();
  for (const part of parts) if (part.qty > 0) byVariant.set(part.variantId, [...(byVariant.get(part.variantId) ?? []), part]);
  for (const [variantId, own] of [...byVariant].sort(([a], [b]) => a - b)) {
    const qty = own.reduce((sum, p) => sum + p.qty, 0);
    await addOnHand(tx, storeId, variantId, qty);
    for (const part of own) {
      const [source] = await tx.select().from(stockBatches).where(eq(stockBatches.id, part.batchId)).for("update");
      if (source!.storeId === storeId) {
        await tx.update(stockBatches).set({ qtyLeft: source!.qtyLeft + part.qty }).where(eq(stockBatches.id, source!.id));
      } else {
        await tx.insert(stockBatches).values({
          storeId, variantId, sourceBatchId: source!.id, qty: part.qty, qtyLeft: part.qty,
          unitCost: source!.unitCost, expiresOn: source!.expiresOn, receivedAt: source!.receivedAt,
        });
      }
    }
    await tx.insert(stockMovements).values({ storeId, variantId, delta: qty, ...movement });
  }
}

/** Jo'natma keldi yoki jo'natuvchiga qaytdi */
export const receiveTransfer = (
  tx: Tx, input: { transferId: number; storeId: number; staffId: number; parts: BatchPart[] },
) => putBack(tx, input.storeId, input.parts, { reason: "transfer_in", refId: input.transferId, staffId: input.staffId });

// ---------------------------------------------------------------- Mijozdan qaytgan tovar

/** Sotilgan tovar qaytdi. Sotuvga yaraydiganining olingan narxini qaytaradi, yaroqsizi qoldiqqa qo'shilmaydi */
export async function takeBackSold(
  tx: Tx,
  input: { storeId: number; orderId: number; orderItemId: number; variantId: number; qty: number; restock: boolean; staffId: number },
) {
  const sold = await tx
    .select({ row: orderItemBatches, unitCost: stockBatches.unitCost, unit: products.unit })
    .from(orderItemBatches)
    .innerJoin(stockBatches, eq(stockBatches.id, orderItemBatches.batchId))
    .innerJoin(productVariants, eq(productVariants.id, stockBatches.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(orderItemBatches.orderItemId, input.orderItemId))
    .orderBy(asc(orderItemBatches.batchId));
  const parts: BatchPart[] = [];
  let need = input.qty;
  let cost = 0;
  for (const { row, unitCost, unit } of sold) {
    const qty = Math.min(need, row.qty - row.returnedQty);
    if (!qty) continue;
    await tx
      .update(orderItemBatches)
      .set({ returnedQty: row.returnedQty + qty })
      .where(and(eq(orderItemBatches.orderItemId, row.orderItemId), eq(orderItemBatches.batchId, row.batchId)));
    parts.push({ batchId: row.batchId, variantId: input.variantId, qty });
    cost += lineTotal(unitCost, qty, unit);
    need -= qty;
  }
  if (need) throw new Error(`Qaytgan son sotilganidan ko'p: buyurtma qatori ${input.orderItemId}`);
  if (!input.restock) return 0;
  await putBack(tx, input.storeId, parts, { reason: "return", refId: input.orderId, staffId: input.staffId });
  return cost;
}
