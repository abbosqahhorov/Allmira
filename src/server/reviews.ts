import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/db";
import { orderItems, orders, productQuestions, products, productVariants, reviews } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { isManager, type Actor } from "./actor";
import { ownItems } from "./exchanges";
import { audit } from "./staff-auth";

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
    .where(and(eq(reviews.status, "published"), eq(products.status, "active"), sql`${reviews.rating} >= 4`))
    .orderBy(reviews.productId, desc(reviews.rating), desc(reviews.createdAt));
  return rows.sort((a, b) => Number(b.review.createdAt) - Number(a.review.createdAt)).slice(0, limit);
}

export const reviewSchema = z.object({
  rating: z.number({ error: "Nechta yulduz qo'yasiz?" }).int().min(1, "Nechta yulduz qo'yasiz?").max(5),
  fit: z.enum(["small", "true", "large"]).nullable(),
  text: z.string().trim().min(5, "Bir-ikki so'z yozing").max(1000),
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

export async function writeReview(token: string, orderItemId: number, raw: z.input<typeof reviewSchema>) {
  const input = reviewSchema.parse(raw);
  const found = (await reviewableItems(token)).find((r) => r.item.id === orderItemId);
  if (!found) throw new UserError("Bu tovarga sharh yozib bo'lmaydi yoki sharh yozilgan");
  const added = await db
    .insert(reviews)
    .values({
      ...input, productId: found.productId, orderItemId, customerName: found.customerName.split(" ")[0]!, sizeLabel: found.item.variantLabel,
    })
    .onConflictDoNothing({ target: reviews.orderItemId })
    .returning({ id: reviews.id });
  if (!added.length) throw new UserError("Bu tovarga sharh yozilgan");
}

export async function moderateReview(actor: Actor, id: number, status: "published" | "hidden", reply: string) {
  if (!isManager(actor)) throw new UserError("Buni egasi yoki operator qiladi");
  const changed = await db
    .update(reviews)
    .set({ status, reply: reply.slice(0, 1000) || null, handledBy: actor.id })
    .where(eq(reviews.id, id))
    .returning({ id: reviews.id });
  if (!changed.length) throw new UserError("Sharh topilmadi");
  await audit(db, actor.id, "review_moderated", "reviews", id, { status });
}

// ---------------------------------------------------------------- Savollar

export const getPublicQuestions = (productId: number) =>
  db
    .select({ id: productQuestions.id, question: productQuestions.question, answer: productQuestions.answer })
    .from(productQuestions)
    .where(and(eq(productQuestions.productId, productId), eq(productQuestions.isPublic, true), isNotNull(productQuestions.answer)))
    .orderBy(desc(productQuestions.answeredAt))
    .limit(10);

export async function answerQuestion(actor: Actor, id: number, answer: string, isPublic: boolean) {
  if (!isManager(actor)) throw new UserError("Buni egasi yoki operator qiladi");
  if (answer.length < 2) throw new UserError("Javobni yozing");
  const changed = await db
    .update(productQuestions)
    .set({ answer: answer.slice(0, 2000), isPublic, answeredBy: actor.id, answeredAt: sql`now()` })
    .where(eq(productQuestions.id, id))
    .returning({ id: productQuestions.id });
  if (!changed.length) throw new UserError("Savol topilmadi");
  await audit(db, actor.id, "question_answered", "product_questions", id, { isPublic });
}
