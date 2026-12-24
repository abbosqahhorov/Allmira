import { randomInt } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, type Executor, type Tx } from "@/db";
import {
  adLinks, attributes, attributeValues, customers, deliveryZones, orderEvents, orderItemBatches, orderItems,
  orders, payments, productMedia, products, productVariants, staff, stock, stores, variantValues,
} from "@/db/schema";
import { UserError } from "@/lib/errors";
import {
  addDays, formatSom, lineTotal, normalizePhone, ORDER_STATUS, tashkentDay, type OrderStatus,
} from "@/lib/format";
import { bonusLimit, splitOffers } from "@/lib/offers";
import { isPlace, placeOf } from "@/lib/regions";
import { can, isManager, need, type Actor } from "./actor";
import { bonusBalance, earnBonus, getBonusRules, returnBonus, takeBonus } from "./bonus";
import { recordEvent, withinLimit } from "./limits";
import { currentPrice } from "./pricing";
import { findPromo } from "./promo";
import { releaseStock, reserveStock, sellReserved } from "./stock";

// ---------------------------------------------------------------- Savat

export const cartSchema = z
  .array(z.object({ variantId: z.number().int().positive(), qty: z.number().int().min(1).max(99) }))
  .max(50)
  .transform((lines) => {
    const merged = new Map<number, number>();
    for (const l of lines) merged.set(l.variantId, (merged.get(l.variantId) ?? 0) + l.qty);
    return [...merged].map(([variantId, qty]) => ({ variantId, qty }));
  });

export type CartLine = {
  variantId: number;
  qty: number;
  productName: string;
  href: string;
  label: string;
  image: string | null;
  price: number;
  regularPrice: number;
  lineTotal: number;
  /** Bitta do'konda bor eng ko'p son. Yetmasa buyurtma berib bo'lmaydi */
  available: number;
  availableByStore: Record<number, number>;
};

/** Narx, nom va qoldiqni bazadan oladi. Brauzerdan faqat variant raqami va soni keladi */
export async function quoteCart(input: z.input<typeof cartSchema>, ex: Executor = db): Promise<CartLine[]> {
  const lines = cartSchema.parse(input);
  if (!lines.length) return [];
  const ids = lines.map((l) => l.variantId);
  // Buyurtma paytida bitta tranzaksiya ichida ishlaydi, shuning uchun so'rovlar ketma-ket
  const variants = await ex
    .select({ variant: productVariants, product: products })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(inArray(productVariants.id, ids), eq(productVariants.isActive, true), eq(products.status, "active")));
  const values = await ex
    .select({
      variantId: variantValues.variantId,
      valueId: attributeValues.id,
      value: attributeValues.value,
      isVisual: attributes.isVisual,
    })
    .from(variantValues)
    .innerJoin(attributeValues, eq(attributeValues.id, variantValues.valueId))
    .innerJoin(attributes, eq(attributes.id, variantValues.attributeId))
    .where(inArray(variantValues.variantId, ids))
    .orderBy(sql`${attributes.isVisual} desc`, asc(attributes.id));
  const stockRows = await ex
    .select({ storeId: stock.storeId, variantId: stock.variantId, free: sql<number>`${stock.onHand} - ${stock.reserved}` })
    .from(stock)
    .innerJoin(stores, eq(stores.id, stock.storeId))
    .where(and(inArray(stock.variantId, ids), eq(stores.isActive, true)));
  const media = variants.length
    ? await ex
        .select()
        .from(productMedia)
        .where(and(inArray(productMedia.productId, variants.map((v) => v.product.id)), eq(productMedia.kind, "photo")))
        .orderBy(asc(productMedia.sort), asc(productMedia.id))
    : [];

  return lines.flatMap(({ variantId, qty }) => {
    const found = variants.find((v) => v.variant.id === variantId);
    if (!found) return [];
    const { variant, product } = found;
    const own = values.filter((v) => v.variantId === variantId);
    const visual = own.find((v) => v.isVisual);
    const photos = media.filter((m) => m.productId === product.id);
    const photo = photos.find((m) => m.valueId === (visual?.valueId ?? null)) ?? photos[0];
    const { price, regularPrice } = currentPrice(variant);
    const availableByStore = Object.fromEntries(
      stockRows.filter((s) => s.variantId === variantId).map((s) => [s.storeId, s.free]),
    );
    return {
      variantId,
      qty,
      productName: product.name,
      href: `/tovar/${product.slug}${visual ? `?rang=${visual.valueId}` : ""}`,
      label: own.map((v) => v.value).join(", "),
      image: photo?.path ?? null,
      price,
      regularPrice,
      lineTotal: lineTotal(price, qty, product.unit),
      available: Math.max(0, ...Object.values(availableByStore)),
      availableByStore,
    };
  });
}

