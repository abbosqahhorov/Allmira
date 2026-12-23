/**
 * Tovarlarni Excel'dan yuklash. Har qator bitta razmer va rang, nomi va kategoriyasi
 * bir xil qatorlar bitta tovar bo'ladi. Xatosi bor tovar butunlay kutib turadi:
 * yarmi qo'shilib qolsa, qolgan razmerlari ikkinchi tovar bo'lib ochilar edi.
 */
import { asc, eq, inArray, sql } from "drizzle-orm";
import { readSheet } from "read-excel-file/universal-single-thread";
import writeXlsxFile from "write-excel-file/universal-single-thread";
import { z } from "zod";
import { db, type Executor } from "@/db";
import { attributes, attributeValues, categories, categoryAttributes, products, productVariants, variantValues } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { normalizeSearch, slugify } from "@/lib/format";
import { IMPORT_COLUMNS, MAX_IMPORT_ROWS, type ImportCheck, type ImportField, type ImportProblem, type ImportRow } from "@/lib/import";
import type { Actor } from "./actor";
import { isUniqueViolation, requireOwner, setActor } from "./products";
import { audit } from "./staff-auth";
import { receiveStock } from "./stock";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const cellText = z.string().trim();
const rowSchema = z.object({
  line: z.number().int().positive(),
  ...Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, cellText.max(c.key === "description" ? 3000 : 200, `${c.title}: matn juda uzun`)])) as Record<ImportField, z.ZodString>,
});
const rowsSchema = z.array(rowSchema).min(1, "Faylda tovar yo'q").max(MAX_IMPORT_ROWS, `Bir faylda ${MAX_IMPORT_ROWS} tagacha qator bo'lsin. Faylni bo'lib yuklang`);

/** "Narxi, so'm" va "Shtrix-kod" ham taniladi */
const heading = (value: unknown) => normalizeSearch(String(value ?? "").split(/[,(]/)[0]!.replace(/-/g, " "));

export async function readProductFile(file: File): Promise<ImportRow[]> {
  if (file.size > MAX_FILE_SIZE) throw new UserError("Fayl 5 MB dan katta");
  const sheet = await readSheet(await file.arrayBuffer()).catch(() => {
    throw new UserError("Fayl ochilmadi. Excel'da .xlsx ko'rinishida saqlab, qayta yuklang");
  });
  const head = (sheet[0] ?? []).map(heading);
  const columns = IMPORT_COLUMNS.map((c) => ({ ...c, at: head.findIndex((h) => (c.names as readonly string[]).includes(h)) }));
  const missing = columns.filter((c) => c.required && c.at < 0).map((c) => c.title);
  if (missing.length) throw new UserError(`Birinchi qatorda ustun topilmadi: ${missing.join(", ")}. Namuna fayldan foydalaning`);
  const rows = sheet.slice(1).flatMap((cells, i) => {
    const values = columns.map((c) => [c.key, String((c.at < 0 ? null : cells[c.at]) ?? "").trim()] as const);
    return values.some(([, v]) => v) ? [{ line: i + 2, ...Object.fromEntries(values) } as ImportRow] : [];
  });
  return rowsSchema.parse(rows) as ImportRow[];
}

/** "120 000 so'm" -> 120000 */
function parseAmount(value: string) {
  const digits = value.replace(/\s|so.?m\.?$/gi, "");
  return /^\d{1,10}$/.test(digits) ? Number(digits) : NaN;
}

/** Yangi rang qo'shilganda saytdagi doirachasi uchun. Ro'yxatda yo'q rang doirachasiz chiqadi */
const SWATCHES: Record<string, string> = {
  qora: "#1f1d24", oq: "#ffffff", kulrang: "#9a979f", sariq: "#eac04a", pushti: "#eba6bd", bej: "#dcc9ae", "toq kok": "#26345c",
  "toq yashil": "#24503a", "och yashil": "#a9cfa0", oltinrang: "#c9a24b", kumushrang: "#c3c5ca", malina: "#b3275a", shaftoli: "#f3b795",
};

async function loadLists(ex: Executor) {
  const cats = await ex.select({ id: categories.id, name: categories.name, parentId: categories.parentId })
    .from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sort), asc(categories.id));
  const axes = await ex.select({ categoryId: categoryAttributes.categoryId, id: attributes.id, name: attributes.name, isVisual: attributes.isVisual })
    .from(categoryAttributes).innerJoin(attributes, eq(attributes.id, categoryAttributes.attributeId))
    .where(eq(categoryAttributes.isVariant, true)).orderBy(asc(categoryAttributes.sort));
  const values = await ex.select({ id: attributeValues.id, attributeId: attributeValues.attributeId, value: attributeValues.value })
    .from(attributeValues).orderBy(asc(attributeValues.sort), asc(attributeValues.id));
  const leaves = cats.filter((c) => !cats.some((x) => x.parentId === c.id)).map((c) => {
    const parent = cats.find((p) => p.id === c.parentId)?.name;
    return { id: c.id, name: c.name, path: parent ? `${parent} / ${c.name}` : c.name, axes: axes.filter((a) => a.categoryId === c.id) };
  });
  return { leaves, axes, values };
}

