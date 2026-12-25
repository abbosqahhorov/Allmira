/**
 * Allmira ma'lumotlar bazasi.
 *
 * Asosiy qoidalar:
 * - Pul so'mda, butun son.
 * - Qoldiq tovarga emas, variantga (razmer + rang) va do'konga yoziladi.
 * - Miqdor eng kichik birlikda: dona, gramm yoki santimetr (products.unit).
 * - stock.on_hand = shu do'kondagi partiyalar qoldig'i (stock_batches.qty_left) yig'indisi.
 * - Qoldiq faqat src/server/stock.ts orqali o'zgaradi, har o'zgarish stock_movements'ga tushadi.
 */
import type { CollectionRule, Place } from "../lib/home";
import { sql } from "drizzle-orm";
import type { Device } from "../lib/device";
import type { Lang } from "../lib/i18n/core";
import type { Measure, Measures, Models, View } from "../lib/product-details";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type { PhotoFeatures } from "../lib/photo-features";
import type { RightChanges } from "../lib/rights";

const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
const som = (name: string) => bigint(name, { mode: "number" });
const at = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => at("created_at").notNull().defaultNow();

// ---------------------------------------------------------------- Do'konlar va xodimlar

export const staffRole = pgEnum("staff_role", ["owner", "operator", "seller", "courier"]);

export const stores = pgTable("stores", {
  id: id(),
  name: text("name").notNull(),
  address: text("address").notNull().default(""),
  landmark: text("landmark").notNull().default(""),
  phone: text("phone").notNull().default(""),
  hours: text("hours").notNull().default(""),
  mapUrl: text("map_url").notNull().default(""),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const staff = pgTable("staff", {
  id: id(),
  login: text("login").notNull().unique(),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull().default(""),
  role: staffRole("role").notNull(),
  /** Do'kon xodimi faqat shu do'kon bilan ishlaydi */
  storeId: integer("store_id").references(() => stores.id),
  passwordHash: text("password_hash").notNull(),
  /** Egasining shaxsiy suhbati: kechki hisobot shu yerga boradi */
  telegramChatId: text("telegram_chat_id"),
  /** Boshqaruv shu tilda ochiladi */
  lang: text("lang").$type<Lang>().notNull().default("uz"),
  /** Lavozimidagidan farq qiladigan huquqlari (src/lib/rights.ts) */
  rights: jsonb("rights").$type<RightChanges>().notNull().default({}),
  isActive: boolean("is_active").notNull().default(true),
  /** O'chirilgan xodim ro'yxatda chiqmaydi, lekin qilgan ishlari tarixda uning nomi bilan qoladi */
  removedAt: at("removed_at"),
  createdAt: createdAt(),
}, (t) => [
  check("staff_seller_store", sql`${t.role} <> 'seller' or ${t.storeId} is not null`),
]);

export const staffSessions = pgTable("staff_sessions", {
  /** Cookie'dagi tokenning SHA-256 izi, tokenning o'zi saqlanmaydi */
  tokenHash: text("token_hash").primaryKey(),
  staffId: integer("staff_id").notNull().references(() => staff.id, { onDelete: "cascade" }),
  userAgent: text("user_agent").notNull().default(""),
  createdAt: createdAt(),
  expiresAt: at("expires_at").notNull(),
}, (t) => [index("staff_sessions_staff_idx").on(t.staffId)]);

/** Kirishdagi ikkinchi kod (Google Authenticator kabi ilova). isOn bo'lmaguncha sozlash tugamagan */
export const staffSecond = pgTable("staff_second", {
  staffId: integer("staff_id").primaryKey().references(() => staff.id, { onDelete: "cascade" }),
  secret: text("secret").notNull(),
  isOn: boolean("is_on").notNull().default(false),
  /** Oxirgi ishlatilgan kodning vaqt oralig'i: bitta kod ikki marta o'tmaydi */
  lastStep: integer("last_step").notNull().default(0),
  /** Telefon yo'qolganda ishlatiladigan bir martalik kodlarning izlari */
  spareHashes: text("spare_hashes").array().notNull().default(sql`'{}'`),
  createdAt: createdAt(),
}).enableRLS();

export type ChallengeKind = "code" | "telegram";
/** Qisqa muddatli bir martalik kalitlar. code: paroli to'g'ri, ikkinchi kodi kutilmoqda. telegram: egasi shaxsiy Telegram'ini ulamoqda */
export const staffChallenges = pgTable("staff_challenges", {
  tokenHash: text("token_hash").primaryKey(),
  kind: text("kind").$type<ChallengeKind>().notNull().default("code"),
  staffId: integer("staff_id").notNull().references(() => staff.id, { onDelete: "cascade" }),
  expiresAt: at("expires_at").notNull(),
}, (t) => [index("staff_challenges_staff_idx").on(t.staffId)]).enableRLS();

/** Kirish va buyurtma urinishlarini cheklash uchun hisob */
export const rateEvents = pgTable("rate_events", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  key: text("key").notNull(),
  createdAt: createdAt(),
}, (t) => [index("rate_events_key_idx").on(t.key, t.createdAt)]);

/**
 * Saytga tashriflar, kun bo'yicha. visitor har kuni almashadigan maxfiy son bilan olingan iz:
 * odamni tanib bo'lmaydi, ertasi kungi tashrifi bilan ham bog'lab bo'lmaydi. IP manzil saqlanmaydi.
 */
export const visits = pgTable("visits", {
  day: date("day").notNull(),
  visitor: text("visitor").notNull(),
  device: text("device").$type<Device>().notNull(),
  lang: text("lang").$type<Lang>().notNull(),
  source: text("source").notNull(),
  pages: integer("pages").notNull().default(1),
  /** Ko'rishdan buyurtmagacha: xaridorlar qaysi qadamda ketib qolishini ko'rsatadi */
  sawProduct: boolean("saw_product").notNull().default(false),
  carts: integer("carts").notNull().default(0),
  likes: integer("likes").notNull().default(0),
  sawCheckout: boolean("saw_checkout").notNull().default(false),
  orders: integer("orders").notNull().default(0),
  searches: integer("searches").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.day, t.visitor] })]);

