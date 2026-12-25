import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import { db, type Tx } from "@/db";
import { bonusEntries, orderItems, orders, productQuestions, products, productVariants, reviews } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { isManager, need, type Actor } from "./actor";
import { getBonusRules, giveBonus } from "./bonus";
import { ownItems } from "./exchanges";
import { audit } from "./staff-auth";
import { saveImage } from "./storage";

export const getProductReviews = cache((productId: number) =>
  db
    .select()
    .from(reviews)
    .where(and(eq(reviews.productId, productId), eq(reviews.status, "published")))
    .orderBy(desc(reviews.createdAt), desc(reviews.id)),
);
export type Review = Awaited<ReturnType<typeof getProductReviews>>[number];

/** Bosh sahifa uchun: har tovardan bitta yuqori baholi sharh */
export async function getTopReviews(limit: number) {
  const rows = await db
    .selectDistinctOn([reviews.productId], { review: reviews, name: products.name, slug: products.slug })
    .from(reviews)
    .innerJoin(products, eq(products.id, reviews.productId))
    .where(and(eq(reviews.status, "published"), eq(products.status, "active"), sql`${reviews.rating} >= 4 and ${reviews.text} <> ''`))
    .orderBy(reviews.productId, desc(reviews.rating), desc(reviews.createdAt));
  return rows.sort((a, b) => Number(b.review.createdAt) - Number(a.review.createdAt)).slice(0, limit);
}

export const REVIEW_PHOTOS = 5;
const mark = z.number().int().min(1).max(5).nullable().default(null);
export const reviewSchema = z.object({
  rating: z.number({ error: "Nechta yulduz qo'yasiz?" }).int().min(1, "Nechta yulduz qo'yasiz?").max(5),
  fit: z.enum(["small", "true", "large"]).nullable(),
  /** Yulduzdan boshqasi ixtiyoriy */
  text: z.string().trim().max(1000).default(""),
  quality: mark, comfort: mark, likePhoto: mark,
  recommend: z.boolean().nullable().default(null),
  height: z.number({ error: "Bo'yni santimetrda yozing" }).int().min(40, "Bo'yni santimetrda yozing").max(220, "Bo'yni santimetrda yozing").nullable().default(null),
  weight: z.number({ error: "Vaznni kilogrammda yozing" }).int().min(2, "Vaznni kilogrammda yozing").max(250, "Vaznni kilogrammda yozing").nullable().default(null),
  childAge: z.number({ error: "Yoshini raqam bilan yozing" }).int().min(0).max(17, "Bolaning yoshi 17 dan oshmasin").nullable().default(null),
});

/** Topshirilgan buyurtmadagi, hali sharh yozilmagan tovarlar */
export const reviewableItems = (token: string) =>
  db
    .select({ item: orderItems, productId: productVariants.productId, customerName: orders.customerName })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(productVariants, eq(productVariants.id, orderItems.variantId))
    .leftJoin(reviews, eq(reviews.orderItemId, orderItems.id))
    .where(and(eq(orders.token, token), eq(orders.status, "delivered"), ownItems, sql`${reviews.id} is null`))
    .orderBy(orderItems.id);

export async function writeReview(token: string, orderItemId: number, raw: z.input<typeof reviewSchema>, files: File[] = []) {
  const input = reviewSchema.parse(raw);
  const found = (await reviewableItems(token)).find((r) => r.item.id === orderItemId);
  if (!found) throw new UserError("Bu tovarga sharh yozib bo'lmaydi yoki sharh yozilgan");
  if (files.length > REVIEW_PHOTOS) throw new UserError("Ko'pi bilan 5 ta surat qo'shsa bo'ladi");
  const photos = await Promise.all(files.map(saveImage));
  const added = await db
    .insert(reviews)
    .values({
      ...input, photos, productId: found.productId, orderItemId, customerName: found.customerName.split(" ")[0]!, sizeLabel: found.item.variantLabel,
    })
    .onConflictDoNothing({ target: reviews.orderItemId })
    .returning({ id: reviews.id });
  if (!added.length) throw new UserError("Bu tovarga sharh yozilgan");
}

export async function moderateReview(actor: Actor, id: number, status: "published" | "hidden", reply: string) {
  need(actor, "murojaatlar");
  await db.transaction(async (tx) => {
    const [review] = await tx.update(reviews).set({ status, reply: reply.slice(0, 1000) || null, handledBy: actor.id }).where(eq(reviews.id, id)).returning();
    if (!review) throw new UserError("Sharh topilmadi");
    await audit(tx, actor.id, "review_moderated", "reviews", id, { status });
    if (status === "published" && review.photos.length && review.orderItemId) await thankForPhotos(tx, review.orderItemId, actor);
  });
}

/** Suratli sharh saytga chiqqanda bonus, bahosi qanday bo'lsa ham. Har buyurtma qatoriga bir marta */
async function thankForPhotos(tx: Tx, orderItemId: number, actor: Actor) {
  const rules = await getBonusRules(tx);
  if (!rules.on || !rules.review) return;
  const [order] = await tx.select({ id: orders.id, customerId: orders.customerId }).from(orders).innerJoin(orderItems, eq(orderItems.orderId, orders.id)).where(eq(orderItems.id, orderItemId));
  if (!order?.customerId) return;
  const note = `sharh-${orderItemId}`;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${note}))`);
  const [given] = await tx.select({ id: bonusEntries.id }).from(bonusEntries).where(and(eq(bonusEntries.kind, "review"), eq(bonusEntries.note, note)));
  if (!given) await giveBonus(tx, "review", rules.review, { customerId: order.customerId, orderId: order.id, staffId: actor.id, note });
}

/** "Foydali bo'ldi". Kim bosgani saqlanmaydi, takrorini chaqirgan joy to'xtatadi */
export const markHelpful = (id: number) => db.update(reviews).set({ helpful: sql`${reviews.helpful} + 1` }).where(and(eq(reviews.id, id), eq(reviews.status, "published")));

// ---------------------------------------------------------------- Savollar

export const getPublicQuestions = (productId: number) =>
  db
    .select({ id: productQuestions.id, question: productQuestions.question, answer: productQuestions.answer })
    .from(productQuestions)
    .where(and(eq(productQuestions.productId, productId), eq(productQuestions.isPublic, true), isNotNull(productQuestions.answer)))
    .orderBy(desc(productQuestions.answeredAt))
    .limit(10);

export async function answerQuestion(actor: Actor, id: number, answer: string, isPublic: boolean) {
  need(actor, "murojaatlar");
  if (answer.length < 2) throw new UserError("Javobni yozing");
  const changed = await db
    .update(productQuestions)
    .set({ answer: answer.slice(0, 2000), isPublic, answeredBy: actor.id, answeredAt: sql`now()` })
    .where(eq(productQuestions.id, id))
    .returning({ id: productQuestions.id });
  if (!changed.length) throw new UserError("Savol topilmadi");
  await audit(db, actor.id, "question_answered", "product_questions", id, { isPublic });
}
