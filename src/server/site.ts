import { eq, inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/db";
import { categories, settings } from "@/db/schema";
import { UserError } from "@/lib/errors";
import { cleanSections, HOME_EXTRAS, HOME_SECTIONS, sectionDefinition, isPageText, pageDefinition, type HomeSection, type PageText, type PageTextId, type TextPart } from "@/lib/page-texts";
import { isRowSource, PLACES, type Place } from "@/lib/home";
import { plural } from "@/lib/i18n/core";
import { cleanTheme, CORNERS, DEFAULT_THEME, FONT_IDS, HEX, PREVIEW_COOKIE, readPreview, type Corners, type Theme } from "@/lib/theme";
import { changed, withChanges } from "./changes";
import { need, type Actor } from "./actor";
import { getReturnDays, getZones } from "./content";
import { getT, getTr, translateAll } from "./i18n";
import { audit } from "./staff-auth";

/** Egasi boshqaruvdan o'zgartiradigan ko'rinish, rasm va matnlar. Hammasi settings jadvalida */
const LOOK = "site-look", HOME = "site-home", pageKey = (id: PageTextId) => `page:${id}`;

const save = (key: string, value: unknown) =>
  db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });

const load = cache(async () => {
  const rows = await db.select().from(settings).where(inArray(settings.key, [LOOK, HOME, pageKey("umumiy"), pageKey("afzallik")]));
  return new Map(rows.map((r) => [r.key, r.value]));
});

// ---------------------------------------------------------------- Ko'rinish

export type SiteLook = Theme & { logoText: string; logoImage: string | null; aboutImage: string | null };
export const DEFAULT_ABOUT_IMAGE = "/namuna/katta1.webp";

export async function getSiteLook(): Promise<SiteLook> {
  const raw = (await load()).get(LOOK) as Partial<SiteLook> | undefined;
  return { ...cleanTheme(raw), logoText: raw?.logoText || "Allmira", logoImage: raw?.logoImage ?? null, aboutImage: raw?.aboutImage ?? null };
}

/** Egasi saqlashdan oldin sinab ko'rayotgan bo'lsa, shu brauzerda sinov ranglari chiqadi */
export const getShownLook = cache(async () => {
  const look = await getSiteLook();
  const preview = readPreview((await cookies()).get(PREVIEW_COOKIE)?.value);
  return { ...look, ...preview, isPreview: preview !== null };
});

const color = z.string().toLowerCase().regex(HEX, "Rangni tanlang");
const themeSchema = z.object({
  accent: color, background: color, sale: color, bodyFont: z.enum(FONT_IDS), headingFont: z.enum(FONT_IDS),
  corners: z.enum(Object.keys(CORNERS) as [Corners, ...Corners[]]),
});

const patchLook = async (actor: Actor, patch: Partial<SiteLook>, name: string) => {
  const before = await getSiteLook();
  await save(LOOK, { ...before, ...patch });
  await audit(db, actor.id, "look_changed", "settings", LOOK, { name, ...withChanges(changed(before, patch, {
    accent: "Asosiy rang", background: "Sahifa foni", sale: "Chegirma rangi", headingFont: "Sarlavha shrifti", bodyFont: "Matn shrifti",
    corners: ["Burchaklar", "word", Object.fromEntries(Object.entries(CORNERS).map(([id, c]) => [id, c.name]))], logoText: "Do'kon nomi", logoImage: ["Logotip surati", "image"], aboutImage: ["Surat", "image"],
  })) });
};

export async function saveTheme(actor: Actor, raw: z.input<typeof themeSchema> | null) {
  need(actor, "sayt");
  await patchLook(actor, raw ? themeSchema.parse(raw) : DEFAULT_THEME, raw ? "Rang va shrift" : "Asl ko'rinish");
}