/** Saytda qidirilgan so'zlar. missed: hech narsa topilmagan qidiruvlar */
export const searches = pgTable("searches", {
  day: date("day").notNull(),
  query: text("query").notNull(),
  times: integer("times").notNull().default(1),
  missed: integer("missed").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.day, t.query] })]);

/** Sahifalar necha marta ochilgani. page: "/katalog" kabi manzil, "tovar:12", "savatga:12" yoki "sevimli:12" */
export const pageViews = pgTable("page_views", {
  day: date("day").notNull(),
  page: text("page").notNull(),
  views: integer("views").notNull().default(1),
}, (t) => [primaryKey({ columns: [t.day, t.page] })]);

export const auditLog = pgTable("audit_log", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  staffId: integer("staff_id").references(() => staff.id),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  details: jsonb("details").notNull().default({}),
  createdAt: createdAt(),
}, (t) => [index("audit_log_entity_idx").on(t.entity, t.entityId), index("audit_log_time_idx").on(t.createdAt)]);

/** Tovar, bo'lim va sayt matnlari tarjimasi. Kalit o'zbekcha matnning o'zidan: matn o'zgarsa, eski tarjima chiqmay qoladi */
export const translations = pgTable("translations", {
  lang: text("lang").notNull(),
  key: text("key").notNull(),
  source: text("source").notNull(),
  text: text("text").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.lang, t.key] })]);

/** Qidiruvda bir xil hisoblanadigan so'zlar: "kofta, jemper, sviter". Tayyor ro'yxati src/lib/synonyms.ts da */
export const searchWords = pgTable("search_words", {
  id: id(),
  words: text("words").array().notNull(),
  createdAt: createdAt(),
}).enableRLS();

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

// ---------------------------------------------------------------- Kategoriya va xususiyatlar

export const returnPolicy = pgEnum("return_policy", ["exchange_and_refund", "exchange_only", "defect_only"]);

export const categories = pgTable("categories", {
  id: id(),
  parentId: integer("parent_id").references((): AnyPgColumn => categories.id),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  image: text("image"),
  /** Bo'lim sahifasida va Google'da chiqadigan matn */
  description: text("description").notNull().default(""),
  returnPolicy: returnPolicy("return_policy").notNull().default("exchange_and_refund"),
  returnDays: integer("return_days").notNull().default(14),
  /** Kosmetika kabi turlarda kirimda yaroqlilik sanasi so'raladi */
  tracksExpiry: boolean("tracks_expiry").notNull().default(false),
  /** Shu turdagi kiyimning qayerlari santimetrda yoziladi */
  measures: text("measures").array().$type<Measure[]>().notNull().default(sql`'{}'`),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
}, (t) => [index("categories_parent_idx").on(t.parentId)]);

export const attributeType = pgEnum("attribute_type", ["choice", "text", "number", "boolean"]);

/** Razmer, rang, mato, hajm va hokazo. Yangi tovar turi uchun dastur o'zgarmaydi. */
export const attributes = pgTable("attributes", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  type: attributeType("type").notNull().default("choice"),
  unit: text("unit").notNull().default(""),
  /** Har qiymati alohida suratga ega xususiyat, masalan rang */
  isVisual: boolean("is_visual").notNull().default(false),
});

export const attributeValues = pgTable("attribute_values", {
  id: id(),
  attributeId: integer("attribute_id").notNull().references(() => attributes.id),
  value: text("value").notNull(),
  swatch: text("swatch"),
  sort: integer("sort").notNull().default(0),
}, (t) => [
  unique("attribute_values_value_uq").on(t.attributeId, t.value),
  unique("attribute_values_pair_uq").on(t.attributeId, t.id),
]);

export const categoryAttributes = pgTable("category_attributes", {
  categoryId: integer("category_id").notNull().references(() => categories.id, { onDelete: "cascade" }),
  attributeId: integer("attribute_id").notNull().references(() => attributes.id),
  isVariant: boolean("is_variant").notNull().default(false),
  isFilter: boolean("is_filter").notNull().default(false),
  isRequired: boolean("is_required").notNull().default(false),
  sort: integer("sort").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.categoryId, t.attributeId] })]);

export const brands = pgTable("brands", {
  id: id(),
  name: text("name").notNull().unique(),
});

// ---------------------------------------------------------------- Tovarlar

export const productStatus = pgEnum("product_status", ["draft", "active", "hidden"]);
export const reviewFit = pgEnum("review_fit", ["small", "true", "large"]);
export const productUnit = pgEnum("product_unit", ["piece", "gram", "cm"]);

export const products = pgTable("products", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  categoryId: integer("category_id").notNull().references(() => categories.id),
  brandId: integer("brand_id").references(() => brands.id),
  unit: productUnit("unit").notNull().default("piece"),
  status: productStatus("status").notNull().default("draft"),
  /** Har razmerning o'lchami, santimetrda */
  measures: jsonb("measures").$type<Measures>().notNull().default({}),
  /** Suratdagi modelning bo'yi va kiygan razmeri, rang bo'yicha */
  models: jsonb("models").$type<Models>().notNull().default({}),
  /** Xodim bilgan maslahat: kichikroq yoki kattaroq keladi. Bo'sh bo'lsa, sharhlardan chiqadi */
  fit: reviewFit("fit"),
  createdAt: createdAt(),
  publishedAt: at("published_at"),
}, (t) => [index("products_category_idx").on(t.categoryId), index("products_status_idx").on(t.status)]);