// ---------------------------------------------------------------- Buyurtma berish

export const checkoutSchema = z
  .object({
    checkoutKey: z.uuid(),
    items: cartSchema,
    name: z.string().trim().min(1, "Ismingizni yozing").max(80),
    phone: z.string().transform((value, ctx) => {
      const phone = normalizePhone(value);
      if (!phone) ctx.addIssue({ code: "custom", message: "Raqamni to'liq yozing: +998 90 123 45 67" });
      return phone ?? z.NEVER;
    }),
    deliveryType: z.enum(["delivery", "pickup"]),
    zoneId: z.number().int().nullable(),
    address: z.string().trim().max(300),
    landmark: z.string().trim().max(200),
    /** Hudud bir nechta viloyat yoki tumanni qamrasa, xaridor tanlagani */
    region: z.string().max(60).default(""),
    district: z.string().max(60).default(""),
    deliveryDate: z.iso.date().nullable(),
    storeId: z.number().int().nullable(),
    paymentMethod: z.enum(["cash", "card"]),
    giftWrap: z.boolean(),
    comment: z.string().trim().max(1000),
    promoCode: z.string().trim().max(40).default(""),
    useBonus: z.boolean().default(false),
    /** Mijoz ekranda ko'rgan jami. Bazadagidan farq qilsa, avval mijozga ko'rsatiladi */
    expectedTotal: z.number().int(),
  })
  .superRefine((v, ctx) => {
    const need = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (v.deliveryType === "delivery") {
      if (!v.zoneId) need("zoneId", "Hududni tanlang");
      if (!v.address) need("address", "Manzilni yozing");
      if (!v.deliveryDate) need("deliveryDate", "Kunni tanlang");
    } else if (!v.storeId) need("storeId", "Do'konni tanlang");
  });

export const deliveryPrice = (zone: { price: number; freeFrom: number | null }, itemsTotal: number) =>
  zone.freeFrom !== null && itemsTotal >= zone.freeFrom ? 0 : zone.price;

/** Avval hammasi bor bitta do'kon, bo'lmasa har tovar o'zi bor do'kondan */
function allocate(cart: CartLine[], storeIds: number[]) {
  const has = (line: CartLine, storeId: number) => (line.availableByStore[storeId] ?? 0) >= line.qty;
  const single = storeIds.find((id) => cart.every((line) => has(line, id)));
  return cart.map((line) => {
    const storeId = single ?? storeIds.find((id) => has(line, id));
    if (!storeId) {
      throw new UserError(
        line.available > 0
          ? `“${line.productName}” (${line.label}) dan faqat ${line.available} ta qoldi`
          : `“${line.productName}” (${line.label}) tugab qoldi`,
      );
    }
    return { line, storeId };
  });
}