export async function saveLogo(actor: Actor, logoText: string, image: string | null | undefined) {
  need(actor, "sayt");
  const text = z.string().trim().min(1, "Do'kon nomini yozing").max(24, "Nom 24 belgidan oshmasin").parse(logoText);
  await patchLook(actor, { logoText: text, ...(image !== undefined && { logoImage: image }) }, "Logotip");
}

export async function savePicture(actor: Actor, slot: string, id: number, image: string) {
  need(actor, "sayt");
  if (slot === "haqimizda") return patchLook(actor, { aboutImage: image }, "Biz haqimizda surati");
  if (slot !== "kategoriya") throw new UserError("Rasm joyi topilmadi");
  const [row] = await db.update(categories).set({ image }).where(eq(categories.id, id)).returning({ name: categories.name });
  if (!row) throw new UserError("Bo'lim topilmadi");
  await audit(db, actor.id, "look_changed", "settings", LOOK, { name: `${row.name} surati` });
}

// ---------------------------------------------------------------- Bosh sahifa

export const getHomeSections = async () => cleanSections((await load()).get(HOME));
/** Saytda: xaridor tilida */
export async function getShownSections() {
  const [sections, tr] = await Promise.all([getHomeSections(), getTr()]);
  return sections.map((s) => ({ ...s, title: tr(s.title), subtitle: tr(s.subtitle) }));
}

const day = z.union([z.literal(""), z.iso.date("Sanani tanlang")]);
const sectionsSchema = z.array(z.object({
  id: z.string().regex(/^[a-z0-9-]{2,40}$/), kind: z.enum([...Object.keys(HOME_SECTIONS), ...Object.keys(HOME_EXTRAS)] as [HomeSection["kind"], ...HomeSection["kind"][]]), show: z.boolean(),
  title: z.string().trim().max(80, "Sarlavha 80 belgidan oshmasin"), subtitle: z.string().trim().max(160, "Izoh 160 belgidan oshmasin"),
  place: z.enum(Object.keys(PLACES) as [Place, ...Place[]]), from: day, until: day,
  source: z.string().max(400).refine((x) => !x || isRowSource(x), "Qatorga qaysi tovarlar chiqishini tanlang"),
  href: z.union([z.literal(""), z.string().max(200).regex(/^\/(?!\/)[^\s\\]*$/, "Havola / belgisi bilan boshlansin, masalan: /chegirmalar")]),
}).superRefine((s, ctx) => {
  const no = (message: string) => ctx.addIssue({ code: "custom", message });
  if (s.from && s.until && s.from > s.until) no("Tugash kuni boshlanish kunidan oldin");
  if (s.kind in HOME_EXTRAS && !s.title) no("Hamma qismning sarlavhasini yozing");
  if (s.kind === "qator" && !s.source) no("Qatorga qaysi tovarlar chiqishini tanlang");
})).max(40, "Qismlar 40 tadan oshmasin");

/** Tarix uchun: ko'rinadigan qismlar tartibi */
const homeOrder = (list: HomeSection[]) => list.filter((s) => s.show).map((s) => (s.kind in HOME_EXTRAS && s.title) || sectionDefinition(s.kind).name).join(", ");
const homePlan = (list: HomeSection[]) => list.filter((s) => s.show && (s.from || s.until || s.place !== "hamma")).map((s) => `${s.title || sectionDefinition(s.kind).name}: ${[PLACES[s.place], [s.from, s.until].filter(Boolean).join(" – ")].filter(Boolean).join(", ")}`).join("; ");

export async function saveHomeSections(actor: Actor, raw: z.input<typeof sectionsSchema>) {
  need(actor, "sayt");
  const value = cleanSections(sectionsSchema.parse(raw));
  if (!value.some((s) => s.show)) throw new UserError("Bosh sahifada kamida bitta qism ko'rinsin");
  const before = await getHomeSections();
  await save(HOME, value);
  await audit(db, actor.id, "look_changed", "settings", HOME, { name: "Bosh sahifa tartibi", ...withChanges(changed(
    { order: homeOrder(before), plan: homePlan(before) }, { order: homeOrder(value), plan: homePlan(value) }, { order: "Tartib", plan: "Joyi va kunlari" },
  )) });
}