export const productAttributes = pgTable("product_attributes", {
  id: id(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  attributeId: integer("attribute_id").notNull().references(() => attributes.id),
  valueId: integer("value_id"),
  valueText: text("value_text"),
}, (t) => [
  unique("product_attributes_uq").on(t.productId, t.attributeId, t.valueId).nullsNotDistinct(),
  foreignKey({ columns: [t.attributeId, t.valueId], foreignColumns: [attributeValues.attributeId, attributeValues.id] }),
  check("product_attributes_one", sql`(${t.valueId} is null) <> (${t.valueText} is null)`),
]);

export const productVariants = pgTable("product_variants", {
  id: id(),
  productId: integer("product_id").notNull().references(() => products.id),
  /** Yorliqdagi shtrix-kod. EasyPOS ulanganda tovarlar shu kod bilan topiladi */
  barcode: text("barcode").unique(),
  externalCode: text("external_code").unique(),
  /** Asosiy sotuv narxi: donasi, kilogrammi yoki metri uchun */
  price: som("price").notNull(),
  salePrice: som("sale_price"),
  saleFrom: at("sale_from"),
  saleUntil: at("sale_until"),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
}, (t) => [
  index("product_variants_product_idx").on(t.productId),
  check("product_variants_price", sql`${t.price} > 0`),
  check("product_variants_sale", sql`${t.salePrice} is null or (${t.salePrice} > 0 and ${t.salePrice} < ${t.price})`),
]);

export const variantValues = pgTable("variant_values", {
  variantId: integer("variant_id").notNull().references(() => productVariants.id, { onDelete: "cascade" }),
  attributeId: integer("attribute_id").notNull(),
  valueId: integer("value_id").notNull(),
}, (t) => [
  primaryKey({ columns: [t.variantId, t.attributeId] }),
  foreignKey({ columns: [t.attributeId, t.valueId], foreignColumns: [attributeValues.attributeId, attributeValues.id] }),
  index("variant_values_value_idx").on(t.valueId),
]);

export const mediaKind = pgEnum("media_kind", ["photo", "cutout", "video"]);

export const productMedia = pgTable("product_media", {
  id: id(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  /** Rang qiymati. Bo'sh bo'lsa, surat hamma variantga tegishli */
  valueId: integer("value_id").references(() => attributeValues.id),
  kind: mediaKind("kind").notNull().default("photo"),
  path: text("path").notNull(),
  /** Suratda nima ko'ringani: oldi, orqasi, mato (src/lib/product-details.ts). Saytdagi tartib shundan chiqadi */
  view: text("view").$type<View>(),
  /** Surat bo'yicha qidiruv uchun rangi va shakli (src/lib/photo-features.ts). Bo'sh bo'lsa, keyin hisoblanadi */
  features: jsonb("features").$type<PhotoFeatures>(),
  sort: integer("sort").notNull().default(0),
}, (t) => [index("product_media_product_idx").on(t.productId)]);

/** product_variants'dagi trigger to'ldiradi (0001_triggers.sql), qo'lda yozilmaydi */
export const priceHistory = pgTable("price_history", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  variantId: integer("variant_id").notNull().references(() => productVariants.id),
  oldPrice: som("old_price"),
  newPrice: som("new_price").notNull(),
  oldSalePrice: som("old_sale_price"),
  newSalePrice: som("new_sale_price"),
  saleFrom: at("sale_from"),
  saleUntil: at("sale_until"),
  staffId: integer("staff_id").references(() => staff.id),
  createdAt: createdAt(),
}, (t) => [index("price_history_variant_idx").on(t.variantId, t.createdAt)]);

// ---------------------------------------------------------------- Kirim va qoldiq

export const suppliers = pgTable("suppliers", {
  id: id(),
  name: text("name").notNull().unique(),
  phone: text("phone").notNull().default(""),
  note: text("note").notNull().default(""),
});

export const receipts = pgTable("receipts", {
  id: id(),
  storeId: integer("store_id").notNull().references(() => stores.id),
  supplierId: integer("supplier_id").references(() => suppliers.id),
  staffId: integer("staff_id").references(() => staff.id),
  receivedOn: date("received_on").notNull().default(sql`current_date`),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [index("receipts_store_idx").on(t.storeId, t.receivedOn)]);

/** Partiya. Sotuvda avval kelgan partiya avval sarflanadi, narxi o'zgarmaydi */
export const stockBatches = pgTable("stock_batches", {
  id: id(),
  storeId: integer("store_id").notNull().references(() => stores.id),
  variantId: integer("variant_id").notNull().references(() => productVariants.id),
  receiptId: integer("receipt_id").references(() => receipts.id),
  /** Ko'chirilgan partiya qaysi partiyadan ajralgan */
  sourceBatchId: integer("source_batch_id").references((): AnyPgColumn => stockBatches.id),
  qty: integer("qty").notNull(),
  qtyLeft: integer("qty_left").notNull(),
  unitCost: som("unit_cost").notNull(),
  expiresOn: date("expires_on"),
  /** Navbat tartibi: ko'chirilganda ham birinchi kirim vaqti saqlanadi */
  receivedAt: at("received_at").notNull().defaultNow(),
}, (t) => [
  index("stock_batches_fifo_idx").on(t.storeId, t.variantId, t.receivedAt, t.id).where(sql`${t.qtyLeft} > 0`),
  check("stock_batches_qty", sql`${t.qty} > 0 and ${t.qtyLeft} between 0 and ${t.qty}`),
  check("stock_batches_cost", sql`${t.unitCost} >= 0`),
]);

export const stock = pgTable("stock", {
  storeId: integer("store_id").notNull().references(() => stores.id),
  variantId: integer("variant_id").notNull().references(() => productVariants.id),
  onHand: integer("on_hand").notNull().default(0),
  /** Topshirilmagan buyurtmalar uchun band qilingan */
  reserved: integer("reserved").notNull().default(0),
}, (t) => [
  primaryKey({ columns: [t.storeId, t.variantId] }),
  index("stock_variant_idx").on(t.variantId),
  check("stock_not_oversold", sql`${t.reserved} >= 0 and ${t.onHand} >= ${t.reserved}`),
]);

export const movementReason = pgEnum("movement_reason", [
  "receipt", "sale", "return", "transfer_out", "transfer_in", "count", "manual",
]);

export const stockMovements = pgTable("stock_movements", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  storeId: integer("store_id").notNull().references(() => stores.id),
  variantId: integer("variant_id").notNull().references(() => productVariants.id),
  delta: integer("delta").notNull(),
  reason: movementReason("reason").notNull(),
  /** Sababga qarab kirim, buyurtma, ko'chirish yoki sanoq raqami */
  refId: integer("ref_id"),
  staffId: integer("staff_id").references(() => staff.id),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [
  index("stock_movements_variant_idx").on(t.variantId, t.createdAt),
  check("stock_movements_delta", sql`${t.delta} <> 0`),
]);

export const transferStatus = pgEnum("transfer_status", ["sent", "received", "cancelled"]);

export const transfers = pgTable("transfers", {
  id: id(),
  fromStoreId: integer("from_store_id").notNull().references(() => stores.id),
  toStoreId: integer("to_store_id").notNull().references(() => stores.id),
  status: transferStatus("status").notNull().default("sent"),
  sentBy: integer("sent_by").references(() => staff.id),
  receivedBy: integer("received_by").references(() => staff.id),
  sentAt: at("sent_at").notNull().defaultNow(),
  receivedAt: at("received_at"),
  note: text("note").notNull().default(""),
}, (t) => [check("transfers_stores", sql`${t.fromStoreId} <> ${t.toStoreId}`)]);

/** Har qator bitta partiyadan: olingan narx tovar bilan birga ko'chadi */
export const transferItems = pgTable("transfer_items", {
  id: id(),
  transferId: integer("transfer_id").notNull().references(() => transfers.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").notNull().references(() => productVariants.id),
  batchId: integer("batch_id").notNull().references(() => stockBatches.id),
  sentQty: integer("sent_qty").notNull(),
  receivedQty: integer("received_qty"),
}, (t) => [
  index("transfer_items_transfer_idx").on(t.transferId),
  check("transfer_items_qty", sql`${t.sentQty} > 0 and (${t.receivedQty} is null or ${t.receivedQty} >= 0)`),
]);

export const countStatus = pgEnum("count_status", ["counting", "submitted", "approved", "cancelled"]);

export const stockCounts = pgTable("stock_counts", {
  id: id(),
  storeId: integer("store_id").notNull().references(() => stores.id),
  categoryId: integer("category_id").references(() => categories.id),
  status: countStatus("status").notNull().default("counting"),
  startedBy: integer("started_by").references(() => staff.id),
  approvedBy: integer("approved_by").references(() => staff.id),
  createdAt: createdAt(),
  approvedAt: at("approved_at"),
}, (t) => [
  // Bir do'konda ikki sanoq ochiq bo'lsa, bitta farq ikki marta yozilib ketadi
  uniqueIndex("stock_counts_open_uq").on(t.storeId).where(sql`${t.status} in ('counting', 'submitted')`),
]);

export const stockCountItems = pgTable("stock_count_items", {
  countId: integer("count_id").notNull().references(() => stockCounts.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").notNull().references(() => productVariants.id),
  /** Javonda bo'lishi kerak bo'lgan son. Sanalgan son yozilgan paytda qayta olinadi */
  expected: integer("expected").notNull(),
  /** Bo'sh bo'lsa, hali sanalmagan */
  counted: integer("counted"),
  reason: text("reason").notNull().default(""),
}, (t) => [primaryKey({ columns: [t.countId, t.variantId] })]);

// ---------------------------------------------------------------- Mijozlar va reklama

export const customers = pgTable("customers", {
  id: id(),
  /** Doim +998XXXXXXXXX ko'rinishida */
  phone: text("phone").notNull().unique(),
  name: text("name").notNull().default(""),
  telegramId: text("telegram_id").unique(),
  /** Bot xabarlari shu tilda boradi */
  telegramLang: text("telegram_lang").$type<Lang>().notNull().default("uz"),
  /** Buyurtma xabarlarini o'chirib qo'ygan. Kirish kodi baribir keladi */
  telegramMuted: boolean("telegram_muted").notNull().default(false),
  /** Savatda qolgan tovarni eslatmaslikni so'ragan */
  cartMuted: boolean("cart_muted").notNull().default(false),
  staffNote: text("staff_note").notNull().default(""),
  createdAt: createdAt(),
});

/** Xaridorning kabinetga kirishi. Cookie'dagi tokenning izi saqlanadi */
export const customerSessions = pgTable("customer_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  /** Xaridor qaysi qurilmalardan kirganini kabinetida ko'radi */
  userAgent: text("user_agent").notNull().default(""),
  createdAt: createdAt(),
  expiresAt: at("expires_at").notNull(),
}, (t) => [index("customer_sessions_customer_idx").on(t.customerId)]);

/** Boshlangan kirish: havola ochilgan brauzer, uni botda ochgan odam va unga yuborilgan kod */
export const customerLogins = pgTable("customer_logins", {
  id: id(),
  browserHash: text("browser_hash").notNull().unique(),
  startCode: text("start_code").notNull().unique(),
  telegramId: text("telegram_id"),
  customerId: integer("customer_id").references(() => customers.id, { onDelete: "cascade" }),
  codeHash: text("code_hash"),
  attempts: integer("attempts").notNull().default(0),
  createdAt: createdAt(),
  expiresAt: at("expires_at").notNull(),
}, (t) => [index("customer_logins_telegram_idx").on(t.telegramId)]);

export const customerAddresses = pgTable("customer_addresses", {
  id: id(),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  city: text("city").notNull(),
  address: text("address").notNull(),
  landmark: text("landmark").notNull().default(""),
});

export const customerFavorites = pgTable("customer_favorites", {
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.customerId, t.productId] })]);