export async function placeOrder(
  raw: z.input<typeof checkoutSchema>,
  context: { ip: string; adCode?: string | null; source?: "site" | "app" | "phone"; /** Telefonda buyurtma olgan operator */ staffId?: number; /** Kabinetiga kirgan xaridor. Bonusni faqat u yoki operator sarflaydi */ customerId?: number | null },
) {
  const input = checkoutSchema.parse(raw);
  if (!input.items.length) throw new UserError("Savat bo'sh");

  const findExisting = async () => {
    const [row] = await db
      .select({ id: orders.id, token: orders.token })
      .from(orders)
      .where(eq(orders.checkoutKey, input.checkoutKey));
    return row;
  };
  const existing = await findExisting();
  if (existing) return { ...existing, isNew: false };

  const phoneKey = `order:phone:${input.phone}`;
  const ipKey = `order:ip:${context.ip}`;
  // Operator ketma-ket ko'p buyurtma yozadi, unga chegara yo'q
  const allowed: boolean[] = context.staffId ? [] : await Promise.all([
    withinLimit({ key: phoneKey, max: 5, minutes: 60 }),
    // Bitta mobil tarmoqda ko'p mijoz bitta IP bilan chiqadi, shuning uchun chegara kengroq
    withinLimit({ key: ipKey, max: 30, minutes: 60 }),
  ]);
  if (allowed.includes(false)) {
    throw new UserError("Ketma-ket juda ko'p buyurtma berildi. Bir soatdan keyin urining yoki bizga qo'ng'iroq qiling");
  }

  const created = await db.transaction(async (tx) => {
    const cart = await quoteCart(input.items, tx);
    if (cart.length !== input.items.length) throw new UserError("Savatdagi ba'zi tovarlar sotuvdan olindi. Savatni tekshiring");

    const activeStores = await tx.select({ id: stores.id }).from(stores).where(eq(stores.isActive, true)).orderBy(asc(stores.sort));
    let storeIds = activeStores.map((s) => s.id);
    if (input.deliveryType === "pickup") {
      storeIds = storeIds.filter((id) => id === input.storeId);
      if (!storeIds.length) throw new UserError("Bu do'kon hozir ishlamayapti");
    }
    const allocated = allocate(cart, storeIds);
    const mainStoreId = input.deliveryType === "pickup" ? input.storeId! : allocated[0]!.storeId;

    const itemsTotal = cart.reduce((sum, l) => sum + l.lineTotal, 0);
    let delivery = 0;
    let place = { region: "", district: "" };
    if (input.deliveryType === "delivery") {
      const [zone] = await tx
        .select()
        .from(deliveryZones)
        .where(and(eq(deliveryZones.id, input.zoneId!), eq(deliveryZones.isActive, true)));
      if (!zone) throw new UserError("Bu hududga hozir yetkazmaymiz");
      const today = tashkentDay();
      if (input.deliveryDate! < addDays(today, zone.daysMin) || input.deliveryDate! > addDays(today, zone.daysMax)) {
        throw new UserError("Yetkazish kunini qaytadan tanlang");
      }
      delivery = deliveryPrice(zone, itemsTotal);
      place = placeOf(zone, input);
      // Hududning o'zida viloyat yozilmagan bo'lsa ham, xaridor tanlagan bo'lishi shart
      if (!isPlace(place)) throw new UserError("Viloyat va tumanni tanlang");
    }

    const [customer] = await tx
      .insert(customers)
      .values({ phone: input.phone, name: input.name })
      .onConflictDoUpdate({
        target: customers.phone,
        set: { name: sql`case when ${customers.name} = '' then excluded.name else ${customers.name} end` },
      })
      .returning({ id: customers.id });

    // Promo-kod avval, bonus undan qolganiga: ikkalasi birga ham ishlaydi
    const found = input.promoCode ? await findPromo(tx, input.promoCode, cart, customer!.id, true) : null;
    const promoTotal = found?.discount ?? 0;
    let bonus = 0;
    if (input.useBonus) {
      if (!context.staffId && context.customerId !== customer!.id) throw new UserError("Bonus faqat kabinetingizga ulangan raqamga berilgan buyurtmada ishlaydi");
      bonus = bonusLimit(await getBonusRules(tx), itemsTotal - promoTotal, await bonusBalance(customer!.id, tx));
    }
    const total = itemsTotal - promoTotal - bonus + delivery;
    if (total !== input.expectedTotal) {
      throw new UserError(`Narx o'zgardi, yangi jami ${formatSom(total)}. Tekshirib, qaytadan tasdiqlang`);
    }
    const off = splitOffers(cart, found?.promo ?? null, promoTotal, bonus);

    const [ad] = context.adCode
      ? await tx.select({ id: adLinks.id }).from(adLinks).where(eq(adLinks.code, context.adCode))
      : [];

    const isDelivery = input.deliveryType === "delivery";
    const [order] = await tx
      .insert(orders)
      .values({
        checkoutKey: input.checkoutKey,
        source: context.source ?? "site",
        customerId: customer!.id,
        customerName: input.name,
        customerPhone: input.phone,
        deliveryType: input.deliveryType,
        zoneId: isDelivery ? input.zoneId : null,
        address: isDelivery ? input.address : "",
        landmark: isDelivery ? input.landmark : "",
        ...place,
        deliveryDate: isDelivery ? input.deliveryDate : null,
        storeId: mainStoreId,
        itemsTotal,
        deliveryPrice: delivery,
        promoId: found?.promo.id ?? null,
        promoDiscount: promoTotal,
        bonusUsed: bonus,
        total,
        paymentMethod: input.paymentMethod,
        giftWrap: input.giftWrap,
        comment: input.comment,
        adLinkId: ad?.id ?? null,
      })
      .returning({ id: orders.id, token: orders.token });

    await tx.insert(orderItems).values(
      allocated.map(({ line, storeId }, i) => ({
        orderId: order!.id,
        variantId: line.variantId,
        storeId,
        productName: line.productName,
        variantLabel: line.label,
        image: line.image,
        qty: line.qty,
        regularPrice: line.regularPrice,
        price: line.price,
        lineTotal: line.lineTotal,
        ...off[i]!,
      })),
    );
    if (await takeBonus(tx, "spend", bonus, { customerId: customer!.id, orderId: order!.id, staffId: context.staffId }) !== bonus) {
      throw new UserError("Bonusingiz o'zgardi. Tekshirib, qaytadan tasdiqlang");
    }
    await reserveItems(tx, allocated.map(({ line, storeId }) => ({ variantId: line.variantId, qty: line.qty, storeId })));
    await tx.insert(orderEvents).values({ orderId: order!.id, status: "new", staffId: context.staffId ?? null });
    await tx.insert(payments).values({ orderId: order!.id, method: input.paymentMethod, amount: total });
    return { ...order!, isNew: true };
  }).catch(async (error: unknown) => {
    // Bir xil savat aynan bir vaqtda ikki marta yuborilgan bo'lsa, birinchisini qaytaramiz
    const twin = await findExisting();
    if (twin) return { ...twin, isNew: false };
    throw error;
  });

  if (created.isNew && !context.staffId) await recordEvent(phoneKey, ipKey);
  return created;
}

