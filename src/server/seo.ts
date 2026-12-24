import { and, eq, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { cache } from "react";
import { z } from "zod";
import { db } from "@/db";
import { categories, productMedia, products, settings } from "@/db/schema";
import { LANG_INFO, LANGS, localPath, OTHER_LANGS } from "@/lib/i18n/core";
import { clip, hasAddress, siteUrl } from "@/lib/seo";
import { formatDays, formatPhone, formatSom } from "@/lib/format";
import { changed, withChanges } from "./changes";
import type { Actor } from "./actor";
import { getAllCards, getCategories, getCollections, getStores, withDescendants } from "./catalog";
import { getContacts } from "./contacts";
import { getZones } from "./content";
import { getLang } from "./i18n";
import { requireOwner } from "./products";
import { getShownText, getSiteLook } from "./site";
import { audit } from "./staff-auth";

const KEY = "search-codes";

/** Sahifaning Google, Telegram va boshqa joyda ko'rinishi: sarlavha, tavsif, asosiy manzil, surat */
export async function pageMeta({ title, description, path, image }: { title: string; description: string; path: string; image?: string | null }): Promise<Metadata> {
  const { logoText } = await getSiteLook();
  const text = clip(description), images = [image ?? "/og"], lang = await getLang(), own = localPath(lang, path);
  return {
    title, description: text, alternates: { canonical: own, languages: { ...Object.fromEntries(LANGS.map((l) => [l, localPath(l, path)])), "x-default": path } },
    openGraph: { type: "website", siteName: logoText, locale: LANG_INFO[lang].og, alternateLocale: LANGS.filter((l) => l !== lang).map((l) => LANG_INFO[l].og), url: own, title, description: text, images },
    twitter: { card: "summary_large_image", title, description: text, images },
  };
}

// ---------------------------------------------------------------- Tasdiq kodlari

/** Google butun <meta> qatorini beradi, egasi uni ham, faqat kodni ham qo'yishi mumkin */
const code = z.string().trim().max(400).transform((value, ctx) => {
  const found = value.match(/content=["']([^"']+)["']/)?.[1] ?? value;
  if (found && !/^[\w-]{8,100}$/.test(found)) ctx.addIssue({ code: "custom", message: "Kod noto'g'ri. Xizmat bergan qatorni to'liq nusxalang" });
  return found;
});
const codesSchema = z.object({ google: code, yandex: code, bing: code });
export type SearchCodes = z.output<typeof codesSchema>;

export const getSearchCodes = cache(async (): Promise<SearchCodes> => {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY));
  return { google: "", yandex: "", bing: "", ...(row?.value as Partial<SearchCodes> | undefined) };
});