/** Formadagi va namuna fayldagi ro'yxatlar */
export async function importLists() {
  const { leaves, axes, values } = await loadLists(db);
  const of = (visual: boolean) => {
    const ids = new Set(axes.filter((a) => a.isVisual === visual).map((a) => a.id));
    return [...new Set(values.filter((v) => ids.has(v.attributeId)).map((v) => v.value))];
  };
  return { category: leaves.map((c) => c.path), color: of(true), size: of(false) };
}

export async function sampleFile() {
  const lists = await importLists();
  const bold = (value: string) => ({ value, fontWeight: "bold" as const });
  const columns = IMPORT_COLUMNS.map((c) => ({ width: c.width }));
  const head = IMPORT_COLUMNS.map((c) => bold(c.title));
  const category = lists.category[0] ?? "Kategoriya";
  const example = (size: string, barcode: string, qty: number) =>
    ["Atlas ko'ylak", category, lists.color[0] ?? "", size, barcode, 250_000, qty, 160_000, "Yozgi, yengil mato"];
  const longest = Math.max(lists.category.length, lists.color.length, lists.size.length);
  return writeXlsxFile([
    { sheet: "Tovarlar", data: [head], columns },
    { sheet: "Misol", data: [head, example(lists.size[0] ?? "", "4780001000013", 5), example(lists.size[1] ?? "", "4780001000020", 3)], columns },
    {
      sheet: "Ro'yxatlar", columns: [{ width: 34 }, { width: 18 }, { width: 14 }],
      data: [["Kategoriya", "Rang", "Razmer"].map(bold), ...Array.from({ length: longest }, (_, i) => [lists.category[i] ?? null, lists.color[i] ?? null, lists.size[i] ?? null])],
    },
  ]).toArrayBuffer();
}

type Pick = { attributeId: number; value: string; valueId: number | null };
type Ready = { line: number; barcode: string | null; price: number; qty: number; cost: number; picks: Pick[] };
type Group = { name: string; description: string; categoryId: number; rows: Ready[]; broken: boolean };