// ---------------------------------------------------------------- Matnlar

export async function getPageText(id: PageTextId): Promise<PageText & { edited: boolean }> {
  const key = pageKey(id), common = id === "umumiy" || id === "afzallik";
  const saved = common ? (await load()).get(key) : (await db.select().from(settings).where(eq(settings.key, key)))[0]?.value;
  const value = saved as Partial<PageText> | undefined;
  return { parts: value?.parts ?? pageDefinition(id).parts, approved: value?.approved ?? false, edited: value !== undefined };
}

/** Matn ichidagi {kun}, {narx} va {yetkazish} o'rniga bazadagi hozirgi qiymat qo'yiladi */
export const getShownText = cache(async (id: PageTextId, zone?: { daysMin: number; daysMax: number; price: number } | null) => {
  const [{ parts, approved }, zones, days, t] = await Promise.all([getPageText(id), getZones(), getReturnDays(), getT()]);
  const tr = await translateAll(parts.flatMap((p) => [p.title, p.text]));
  const values: Record<string, string> = {
    kun: String(days),
    narx: zones.length ? t.som(Math.min(...zones.map((z) => z.price))) : t("kelishilgan narx"),
    yetkazish: zone ? t("{days}da, {som}", { days: t.days(zone), som: t.som(zone.price) }) : t("Operator bilan kelishiladi"),
  };
  const fill = (text: string) => plural(t.lang, text, days).replace(/\{(kun|narx|yetkazish)\}/g, (_, k: string) => values[k]!);
  return { approved, parts: parts.map((p): TextPart & { topic?: string } => ({ ...p, ...(p.group && { group: tr(p.group), topic: p.group }), title: fill(tr(p.title)), text: fill(tr(p.text)) })) };
});

const partsSchema = z.array(z.object({
  group: z.string().trim().max(80).optional(), title: z.string().trim().min(1, "Hamma sarlavhani yozing").max(200, "Sarlavha 200 belgidan oshmasin"),
  text: z.string().trim().max(6000, "Bitta qism 6000 belgidan oshmasin"),
})).min(1, "Kamida bitta qism qolsin").max(80, "80 tadan ko'p qism bo'lmaydi");

export async function savePageText(actor: Actor, id: string, raw: { parts: z.input<typeof partsSchema>; approved: boolean }) {
  need(actor, "sayt");
  if (!isPageText(id)) throw new UserError("Sahifa topilmadi");
  const page = pageDefinition(id);
  const parts = partsSchema.parse(raw.parts).map(({ group, ...p }) => (page.kind === "faq" ? { group: group || "Boshqa", ...p } : p));
  if (page.kind === "fixed" && parts.length !== page.parts.length) throw new UserError("Sahifani yangilab, qayta urining");
  if (page.kind === "faq" && parts.some((p) => !p.text)) throw new UserError("Har savolga javob yozing");
  const before = await getPageText(id), approved = Boolean(page.legal && raw.approved);
  await save(pageKey(id), { parts, approved });
  await audit(db, actor.id, "page_saved", "settings", id, { name: page.name, ...withChanges([
    ...changed(before, { approved }, { approved: "Yurist tekshirgan" }),
    ...Array.from({ length: Math.max(parts.length, before.parts.length) }, (_, i) => {
      const [was, now] = [before.parts[i], parts[i]], name = (now ?? was)!.title;
      return changed({ title: was?.title, text: was?.text }, { title: now?.title, text: now?.text }, { title: "Sarlavha", text: name });
    }).flat(),
  ]) });
}

export async function resetPageText(actor: Actor, id: string) {
  need(actor, "sayt");
  if (!isPageText(id)) throw new UserError("Sahifa topilmadi");
  await db.delete(settings).where(eq(settings.key, pageKey(id)));
  await audit(db, actor.id, "page_reset", "settings", id, { name: pageDefinition(id).name });
}