type ItemLine = { variantId: number; qty: number; storeId: number };

/** Do'konlar raqami tartibida, har do'kon ichida variant tartibida: qulflash tartibi doim bir xil */
async function byStore(items: ItemLine[], run: (storeId: number, lines: ItemLine[]) => Promise<void>) {
  const storeIds = [...new Set(items.map((i) => i.storeId))].sort((a, b) => a - b);
  for (const id of storeIds) await run(id, items.filter((i) => i.storeId === id));
}
const reserveItems = (tx: Tx, items: ItemLine[]) => byStore(items, (id, lines) => reserveStock(tx, id, lines));
const releaseItems = (tx: Tx, items: ItemLine[]) => byStore(items, (id, lines) => releaseStock(tx, id, lines));

// ---------------------------------------------------------------- Holatlar

type OrderRow = typeof orders.$inferSelect;

/** Shu holatdan qaysi holatga o'tish mumkin */
export function nextStatuses(order: Pick<OrderRow, "status" | "deliveryType">): OrderStatus[] {
  switch (order.status) {
    case "new": return ["confirmed", "cancelled"];
    case "confirmed": return ["picked", "cancelled"];
    case "picked": return [order.deliveryType === "pickup" ? "ready" : "in_transit", "cancelled"];
    case "ready": return ["delivered", "cancelled"];
    case "in_transit": return ["delivered", "failed"];
    case "failed": return ["in_transit", "cancelled"];
    default: return [];
  }
}

export function canSeeOrder(actor: Actor, order: Pick<OrderRow, "storeId" | "courierId">) {
  if (isManager(actor)) return true;
  return actor.role === "seller" ? order.storeId === actor.storeId : order.courierId === actor.id;
}

export function canChangeStatus(actor: Actor, order: OrderRow, to: OrderStatus) {
  if (!canSeeOrder(actor, order) || !nextStatuses(order).includes(to)) return false;
  if (to === "cancelled") return can(actor, "buyurtma_bekor");
  if (isManager(actor)) return true;
  if (actor.role === "courier") return to === "delivered" || to === "failed";
  return to === "picked" || to === "ready" || (to === "delivered" && order.deliveryType === "pickup");
}

async function lockOrder(tx: Tx, orderId: number, actor: Actor) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
  if (!order || !canSeeOrder(actor, order)) throw new UserError("Buyurtma topilmadi");
  const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId)).orderBy(asc(orderItems.variantId));
  return { order, items };
}