async function plan(ex: Executor, rows: ImportRow[], acceptNew: boolean) {
  const { leaves, values } = await loadLists(ex);
  const problems: ImportProblem[] = [];
  const duplicates: ImportCheck["duplicates"] = [];
  const unknown = new Map<string, Map<string, string>>();
  const groups = new Map<string, Group>();
  const barcodes = rows.map((r) => r.barcode).filter(Boolean);
  const taken = new Set(barcodes.length
    ? (await ex.select({ barcode: productVariants.barcode }).from(productVariants).where(inArray(productVariants.barcode, barcodes))).map((r) => r.barcode)
    : []);
  const existing = new Set((await ex.select({ name: products.name, categoryId: products.categoryId }).from(products)).map((p) => `${p.categoryId}|${normalizeSearch(p.name)}`));
  const lineByBarcode = new Map<string, number>();
  const lineByVariant = new Map<string, number>();

  for (const row of rows) {
    const before = problems.length;
    const problem = (field: ImportField, message: string) => problems.push({ line: row.line, field, message });

    const wanted = normalizeSearch(row.category).replace(/\s*[/>]\s*/g, " / ");
    const matches = leaves.filter((c) => normalizeSearch(c.path) === wanted || normalizeSearch(c.name) === wanted);
    const category = matches.length === 1 ? matches[0]! : undefined;
    const key = category && `${category.id}|${normalizeSearch(row.name)}`;
    if (key && existing.has(key)) {
      duplicates.push({ line: row.line, name: row.name });
      continue;
    }
    if (row.name.length < 2) problem("name", "Nomi yozilmagan");
    else if (row.name.length > 120) problem("name", "Nomi juda uzun");
    if (!row.category) problem("category", "Kategoriya yozilmagan");
    else if (matches.length > 1) problem("category", `Qaysi bo'limda? Masalan: ${matches[0]!.path}`);
    else if (!category) problem("category", "Bunday kategoriya yo'q");
    else if (category.axes.filter((a) => a.isVisual).length > 1 || category.axes.filter((a) => !a.isVisual).length > 1) {
      problem("category", "Bu kategoriyadagi tovarni qo'lda oching");
    }

    const picks: Pick[] = [];
    for (const field of ["color", "size"] as const) {
      if (!category) break;
      const title = field === "color" ? "rang" : "razmer";
      const axis = category.axes.find((a) => a.isVisual === (field === "color"));
      if (!axis) {
        if (row[field]) problem(field, `Bu kategoriyada ${title} yo'q, bo'sh qoldiring`);
      } else if (!row[field]) {
        problem(field, `${axis.name} yozilmagan`);
      } else if (row[field].length > 40) {
        problem(field, `${axis.name}: matn juda uzun`);
      } else {
        const value = normalizeSearch(row[field]);
        const known = values.find((v) => v.attributeId === axis.id && normalizeSearch(v.value) === value);
        if (!known) {
          const list = unknown.get(axis.name) ?? new Map<string, string>();
          if (!list.has(value)) list.set(value, row[field]);
          unknown.set(axis.name, list);
          if (!acceptNew) problem(field, `Ro'yxatda bunday ${title} yo'q`);
        }
        picks.push({ attributeId: axis.id, value: known?.value ?? unknown.get(axis.name)!.get(value)!, valueId: known?.id ?? null });
      }
    }

    const price = parseAmount(row.price);
    if (!row.price) problem("price", "Narx yozilmagan");
    else if (!(price > 0 && price <= 1_000_000_000)) problem("price", "Narx butun son emas");
    const qty = row.qty ? parseAmount(row.qty) : 0;
    if (!(qty >= 0 && qty <= 100_000)) problem("qty", "Soni butun son emas");
    const cost = row.cost ? parseAmount(row.cost) : 0;
    if (!(cost >= 0 && cost <= 1_000_000_000)) problem("cost", "Olingan narx butun son emas");
    else if (qty > 0 && !row.cost) problem("cost", "Soni yozilgan, olingan narxi ham kerak");

    if (row.barcode) {
      const first = lineByBarcode.get(row.barcode);
      if (/^\d[.,]?\d*e\+?\d+$/i.test(row.barcode)) problem("barcode", "Excel kodni qisqartirib yuborgan, to'liq yozing");
      else if (!/^[\x21-\x7e]{1,64}$/.test(row.barcode)) problem("barcode", "Kodda faqat raqam va lotin harfi bo'ladi");
      else if (taken.has(row.barcode)) problem("barcode", "Bu kod boshqa tovarda bor");
      else if (first) problem("barcode", `Kod ${first}-qatorda ham bor`);
      else lineByBarcode.set(row.barcode, row.line);
    }
    if (key && picks.length === category.axes.length) {
      const variant = [key, ...picks.map((p) => normalizeSearch(p.value))].join("|");
      const first = lineByVariant.get(variant);
      if (first) problem(category.axes.some((a) => !a.isVisual) ? "size" : picks.length ? "color" : "name", `${first}-qatorning aynan o'zi`);
      else lineByVariant.set(variant, row.line);
    }

    if (!key) continue;
    const group = groups.get(key) ?? { name: row.name, description: "", categoryId: category.id, rows: [], broken: false };
    groups.set(key, group);
    group.description ||= row.description;
    group.broken ||= problems.length > before;
    if (problems.length === before) group.rows.push({ line: row.line, barcode: row.barcode || null, price, qty, cost, picks });
  }
  // Kategoriyasi xato qator ham shu nomli tovarni to'xtatib turadi
  const badNames = new Set(rows.filter((r) => problems.some((p) => p.line === r.line && p.field === "category")).map((r) => normalizeSearch(r.name)));
  for (const g of groups.values()) if (badNames.has(normalizeSearch(g.name))) g.broken = true;

  const ready = [...groups.values()].filter((g) => !g.broken);
  const readyRows = ready.flatMap((g) => g.rows);
  const check: ImportCheck = {
    products: ready.length,
    variants: readyRows.length,
    pieces: readyRows.reduce((sum, r) => sum + r.qty, 0),
    problems,
    duplicates,
    waiting: [...groups.values()].filter((g) => g.broken).reduce((sum, g) => sum + g.rows.length, 0),
    newValues: [...unknown].map(([name, list]) => ({ name, values: [...list.values()] })),
  };
  return { check, ready };
}

