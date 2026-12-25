import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { cleanSections, PAGE_TEXTS } from "@/lib/page-texts";
import { cleanTheme, contrast, DEFAULT_THEME, PALETTES, readPreview, themeColors, themeCss, writePreview } from "@/lib/theme";
import { deleteLook, listLooks, saveLook, showLook } from "@/server/looks";
import { reprice } from "@/server/marketing";
import { getHomeSections, getPageText, getShownLook, getShownText, getSiteLook, resetPageText, saveHomeSections, saveLogo, savePageText, saveTheme } from "@/server/site";
import { fixture, type Fixture } from "./helpers";

const cookie = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => (cookie.value === undefined ? undefined : { value: cookie.value }) }) }));

let f: Fixture;
beforeEach(async () => { cookie.value = undefined; f = await fixture(); });

describe("sayt ranglari", () => {
  it("har qanday rang tanlansa ham, yozuvlar o'qiladi", () => {
    for (const accent of [...PALETTES.map((p) => p.accent), "#ffff00", "#ffffff", "#00ff88", "#000000", "#ff69b4"]) {
      for (const background of ["#ffffff", "#f4f3f8", "#000000", "#ffd400"]) {
        const { tones, ...c } = themeColors({ ...DEFAULT_THEME, accent, background, sale: accent });
        const on = (color: string, back: string) => expect(contrast(color, back), `${accent} ${background} ${color}/${back}`).toBeGreaterThanOrEqual(4.5);
        on(c.accent, "#ffffff"); on(c.accent, c.background); on(c.sale, c.background);
        if (tones["--ink"]) {
          on(tones["--ink"], c.background); on(tones["--muted"]!, c.background); on(tones["--accent-dark"]!, tones["--tint"]!); on(tones["--on-deep"]!, tones["--deep"]!);
        }
      }
    }
  });
  it("asl ranglar o'zgarmaydi, tayyor ranglar moslanmasdan chiqadi", () => {
    expect(themeColors(DEFAULT_THEME).tones).toEqual({});
    for (const p of PALETTES) expect(themeColors({ ...DEFAULT_THEME, ...p })).toMatchObject({ accent: p.accent, background: p.background, sale: p.sale });
  });
  it("buzilgan yoki begona qiymat CSS'ga tushmaydi", () => {
    const bad = cleanTheme({ accent: "red;}</style><script>", background: "#12", sale: 5, bodyFont: "toString", corners: "__proto__" });
    expect(bad).toEqual(DEFAULT_THEME);
    expect(themeCss(bad)).not.toContain("<");
    expect(readPreview("a.b")).toBeNull();
    const own = { ...DEFAULT_THEME, accent: "#2c6b45", headingFont: "lora", corners: "round" } as const;
    expect(readPreview(writePreview(own))).toEqual(own);
  });
  it("faqat egasi saqlaydi, sinov ko'rinishi bazaga yozilmaydi", async () => {
    const green = { ...DEFAULT_THEME, accent: "#2c6b45" };
    await expect(saveTheme(f.sellerA, green)).rejects.toThrow("ruxsat");
    await saveLogo(f.owner, "Allmira Kids", "/rasm/x.webp");
    await saveTheme(f.owner, green);
    expect(await getSiteLook()).toMatchObject({ accent: "#2c6b45", logoText: "Allmira Kids", logoImage: "/rasm/x.webp" });
    cookie.value = writePreview({ ...green, accent: "#1f5fbf" });
    expect(await getShownLook()).toMatchObject({ accent: "#1f5fbf", isPreview: true, logoText: "Allmira Kids" });
    expect((await getSiteLook()).accent).toBe("#2c6b45");
    await saveLogo(f.owner, "Allmira", undefined);
    expect((await getSiteLook()).logoImage).toBe("/rasm/x.webp");
    await saveTheme(f.owner, null);
    expect(await getSiteLook()).toMatchObject({ ...DEFAULT_THEME, logoText: "Allmira" });
  });
});

