/**
 * Qoldiq bilan ishlaydigan yagona joy.
 *
 * Buyurtma tushganda tovar band qilinadi (reserved), topshirilganda partiyalardan
 * chiqariladi (on_hand kamayadi), bekor bo'lsa band bo'shaydi. Har funksiya
 * tranzaksiya ichida chaqiriladi va qatorlarni variant raqami tartibida qulflaydi,
 * shunda ikki buyurtma bir vaqtda kelsa ham bir-birini kutib qolmaydi.
 */
import { and, asc, eq, gt, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { products, productVariants, receipts, stock, stockBatches, stockMovements } from "@/db/schema";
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

/** Qo'lda tuzatish. Band qilingan sondan kamaytirib bo'lmaydi */
export async function setOnHand(
  tx: Tx,
  input: { storeId: number; variantId: number; onHand: number; staffId: number; note: string },
) {
  const { storeId, variantId, onHand } = input;
  if (!Number.isSafeInteger(onHand) || onHand < 0) throw new UserError("Soni noto'g'ri");
  if (!input.note.trim()) throw new UserError("Tuzatish sababini yozing");
  await tx.insert(stock).values({ storeId, variantId }).onConflictDoNothing();
  const [row] = await tx.select().from(stock).where(stockRow(storeId, variantId)).for("update");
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
    storeId, variantId, delta, reason: "manual", staffId: input.staffId, note: input.note.trim(),
  });
}