export const adLinks = pgTable("ad_links", {
  id: id(),
  /** Havoladagi kod: allmira manzili + ?r=kod */
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  channel: text("channel").notNull(),
  spend: som("spend").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
});

export const adVisits = pgTable("ad_visits", {
  adLinkId: integer("ad_link_id").notNull().references(() => adLinks.id, { onDelete: "cascade" }),
  /** Brauzerdagi tasodifiy belgi, shaxsga bog'lanmagan */
  visitorId: uuid("visitor_id").notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.adLinkId, t.visitorId] })]);

// ---------------------------------------------------------------- Buyurtmalar

export const deliveryZones = pgTable("delivery_zones", {
  id: id(),
  name: text("name").notNull().unique(),
  /** Viloyat va tuman (src/lib/regions.ts). Hudud bir nechtasini qamrasa, bo'sh turadi va xaridor tanlaydi */
  region: text("region").notNull().default(""),
  district: text("district").notNull().default(""),
  price: som("price").notNull(),
  /** Shu summadan boshlab bepul. Bo'sh bo'lsa, bepul yetkazish yo'q */
  freeFrom: som("free_from"),
  daysMin: integer("days_min").notNull().default(1),
  daysMax: integer("days_max").notNull().default(3),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
}, (t) => [check("delivery_zones_days", sql`${t.daysMin} >= 0 and ${t.daysMax} >= ${t.daysMin}`)]);