describe("bosh sahifa va matnlar", () => {
  it("tartib saqlanadi, yo'q yoki takror qism tashlanadi, yangisi oxirida chiqadi", async () => {
    const rows = cleanSections([{ id: "stores" }, { id: "yoq" }, { id: "stores" }, { id: "sale", title: "Arzon", show: false }]);
    expect(rows.slice(0, 2)).toMatchObject([{ id: "stores", show: true }, { id: "sale", title: "Arzon", show: false }]);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    await saveHomeSections(f.owner, rows);
    expect(await getHomeSections()).toEqual(rows);
    await expect(saveHomeSections(f.owner, rows.map((r) => ({ ...r, show: false })))).rejects.toThrow("kamida bitta");
  });
  it("matndagi {kun} va {narx} hozirgi qiymatga almashadi, asliga qaytadi", async () => {
    const answers = (await getShownText("savollar")).parts.map((p) => p.text).join(" ");
    expect(answers).toContain("14 kun ichida");
    expect(answers).toMatch(/25\s000 so'm/);
    expect(answers).not.toContain("{");
    await savePageText(f.owner, "oferta", { parts: [{ title: "Bir", text: "{kun} kun\n{boshqa}" }], approved: true });
    expect(await getShownText("oferta")).toMatchObject({ approved: true, parts: [{ text: "14 kun\n{boshqa}" }] });
    await resetPageText(f.owner, "oferta");
    expect(await getPageText("oferta")).toMatchObject({ edited: false, approved: false, parts: PAGE_TEXTS.oferta.parts });
  });
  it("noto'g'ri matn saqlanmaydi", async () => {
    const part = { title: "A", text: "B" };
    await expect(savePageText(f.owner, "yetkazish", { parts: [part], approved: false })).rejects.toThrow("yangilab");
    await expect(savePageText(f.owner, "savollar", { parts: [{ title: "Savol", text: "" }], approved: false })).rejects.toThrow("javob");
    await expect(savePageText(f.owner, "constructor", { parts: [part], approved: false })).rejects.toThrow("topilmadi");
    await expect(savePageText(f.sellerA, "oferta", { parts: [part], approved: false })).rejects.toThrow("ruxsat");
  });
});

describe("obraz", () => {
  it("bir nechtasi yoqilsa, har kuni almashadi, tovarsiz obraz chiqmaydi", async () => {
    const point = { x: 50.123, y: 20, productId: f.productId, valueId: null };
    const make = (points: (typeof point)[]) => saveLook(f.owner, null, { title: "Obraz", subtitle: "", points }, "/rasm/a.webp");
    const a = await make([point]), b = await make([point]), empty = await make([]);
    await showLook(f.owner, a, true);
    await showLook(f.owner, b, true);
    expect((await listLooks()).filter((l) => l.isActive).map((l) => l.id).sort()).toEqual([a, b]);
    expect((await listLooks())[0]!.points[0]!.x).toBe(50.1);
    await expect(showLook(f.owner, empty, true)).rejects.toThrow("kamida bitta");
    await expect(make([point, point])).rejects.toThrow("ikki marta");
    await deleteLook(f.owner, empty);
    expect(await listLooks()).toHaveLength(2);
  });
});

describe("asosiy narxni birdan o'zgartirish", () => {
  const change = (over: object) => reprice(f.owner, { productIds: [f.productId], kind: "down", unit: "sum", value: 20_000, from: "", until: "", ...over });
  const variant = async () => (await db.select().from(t.productVariants).where(eq(t.productVariants.id, f.v1)))[0]!;
  it("arzonlashadi, qimmatlashadi, tarixga yoziladi", async () => {
    await change({});
    expect((await variant()).price).toBe(100_000);
    await change({ kind: "up", unit: "percent", value: 15 });
    expect((await variant()).price).toBe(115_000);
    const history = await db.select().from(t.priceHistory).where(eq(t.priceHistory.variantId, f.v1));
    expect(history.at(-1)).toMatchObject({ oldPrice: 100_000, newPrice: 115_000, staffId: f.owner.id });
    await expect(change({ value: 115_000 })).rejects.toThrow("bo'lmaydi");
  });
  it("chegirma yangi narxdan past bo'lsa qoladi, bo'lmasa olib tashlanadi", async () => {
    await change({ kind: "sale", unit: "sum", value: 30_000 });
    await change({});
    expect(await variant()).toMatchObject({ price: 100_000, salePrice: 90_000 });
    await change({});
    expect(await variant()).toMatchObject({ price: 80_000, salePrice: null, saleFrom: null });
  });
});