export async function saveSearchCodes(actor: Actor, raw: z.input<typeof codesSchema>) {
  requireOwner(actor);
  const value = codesSchema.parse(raw), before = await getSearchCodes();
  await db.insert(settings).values({ key: KEY, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  await audit(db, actor.id, "search_codes_saved", "settings", KEY, withChanges(changed(before, value, { google: "Google", yandex: "Yandex", bing: "Bing" })));
}

// ---------------------------------------------------------------- Egasi uchun: nima yetishmaydi

export type Gap = { title: string; why: string; items: { name: string; href: string }[] };
export const SHORT_TEXT = 60;

export async function findGaps(): Promise<Gap[]> {
  const [thin, bare, cats, stores, contacts, cards] = await Promise.all([
    db.select({ id: products.id, name: products.name }).from(products)
      .where(and(eq(products.status, "active"), sql`length(trim(${products.description})) < ${SHORT_TEXT}`)).orderBy(products.id),
    db.select({ id: products.id, name: products.name }).from(products)
      .where(and(eq(products.status, "active"), sql`(select count(*) from ${productMedia} where ${productMedia.productId} = ${products.id} and ${productMedia.kind} = 'photo') < 3`)).orderBy(products.id),
    db.select().from(categories).where(and(eq(categories.isActive, true), eq(categories.description, ""))).orderBy(categories.sort),
    getStores(), getContacts(), getAllCards(),
  ]);
  const tree = await getCategories();
  const full = cats.filter((c) => { const ids = withDescendants(tree, c.id); return cards.some((x) => ids.has(x.category.id)); });
  const product = (p: { id: number; name: string }) => ({ name: p.name, href: `/boshqaruv/tovarlar/${p.id}` });
  return [
    { title: "Tavsifi yo'q yoki juda qisqa tovarlar", why: "Matosi, bichimi va qayerga kiyilishini 2–3 gapda yozing. AI yordamchi savolga shu matndan javob beradi.", items: thin.map(product) },
    { title: "Surati uchtadan kam tovarlar", why: "Old tomoni, orqasi va yaqindan olingan surat bo'lsin.", items: bare.map(product) },
    { title: "Matni yo'q bo'limlar", why: "Bo'limda nima borligini bir-ikki gapda yozing.", items: full.map((c) => ({ name: [tree.find((p) => p.id === c.parentId)?.name, c.name].filter(Boolean).join(": "), href: `/boshqaruv/kategoriyalar/${c.id}` })) },
    { title: "Ma'lumoti to'liq bo'lmagan do'konlar", why: "Manzil, telefon va ish vaqti Google xaritasidagi bilan bir xil bo'lsin.", items: stores.filter((s) => !hasAddress(s) || !s.phone || !s.hours).map((s) => ({ name: s.name, href: "/boshqaruv/dokonlar" })) },
    {
      title: "Bo'sh aloqa maydonlari", why: "Do'konning rasmiy sahifalari shular ekanini Google shu yerdan biladi.",
      items: ([["Telegram kanal", contacts.telegram], ["Instagram", contacts.instagram], ["Telefon", contacts.phone]] as const).filter(([, v]) => !v).map(([name]) => ({ name, href: "/boshqaruv/sozlamalar" })),
    },
  ].filter((g) => g.items.length);
}

// ---------------------------------------------------------------- llms.txt

/** Do'kon haqida qisqa va aniq ma'lumot, hammasi bazadan. Narx yoki muddat o'zgarsa, o'zi yangilanadi */
export async function llmsText() {
  const [look, common, about, returns, zones, stores, contacts, cats, collections, cards] = await Promise.all([
    getSiteLook(), getShownText("umumiy"), getShownText("haqimizda"), getShownText("almashtirish"), getZones(), getStores(), getContacts(), getCategories(), getCollections(), getAllCards(),
  ]);
  const has = (id: number) => { const ids = withDescendants(cats, id); return cards.some((c) => ids.has(c.category.id)); };
  const block = (title: string, lines: (string | false)[]) => { const shown = lines.filter(Boolean); return shown.length ? `## ${title}\n${shown.map((l) => `- ${l}`).join("\n")}` : ""; };
  const link = (name: string, path: string) => `[${name}](${siteUrl(path)})`;
  return `${[
    `# ${look.logoText}`,
    `> ${common.parts[0]!.text}`,
    about.parts[0]!.text,
    block("Bo'limlar", cats.filter((c) => has(c.id)).map((c) => link(c.parentId ? `${cats.find((p) => p.id === c.parentId)?.name ?? ""}: ${c.name}` : c.name, `/katalog/${c.slug}`))),
    block("To'plamlar", collections.map((c) => link(c.name, `/toplam/${c.slug}`))),
    block("Yetkazish", [...zones.map((z) => `${z.name}: ${formatSom(z.price)}, ${formatDays(z)}${z.freeFrom === null ? "" : `, ${formatSom(z.freeFrom)}dan bepul`}`), "Do'kondan olib ketish bepul"]),
    block("Almashtirish va qaytarish", returns.parts.slice(3).map((p) => `${p.title}: ${p.text}`)),
    block("Do'konlar", stores.filter(hasAddress).map((s) => [s.name, s.address, s.hours, s.phone && formatPhone(s.phone)].filter(Boolean).join(", "))),
    block("Aloqa", [contacts.phone && `Telefon: ${formatPhone(contacts.phone)}`, contacts.telegram && `Telegram: ${contacts.telegram}`, contacts.instagram && `Instagram: ${contacts.instagram}`]),
    block("Foydali sahifalar", [link("Barcha tovarlar", "/katalog"), link("Chegirmalar", "/chegirmalar"), link("Razmer jadvali", "/razmerlar"), link("Yetkazish va to'lov", "/yetkazish"), link("Savol va javoblar", "/savollar"), link("Do'konlar", "/dokonlar")]),
    block("Boshqa tillarda", OTHER_LANGS.map((l) => link(LANG_INFO[l].name, `/${l}`))),
  ].filter(Boolean).join("\n\n")}\n`.replace(/\u00a0/g, " ");
}