export async function changeStatus(
  actor: Actor,
  orderId: number,
  to: OrderStatus,
  extra: { note?: string; pickupCode?: string; paidWith?: "cash" | "card" } = {},
) {
  const note = extra.note?.trim() ?? "";
  await db.transaction(async (tx) => {
    const { order, items } = await lockOrder(tx, orderId, actor);
    if (!canChangeStatus(actor, order, to)) {
      throw new UserError(`“${ORDER_STATUS[order.status]}” holatidan “${ORDER_STATUS[to]}”ga o'tkazib bo'lmaydi`);
    }
    const patch: Partial<OrderRow> = {};

    if ((to === "cancelled" || to === "failed") && !note) throw new UserError("Sababini yozing");
    if (to === "in_transit" && !order.courierId && !order.carrierName) {
      throw new UserError("Avval kuryer yoki yetkazish xizmatini tanlang");
    }
    if (to === "ready") patch.pickupCode = String(randomInt(1000, 10000));
    if (to === "cancelled") {
      // Tovar hali kuryerda: do'kon qabul qilgandan keyin bo'shaydi
      if (order.status === "failed") patch.returnPending = true;
      else await releaseItems(tx, items);
      await returnBonus(tx, order);
      await tx.update(payments).set({ status: "failed" }).where(and(eq(payments.orderId, orderId), eq(payments.status, "pending")));
    }
    if (to === "delivered") {
      if (order.deliveryType === "pickup" && extra.pickupCode?.trim() !== order.pickupCode) {
        throw new UserError("Olib ketish kodi to'g'ri kelmadi");
      }
      const sorted = [...items].sort((a, b) => a.storeId - b.storeId || a.variantId - b.variantId);
      for (const item of sorted) {
        const { batches, costTotal } = await sellReserved(tx, item.storeId, item, { orderId, staffId: actor.id });
        await tx.insert(orderItemBatches).values(batches.map((b) => ({ orderItemId: item.id, batchId: b.batchId, qty: b.qty })));
        await tx.update(orderItems).set({ costTotal }).where(eq(orderItems.id, item.id));
      }
      await tx
        .update(payments)
        // Operator belgilagan bo'lsa ham, naqd pul buyurtmani olib borgan kuryerda
        .set({ status: "paid", paidAt: new Date(), receivedBy: (order.deliveryType === "delivery" && order.courierId) || actor.id, ...(extra.paidWith && { method: extra.paidWith }) })
        .where(and(eq(payments.orderId, orderId), eq(payments.status, "pending")));
      if (extra.paidWith) patch.paymentMethod = extra.paidWith;
      await earnBonus(tx, order);
    }

    await tx.update(orders).set({ ...patch, status: to, statusAt: new Date() }).where(eq(orders.id, orderId));
    await tx.insert(orderEvents).values({ orderId, status: to, staffId: actor.id, note });
  });
}

/** Topshirilmagan buyurtma tovari do'konga qaytdi */
export async function acceptReturn(actor: Actor, orderId: number) {
  await db.transaction(async (tx) => {
    const { order, items } = await lockOrder(tx, orderId, actor);
    if (actor.role === "courier") throw new UserError("Qaytgan tovarni do'kon xodimi qabul qiladi");
    if (!order.returnPending) throw new UserError("Bu buyurtmada qaytadigan tovar yo'q");
    await releaseItems(tx, items);
    await tx.update(orders).set({ returnPending: false }).where(eq(orders.id, orderId));
    await tx.insert(orderEvents).values({
      orderId, status: order.status, staffId: actor.id, note: "Qaytgan tovar do'konda qabul qilindi",
    });
  });
}

export async function assignCourier(actor: Actor, orderId: number, courierId: number) {
  need(actor, "buyurtma_kuryer");
  await db.transaction(async (tx) => {
    const { order } = await lockOrder(tx, orderId, actor);
    if (order.deliveryType !== "delivery" || !["new", "confirmed", "picked", "failed"].includes(order.status)) {
      throw new UserError("Bu buyurtmaga hozir kuryer biriktirib bo'lmaydi");
    }
    const [courier] = await tx
      .select({ name: staff.fullName })
      .from(staff)
      .where(and(eq(staff.id, courierId), eq(staff.role, "courier"), eq(staff.isActive, true)));
    if (!courier) throw new UserError("Kuryer topilmadi");
    await tx.update(orders).set({ courierId }).where(eq(orders.id, orderId));
    await tx.insert(orderEvents).values({ orderId, status: order.status, staffId: actor.id, note: `Kuryer: ${courier.name}` });
  });
}

/** Buyurtmani boshqa do'kondan yig'ish. Yangi do'konda hammasi bo'lishi shart */
export async function moveToStore(actor: Actor, orderId: number, storeId: number) {
  need(actor, "buyurtma_kuryer");
  await db.transaction(async (tx) => {
    const { order, items } = await lockOrder(tx, orderId, actor);
    if (order.status !== "new" && order.status !== "confirmed") throw new UserError("Yig'ilgan buyurtma do'konini o'zgartirib bo'lmaydi");
    const [store] = await tx.select().from(stores).where(and(eq(stores.id, storeId), eq(stores.isActive, true)));
    if (!store) throw new UserError("Do'kon topilmadi");
    await releaseItems(tx, items);
    await reserveItems(tx, items.map((i) => ({ ...i, storeId })));
    await tx.update(orderItems).set({ storeId }).where(eq(orderItems.orderId, orderId));
    await tx.update(orders).set({ storeId }).where(eq(orders.id, orderId));
    await tx.insert(orderEvents).values({ orderId, status: order.status, staffId: actor.id, note: `Do'kon: ${store.name}` });
  });
}