export type PromoKind = "percent" | "sum";
/** Kod doim katta harfda. Bekor qilingan buyurtma hisobga kirmaydi, kod yana ishlatiladi */
export const promoCodes = pgTable("promo_codes", {
  id: id(),
  code: text("code").notNull().unique(),
  kind: text("kind").$type<PromoKind>().notNull(),
  /** Foiz yoki so'm */
  value: som("value").notNull(),
  /** Foizli kodda chegirma shundan oshmaydi */
  maxDiscount: som("max_discount"),
  minTotal: som("min_total").notNull().default(0),
  startsOn: date("starts_on"),
  endsOn: date("ends_on"),
  totalLimit: integer("total_limit"),
  perCustomer: integer("per_customer"),
  firstOnly: boolean("first_only").notNull().default(false),
  /** Chegirmadagi tovarga ham ishlaydimi */
  withSale: boolean("with_sale").notNull().default(false),
  isActive: boolean("is_active").notNull().default(true),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [check("promo_codes_value", sql`${t.value} > 0 and (${t.kind} <> 'percent' or ${t.value} <= 100)`)]).enableRLS();

export const orderStatus = pgEnum("order_status", [
  "new", "confirmed", "picked", "in_transit", "ready", "delivered", "failed", "cancelled",
]);
export const deliveryType = pgEnum("delivery_type", ["delivery", "pickup"]);
export const orderSource = pgEnum("order_source", ["site", "app", "phone"]);
export const paymentMethod = pgEnum("payment_method", ["cash", "card", "click", "payme"]);

export const orders = pgTable("orders", {
  /** Mijozga ko'rinadigan raqam ham shu, 1001 dan boshlanadi */
  id: integer("id").primaryKey().generatedAlwaysAsIdentity({ startWith: 1001 }),
  /** Mijozning kuzatish havolasi. Raqamni taxmin qilib boshqa buyurtmani ochib bo'lmaydi */
  token: uuid("token").notNull().unique().defaultRandom(),
  /** Bitta savat ikki marta yuborilsa, ikkinchi buyurtma ochilmaydi */
  checkoutKey: uuid("checkout_key").notNull().unique(),
  source: orderSource("source").notNull().default("site"),
  status: orderStatus("status").notNull().default("new"),
  customerId: integer("customer_id").notNull().references(() => customers.id),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone").notNull(),
  deliveryType: deliveryType("delivery_type").notNull(),
  zoneId: integer("zone_id").references(() => deliveryZones.id),
  address: text("address").notNull().default(""),
  landmark: text("landmark").notNull().default(""),
  region: text("region").notNull().default(""),
  district: text("district").notNull().default(""),
  deliveryDate: date("delivery_date"),
  /** Buyurtma yig'iladigan yoki mijoz olib ketadigan do'kon */
  storeId: integer("store_id").notNull().references(() => stores.id),
  courierId: integer("courier_id").references(() => staff.id),
  carrierName: text("carrier_name").notNull().default(""),
  trackingNumber: text("tracking_number").notNull().default(""),
  pickupCode: text("pickup_code"),
  itemsTotal: som("items_total").notNull(),
  deliveryPrice: som("delivery_price").notNull(),
  promoId: integer("promo_id").references(() => promoCodes.id),
  promoDiscount: som("promo_discount").notNull().default(0),
  bonusUsed: som("bonus_used").notNull().default(0),
  total: som("total").notNull(),
  paymentMethod: paymentMethod("payment_method").notNull(),
  giftWrap: boolean("gift_wrap").notNull().default(false),
  comment: text("comment").notNull().default(""),
  /** Tovar kuryerda qolgan: do'kon qabul qilmaguncha qoldiq bo'shamaydi */
  returnPending: boolean("return_pending").notNull().default(false),
  adLinkId: integer("ad_link_id").references(() => adLinks.id),
  createdAt: createdAt(),
  statusAt: at("status_at").notNull().defaultNow(),
}, (t) => [
  index("orders_status_idx").on(t.status, t.statusAt),
  index("orders_customer_idx").on(t.customerId),
  index("orders_courier_idx").on(t.courierId, t.status),
  index("orders_created_idx").on(t.createdAt),
  index("orders_promo_idx").on(t.promoId),
  check("orders_total", sql`${t.total} = ${t.itemsTotal} - ${t.promoDiscount} - ${t.bonusUsed} + ${t.deliveryPrice}`),
  check("orders_discounts", sql`${t.promoDiscount} >= 0 and ${t.bonusUsed} >= 0 and ${t.promoDiscount} + ${t.bonusUsed} <= ${t.itemsTotal}`),
  check("orders_delivery", sql`${t.deliveryType} = 'pickup' or (${t.zoneId} is not null and ${t.address} <> '')`),
]);

export const orderItems = pgTable("order_items", {
  id: id(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").notNull().references(() => productVariants.id),
  /** Tovar qaysi do'kondan olinadi. Bitta buyurtma ikki do'kondan yig'ilishi mumkin */
  storeId: integer("store_id").notNull().references(() => stores.id),
  /** Buyurtma paytidagi nom va narx. Tovar keyin o'zgarsa ham shu qoladi */
  productName: text("product_name").notNull(),
  variantLabel: text("variant_label").notNull(),
  image: text("image"),
  qty: integer("qty").notNull(),
  regularPrice: som("regular_price").notNull(),
  price: som("price").notNull(),
  lineTotal: som("line_total").notNull(),
  /** Buyurtmadagi promo-kod va bonusning shu qatorga tushgan ulushi. Savdo = lineTotal - promoOff - bonusOff */
  promoOff: som("promo_off").notNull().default(0),
  bonusOff: som("bonus_off").notNull().default(0),
  /** Olingan narx yig'indisi, topshirilganda partiyalardan hisoblanadi */
  costTotal: som("cost_total"),
  /** Almashtirishda berilgan tovar. Bo'sh bo'lsa, buyurtmaning o'zidagi tovar */
  exchangeId: integer("exchange_id").references((): AnyPgColumn => exchanges.id),
}, (t) => [
  uniqueIndex("order_items_variant_uq").on(t.orderId, t.variantId).where(sql`${t.exchangeId} is null`),
  index("order_items_variant_idx").on(t.variantId),
  check("order_items_qty", sql`${t.qty} > 0`),
  check("order_items_off", sql`${t.promoOff} >= 0 and ${t.bonusOff} >= 0 and ${t.promoOff} + ${t.bonusOff} <= ${t.lineTotal}`),
]);

/** Sotilgan tovar qaysi partiyadan olingani. Qaytsa, o'sha partiyaga qo'shiladi */
export const orderItemBatches = pgTable("order_item_batches", {
  orderItemId: integer("order_item_id").notNull().references(() => orderItems.id, { onDelete: "cascade" }),
  batchId: integer("batch_id").notNull().references(() => stockBatches.id),
  qty: integer("qty").notNull(),
  returnedQty: integer("returned_qty").notNull().default(0),
}, (t) => [
  primaryKey({ columns: [t.orderItemId, t.batchId] }),
  check("order_item_batches_qty", sql`${t.qty} > 0 and ${t.returnedQty} between 0 and ${t.qty}`),
]);

export const orderEvents = pgTable("order_events", {
  id: id(),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  status: orderStatus("status").notNull(),
  staffId: integer("staff_id").references(() => staff.id),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)]);

export const paymentStatus = pgEnum("payment_status", ["pending", "paid", "failed", "refunded"]);

export const payments = pgTable("payments", {
  id: id(),
  orderId: integer("order_id").notNull().references(() => orders.id),
  method: paymentMethod("method").notNull(),
  /** Mijozga qaytarilgan pul manfiy yoziladi */
  amount: som("amount").notNull(),
  status: paymentStatus("status").notNull().default("pending"),
  /** Click yoki Payme tranzaksiya raqami. Karta raqami hech qayerda saqlanmaydi */
  providerRef: text("provider_ref"),
  receivedBy: integer("received_by").references(() => staff.id),
  createdAt: createdAt(),
  paidAt: at("paid_at"),
}, (t) => [
  index("payments_order_idx").on(t.orderId),
  index("payments_receiver_idx").on(t.receivedBy, t.paidAt),
  uniqueIndex("payments_provider_uq").on(t.method, t.providerRef),
]);

/** Kuryer olgan naqd pulni do'konga topshirgani */
export const cashHandovers = pgTable("cash_handovers", {
  id: id(),
  courierId: integer("courier_id").notNull().references(() => staff.id),
  storeId: integer("store_id").notNull().references(() => stores.id),
  expected: som("expected").notNull(),
  amount: som("amount").notNull(),
  acceptedBy: integer("accepted_by").notNull().references(() => staff.id),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [index("cash_handovers_courier_idx").on(t.courierId, t.createdAt)]);

// ---------------------------------------------------------------- Almashtirish va qaytarish

export const exchangeStatus = pgEnum("exchange_status", ["requested", "approved", "received", "completed", "rejected"]);

export const exchanges = pgTable("exchanges", {
  id: id(),
  orderId: integer("order_id").notNull().references(() => orders.id),
  status: exchangeStatus("status").notNull().default("requested"),
  /** Eski tovar qabul qilinadigan va yangisi beriladigan do'kon */
  storeId: integer("store_id").notNull().references(() => stores.id),
  /** Mijoz do'konga kelmaydi, tovarni kuryer almashtirib keladi */
  byCourier: boolean("by_courier").notNull().default(false),
  /** Musbat: mijoz qo'shib to'laydi. Manfiy: mijozga qaytariladi */
  priceDifference: som("price_difference").notNull().default(0),
  /** Pul bilan emas, bonus bo'lib qaytadigani */
  bonusBack: som("bonus_back").notNull().default(0),
  staffId: integer("staff_id").references(() => staff.id),
  /** Rad etish yoki bekor qilish sababi */
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
  completedAt: at("completed_at"),
}, (t) => [index("exchanges_order_idx").on(t.orderId)]);

export const exchangeItems = pgTable("exchange_items", {
  id: id(),
  exchangeId: integer("exchange_id").notNull().references(() => exchanges.id, { onDelete: "cascade" }),
  orderItemId: integer("order_item_id").notNull().references(() => orderItems.id),
  qty: integer("qty").notNull(),
  reason: text("reason").notNull(),
  /** Bo'sh bo'lsa, almashtirish emas, pul qaytariladi */
  newVariantId: integer("new_variant_id").references(() => productVariants.id),
  newPrice: som("new_price"),
  /** Do'kon xodimi tekshirgach: sotuvga qaytdimi yoki yaroqsizmi */
  restocked: boolean("restocked"),
  /** Sotuvga qaytgan tovarning olingan narxi. Yaroqsiz bo'lsa 0: zarar foydadan ayiriladi */
  returnedCost: som("returned_cost"),
}, (t) => [
  index("exchange_items_exchange_idx").on(t.exchangeId),
  check("exchange_items_qty", sql`${t.qty} > 0`),
  check("exchange_items_new", sql`(${t.newVariantId} is null) = (${t.newPrice} is null)`),
]);

// ---------------------------------------------------------------- Sayt mazmuni

export const banners = pgTable("banners", {
  id: id(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  buttonText: text("button_text").notNull(),
  href: text("href").notNull(),
  images: jsonb("images").$type<string[]>().notNull().default([]),
  theme: text("theme").notNull().default("violet"),
  startsAt: at("starts_at"),
  endsAt: at("ends_at"),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
  /** hamma, sayt yoki ilova */
  place: text("place").$type<Place>().notNull().default("hamma"),
});

export const collections = pgTable("collections", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  image: text("image"),
  /** Shartga mos tovarlar o'zi qo'shiladi. Null bo'lsa, faqat qo'lda qo'shilganlari */
  rule: jsonb("rule").$type<CollectionRule>(),
  startsAt: at("starts_at"),
  endsAt: at("ends_at"),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

/** Ona-bola to'plami: bir xil uslubdagi kattalar va bolalar kiyimi, birga olinadi */
export const familySets = pgTable("family_sets", {
  id: id(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  image: text("image"),
  productIds: jsonb("product_ids").$type<number[]>().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const collectionProducts = pgTable("collection_products", {
  collectionId: integer("collection_id").notNull().references(() => collections.id, { onDelete: "cascade" }),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  sort: integer("sort").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.collectionId, t.productId] })]);

export const productQuestions = pgTable("product_questions", {
  id: id(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  customerName: text("customer_name").notNull().default(""),
  customerPhone: text("customer_phone").notNull(),
  question: text("question").notNull(),
  answer: text("answer"),
  answeredBy: integer("answered_by").references(() => staff.id),
  isPublic: boolean("is_public").notNull().default(false),
  createdAt: createdAt(),
  answeredAt: at("answered_at"),
}, (t) => [index("product_questions_product_idx").on(t.productId)]);

// ---------------------------------------------------------------- Sharhlar, tayyor obraz va murojaatlar

export const reviewStatus = pgEnum("review_status", ["pending", "published", "hidden"]);

export const reviews = pgTable("reviews", {
  id: id(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  /** Sharhni faqat tovarni olgan mijoz yozadi, har xaridga bitta */
  orderItemId: integer("order_item_id").unique().references(() => orderItems.id),
  customerName: text("customer_name").notNull(),
  rating: integer("rating").notNull(),
  fit: reviewFit("fit"),
  /** Yozmagan bo'lsa, bo'sh */
  text: text("text").notNull(),
  /** Qo'shimcha baholar, 1 dan 5 gacha: sifati, qulayligi, suratga mosligi */
  quality: integer("quality"),
  comfort: integer("comfort"),
  likePhoto: integer("like_photo"),
  recommend: boolean("recommend"),
  photos: text("photos").array().notNull().default(sql`'{}'`),
  /** Xaridorning yoki bolaning o'lchami, sharh yonida ko'rinadi: sm, kg, yosh */
  height: integer("height"),
  weight: integer("weight"),
  childAge: integer("child_age"),
  helpful: integer("helpful").notNull().default(0),
  sizeLabel: text("size_label").notNull().default(""),
  reply: text("reply"),
  status: reviewStatus("status").notNull().default("pending"),
  /** Sinov saytidagi namuna. Saytda "Namuna" deb belgilanadi */
  isSample: boolean("is_sample").notNull().default(false),
  handledBy: integer("handled_by").references(() => staff.id),
  createdAt: createdAt(),
}, (t) => [
  index("reviews_product_idx").on(t.productId, t.status),
  check("reviews_rating", sql`${t.rating} between 1 and 5`),
  check("reviews_marks", sql`${t.quality} between 1 and 5 and ${t.comfort} between 1 and 5 and ${t.likePhoto} between 1 and 5`),
  check("reviews_author", sql`${t.isSample} or ${t.orderItemId} is not null`),
]);

/** "Birga olsangiz": tovar yonida taklif qilinadigan boshqa tovarlar */
export const productCompanions = pgTable("product_companions", {
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  companionId: integer("companion_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  sort: integer("sort").notNull().default(0),
}, (t) => [
  primaryKey({ columns: [t.productId, t.companionId] }),
  check("product_companions_other", sql`${t.productId} <> ${t.companionId}`),
]);

/** Suratdagi nuqta: chapdan va tepadan foizda. valueId - tovarning rangi */
export type LookPoint = { x: number; y: number; productId: number; valueId: number | null };

export const looks = pgTable("looks", {
  id: id(),
  title: text("title").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  image: text("image").notNull(),
  points: jsonb("points").$type<LookPoint[]>().notNull(),
  isActive: boolean("is_active").notNull().default(true),
  sort: integer("sort").notNull().default(0),
});

export const inquiryKind = pgEnum("inquiry_kind", ["contact", "job", "restock"]);

/** Saytdan kelgan xabar, ish arizasi yoki "razmerim kelsa xabar bering" so'rovi */
export const inquiries = pgTable("inquiries", {
  id: id(),
  kind: inquiryKind("kind").notNull(),
  name: text("name").notNull().default(""),
  phone: text("phone").notNull(),
  topic: text("topic").notNull().default(""),
  text: text("text").notNull().default(""),
  variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "cascade" }),
  handledBy: integer("handled_by").references(() => staff.id),
  handledAt: at("handled_at"),
  createdAt: createdAt(),
}, (t) => [
  index("inquiries_open_idx").on(t.kind, t.createdAt).where(sql`${t.handledAt} is null`),
  // Bir odam bitta razmerni ikki marta so'ramaydi
  uniqueIndex("inquiries_restock_uq").on(t.variantId, t.phone).where(sql`${t.kind} = 'restock' and ${t.handledAt} is null`),
  check("inquiries_restock", sql`(${t.kind} = 'restock') = (${t.variantId} is not null)`),
]);

/**
 * Xabar kelishi yoqilgan qurilmalar. endpoint: brauzer bergan yashirin manzil, xabar shu yerga yuboriladi.
 * Xodimniki kirgan qurilmasiga bog'langan: chiqsa yoki muddati tugasa, xabar bormaydi.
 */
export const pushSubs = pgTable("push_subs", {
  id: id(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  lang: text("lang").$type<Lang>().notNull().default("uz"),
  staffSession: text("staff_session").references(() => staffSessions.tokenHash, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [index("push_subs_session_idx").on(t.staffSession)]).enableRLS();

/** Xaridor qurilmasi faqat o'zi kuzatayotgan buyurtmalar xabarini oladi */
export const pushOrders = pgTable("push_orders", {
  subId: integer("sub_id").notNull().references(() => pushSubs.id, { onDelete: "cascade" }),
  orderId: integer("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.subId, t.orderId] }), index("push_orders_order_idx").on(t.orderId)]).enableRLS();

export type BonusKind = "earn" | "spend" | "back" | "reverse" | "manual" | "review";
/**
 * Mijoz bonusi, 1 bonus = 1 so'm. Musbat qator bir ulush: left undan qolgani, muddati tugagani hisobga kirmaydi.
 * Sarflanganda avval muddati yaqini ketadi. Balans = muddati o'tmagan left yig'indisi (src/server/bonus.ts).
 */
export const bonusEntries = pgTable("bonus_entries", {
  id: id(),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  orderId: integer("order_id").references(() => orders.id, { onDelete: "cascade" }),
  kind: text("kind").$type<BonusKind>().notNull(),
  amount: som("amount").notNull(),
  left: som("left_amount").notNull().default(0),
  expiresAt: at("expires_at"),
  staffId: integer("staff_id").references(() => staff.id),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
}, (t) => [
  index("bonus_entries_customer_idx").on(t.customerId, t.createdAt),
  index("bonus_entries_order_idx").on(t.orderId),
  check("bonus_entries_left", sql`${t.amount} <> 0 and ${t.left} between 0 and greatest(${t.amount}, 0)`),
]).enableRLS();

/** Kirgan xaridorning savati. Faqat eslatma uchun: buyurtma baribir qurilmadagi savatdan beriladi */
export const savedCarts = pgTable("saved_carts", {
  customerId: integer("customer_id").primaryKey().references(() => customers.id, { onDelete: "cascade" }),
  items: jsonb("items").$type<{ variantId: number; qty: number }[]>().notNull(),
  updatedAt: at("updated_at").notNull().defaultNow(),
  /** Oxirgi eslatma. Tez-tez bezovta qilmaslik uchun */
  remindedAt: at("reminded_at"),
  reminders: integer("reminders").notNull().default(0),
}).enableRLS();
