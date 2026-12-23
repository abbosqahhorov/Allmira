import { and, count, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { inquiries, productQuestions, products, productVariants, reviews, stock } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { normalizePhone } from "@/lib/format";
import { isManager, type Actor } from "./actor";
import { audit } from "./staff-auth";
import { variantImage, variantLabel } from "./variants";

const phone = z.string().transform((value, ctx) => {
  const result = normalizePhone(value);
  if (!result) ctx.addIssue({ code: "custom", message: "Raqamni to'liq yozing: +998 90 123 45 67" });
  return result ?? z.NEVER;
});
const name = z.string().trim().min(1, "Ismingizni yozing").max(80);
const message = z.string().trim().min(5, "Bir-ikki so'z yozing").max(2000);

const contactSchema = z.object({ name, phone, text: message });
const jobSchema = z.object({ name, phone, topic: z.string().trim().min(1, "Lavozimni tanlang").max(80), text: z.string().trim().max(2000) });
const questionSchema = z.object({ productId: z.number().int(), phone, question: message });
const restockSchema = z.object({ variantId: z.number().int(), phone });

export const sendContact = async (raw: z.input<typeof contactSchema>) =>
  db.insert(inquiries).values({ kind: "contact", ...contactSchema.parse(raw) });

export const applyForJob = async (raw: z.input<typeof jobSchema>) =>
  db.insert(inquiries).values({ kind: "job", ...jobSchema.parse(raw) });

export async function askQuestion(raw: z.input<typeof questionSchema>) {
  const input = questionSchema.parse(raw);
  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, input.productId), eq(products.status, "active")));
  if (!product) throw new UserError("Tovar topilmadi");
  await db.insert(productQuestions).values({ productId: product.id, customerPhone: input.phone, question: input.question });
}

/** "Razmerim kelsa, xabar bering" */
export async function askRestock(raw: z.input<typeof restockSchema>) {
  const input = restockSchema.parse(raw);
  const [variant] = await db.select({ id: productVariants.id }).from(productVariants).where(eq(productVariants.id, input.variantId));
  if (!variant) throw new UserError("Tovar topilmadi");
  await db.insert(inquiries).values({ kind: "restock", ...input }).onConflictDoNothing();
}

// ---------------------------------------------------------------- Boshqaruv

export async function markHandled(actor: Actor, id: number) {
  if (!isManager(actor)) throw new UserError("Buni egasi yoki operator qiladi");
  const changed = await db
    .update(inquiries)
    .set({ handledBy: actor.id, handledAt: sql`now()` })
    .where(and(eq(inquiries.id, id), isNull(inquiries.handledAt)))
    .returning({ id: inquiries.id });
  if (!changed.length) throw new UserError("Bu xabar yopilgan");
  await audit(db, actor.id, "inquiry_handled", "inquiries", id);
}

export type InquiryCounts = { questions: number; reviews: number; messages: number; restock: number };

export async function countInquiries(): Promise<InquiryCounts> {
  const [row] = await db
    .select({
      questions: sql<number>`(select count(*)::int from ${productQuestions} where ${productQuestions.answer} is null)`,
      reviews: sql<number>`(select count(*)::int from ${reviews} where ${reviews.status} = 'pending')`,
      messages: sql<number>`(count(*) filter (where ${inquiries.kind} <> 'restock'))::int`,
      restock: sql<number>`(count(*) filter (where ${inquiries.kind} = 'restock'))::int`,
    })
    .from(inquiries)
    .where(isNull(inquiries.handledAt));
  return row!;
}

const LIST = 100;

export const listQuestions = () =>
  db
    .select({ question: productQuestions, product: products.name, slug: products.slug })
    .from(productQuestions)
    .innerJoin(products, eq(products.id, productQuestions.productId))
    .orderBy(sql`${productQuestions.answer} is not null`, desc(productQuestions.id))
    .limit(LIST);

export const listReviews = () =>
  db
    .select({ review: reviews, product: products.name, slug: products.slug })
    .from(reviews)
    .innerJoin(products, eq(products.id, reviews.productId))
    .orderBy(sql`${reviews.status} <> 'pending'`, desc(reviews.id))
    .limit(LIST);

export const listMessages = () =>
  db
    .select()
    .from(inquiries)
    .where(ne(inquiries.kind, "restock"))
    .orderBy(sql`${inquiries.handledAt} is not null`, desc(inquiries.id))
    .limit(LIST);

/** Kelishini kutayotganlar, variant bo'yicha: ko'p so'ralgani oldinda */
export const listRestock = () =>
  db
    .select({
      variantId: productVariants.id,
      product: products.name,
      slug: products.slug,
      label: variantLabel,
      image: variantImage,
      free: sql<number>`coalesce((select sum(s.on_hand - s.reserved)::int from ${stock} s where s.variant_id = product_variants.id), 0)`,
      people: sql<{ id: number; phone: string; at: string }[]>`json_agg(json_build_object('id', ${inquiries.id}, 'phone', ${inquiries.phone}, 'at', ${inquiries.createdAt}) order by ${inquiries.id} desc)`,
    })
    .from(inquiries)
    .innerJoin(productVariants, eq(productVariants.id, inquiries.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(and(eq(inquiries.kind, "restock"), isNull(inquiries.handledAt)))
    .groupBy(productVariants.id, products.id)
    .orderBy(desc(count()), desc(sql`max(${inquiries.id})`))
    .limit(LIST);

export const totalInquiries = (c: InquiryCounts) => c.questions + c.reviews + c.messages + c.restock;