export async function checkImport(actor: Actor, rows: ImportRow[], acceptNew: boolean): Promise<ImportCheck> {
  requireOwner(actor);
  return (await plan(db, rowsSchema.parse(rows) as ImportRow[], acceptNew)).check;
}

/** Tayyor tovarlarni qoralama qilib ochadi. Qaytgan qiymat: qo'shilgan tovarlar soni */
export async function importProducts(actor: Actor, input: { rows: ImportRow[]; acceptNew: boolean; storeId: number | null }) {
  requireOwner(actor);
  const rows = rowsSchema.parse(input.rows) as ImportRow[];
  try {
    return await db.transaction(async (tx) => {
      // Tugma ikki marta bosilsa, ikkinchisi birinchisini kutadi va tovarlarni "bazada bor" deb topadi
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('allmira:import'))`);
      await setActor(tx, actor);
      const { ready, check } = await plan(tx, rows, input.acceptNew);
      if (!ready.length) throw new UserError("Qo'shishga tayyor tovar yo'q");
      if (check.pieces && !input.storeId) throw new UserError("Tovarlar qaysi do'konda turganini tanlang");

      const valueIds = new Map<string, number>();
      for (const pick of ready.flatMap((g) => g.rows).flatMap((r) => r.picks).filter((p) => p.valueId === null)) {
        const key = `${pick.attributeId}|${normalizeSearch(pick.value)}`;
        if (valueIds.has(key)) continue;
        const [created] = await tx.insert(attributeValues).values({
          attributeId: pick.attributeId, value: pick.value, swatch: SWATCHES[normalizeSearch(pick.value)] ?? null,
          sort: sql`(select coalesce(max(sort), 0) + 1 from attribute_values where attribute_id = ${pick.attributeId})`,
        }).returning({ id: attributeValues.id });
        valueIds.set(key, created!.id);
      }

      const stamp = Date.now().toString(36);
      const slugs = ready.map((g, i) => `${slugify(g.name) || "tovar"}-${stamp}${i.toString(36)}`);
      const created = await tx.insert(products)
        .values(ready.map((g, i) => ({ name: g.name, description: g.description, categoryId: g.categoryId, slug: slugs[i]! })))
        .returning({ id: products.id, slug: products.slug });
      const idBySlug = new Map(created.map((p) => [p.slug, p.id]));
      const lines = ready.flatMap((g, i) => g.rows.map((row, sort) => ({ row, sort, productId: idBySlug.get(slugs[i]!)! })));
      const variants = await tx.insert(productVariants)
        .values(lines.map(({ row, sort, productId }) => ({ productId, sort, price: row.price, barcode: row.barcode })))
        .returning({ id: productVariants.id, productId: productVariants.productId, sort: productVariants.sort });
      const variantIds = new Map(variants.map((v) => [`${v.productId}|${v.sort}`, v.id]));
      const placed = lines.map(({ row, sort, productId }) => ({ row, variantId: variantIds.get(`${productId}|${sort}`)! }));
      const links = placed.flatMap(({ row, variantId }) => row.picks.map((p) => ({
        variantId, attributeId: p.attributeId, valueId: p.valueId ?? valueIds.get(`${p.attributeId}|${normalizeSearch(p.value)}`)!,
      })));
      if (links.length) await tx.insert(variantValues).values(links);
      const received = placed.filter(({ row }) => row.qty > 0);
      if (received.length) {
        await receiveStock(tx, {
          storeId: input.storeId!, staffId: actor.id, note: "Excel'dan yuklangan",
          lines: received.map(({ row, variantId }) => ({ variantId, qty: row.qty, unitCost: row.cost })),
        });
      }
      await audit(tx, actor.id, "products_imported", "product", created[0]!.id, { count: created.length });
      return created.length;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new UserError("Shu paytda bazaga shunday tovar qo'shildi. Faylni qayta tekshiring");
    throw error;
  }
}
