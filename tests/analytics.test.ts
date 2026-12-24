import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));

import readSheet from "read-excel-file/node";
import { db } from "@/db";
import * as t from "@/db/schema";
import { addDays, tashkentDay } from "@/lib/format";
import { LANGS } from "@/lib/i18n/core";
import { makeStaffT } from "@/lib/i18n/say";
import { STAFF } from "@/lib/i18n/staff";
import { STAFF_MESSAGES } from "@/lib/i18n/staff-messages";
import { STAFF_UI } from "@/lib/i18n/staff-ui";
import { buildSection, daysIn, previous, readPeriod, SECTIONS, type Section, type SectionId } from "@/server/analytics";
import { SHOP_WORDS } from "@/server/i18n";
import { changeStatus } from "@/server/orders";
import { reportFile } from "@/server/report-file";
import { lastDays } from "@/server/reports";
import { fixture, order, receive, type Fixture } from "./helpers";

const ALL: Record<string, readonly string[]> = { ...SHOP_WORDS, ...STAFF_MESSAGES, ...STAFF, ...STAFF_UI };
const translator = (lang: (typeof LANGS)[number]) => makeStaffT(lang, new Map(lang === "uz" ? [] : Object.entries(ALL).map(([k, v]) => [k, v[LANGS.indexOf(lang) - 1]!])));

let f: Fixture;
beforeEach(async () => { f = await fixture(); });

const kpi = (s: Section, name: string) => s.kpis.find((k) => k.name === name)!;
const table = (s: Section, title: string) => s.tables.find((x) => x.title === title)!;

/** Do'kondan olib ketilgan buyurtma, oxirigacha */
async function sell(daysAgo = 0, qty = 1, phone = "90 123 45 67") {
  const { id } = await order(f, { deliveryType: "pickup", zoneId: null, address: "", deliveryDate: null, storeId: f.storeA, items: [{ variantId: f.v1, qty }], expectedTotal: 120_000 * qty, phone });
  await changeStatus(f.owner, id, "confirmed"); await changeStatus(f.owner, id, "picked"); await changeStatus(f.owner, id, "ready");
  const [row] = await db.select().from(t.orders).where(eq(t.orders.id, id));
  await changeStatus(f.owner, id, "delivered", { pickupCode: row!.pickupCode! });
  if (daysAgo) {
    const at = new Date(Date.now() - daysAgo * 86_400_000);
    await db.update(t.orders).set({ statusAt: at, createdAt: at }).where(eq(t.orders.id, id));
    await db.update(t.orderEvents).set({ createdAt: at }).where(eq(t.orderEvents.orderId, id));
  }
  return id;
}

describe("davr", () => {
  it("tayyor davr, o'zi tanlagan kunlar va xato yozuv", () => {
    const today = tashkentDay();
    expect(readPeriod({ kun: "30" })).toEqual({ period: { from: addDays(today, -29), to: today }, preset: 30 });
    expect(readPeriod({ dan: "2026-01-01", gacha: "2026-01-31" })).toEqual({ period: { from: "2026-01-01", to: "2026-01-31" }, preset: null });
    expect(readPeriod({ dan: addDays(today, -1), gacha: "2099-01-01" }).period.to).toBe(today);
    for (const bad of [{ dan: "2026-02-31", gacha: "2026-03-01" }, { dan: "2026-03-01", gacha: "2026-02-01" }, { kun: "8; drop" }, {}]) expect(readPeriod(bad).preset).toBe(7);
    expect(daysIn(readPeriod({ dan: "2021-01-01", gacha: today }).period)).toBeLessThanOrEqual(1100);
    expect(previous({ from: "2026-03-01", to: "2026-03-07" })).toEqual({ from: "2026-02-22", to: "2026-02-28" });
  });
});

describe("hisobot bo'limlari", () => {
  it("savdo, foyda va oldingi davr to'g'ri chiqadi", async () => {
    await receive(f.storeA, f.v1, 10, 50_000);
    await sell(0, 2); await sell(8);
    const s = await buildSection("savdo", lastDays(7));
    expect(kpi(s, "Savdo")).toMatchObject({ value: 240_000, before: 120_000 });
    expect(kpi(s, "Foyda")).toMatchObject({ value: 140_000, before: 70_000 });
    expect(kpi(s, "O'rtacha xarid").value).toBe(240_000);
    expect(table(s, "Do'konlar").rows[0]!.slice(0, 3)).toEqual(["A", 240_000, 140_000]);
    expect(table(s, "Kategoriyalar").rows).toMatchObject([["Ko'ylak", 240_000, 140_000, expect.closeTo(58.33, 1), 2]]);
    expect(table(s, "Hafta kunlari").rows).toHaveLength(7);
  });

  it("tovarlar jami savdoga teng, almashtirish va qaytarish ayiriladi", async () => {
    await receive(f.storeA, f.v1, 10, 50_000);
    const id = await sell(0, 2);
    const [item] = await db.select().from(t.orderItems).where(eq(t.orderItems.orderId, id));
    const [e] = await db.insert(t.exchanges).values({ orderId: id, storeId: f.storeA, status: "completed", priceDifference: -120_000, completedAt: new Date() }).returning();
    await db.insert(t.exchangeItems).values({ exchangeId: e!.id, orderItemId: item!.id, qty: 1, reason: "Kichik keldi", restocked: true, returnedCost: 50_000 });
    const [sales, goods] = await Promise.all([buildSection("savdo", lastDays(7)), buildSection("tovarlar", lastDays(7))]);
    expect(kpi(sales, "Savdo").value).toBe(120_000);
    expect(kpi(sales, "Foyda").value).toBe(70_000);
    expect(table(goods, "Tovarlar savdosi").rows[0]).toEqual(["Ko'ylak", 1, 120_000, 70_000, expect.closeTo(58.33, 1), 1, 8, "A"]);
    expect(table(goods, "Nega qaytarishgan").rows).toEqual([["Kichik keldi", 1, 1]]);
    // 30 kunda 1 ta sotilgan, 8 ta bor: hali tugamaydi
    expect(table(goods, "Tez orada tugaydi").rows).toEqual([]);
  });

  it("yangi, qayta kelgan va anchadan beri kelmagan mijozlar", async () => {
    await receive(f.storeA, f.v1, 10, 50_000);
    await sell(90, 1, "90 000 11 22"); await sell(20); await sell(); await sell(0, 1, "90 555 11 22");
    const s = await buildSection("mijozlar", lastDays(7));
    expect(kpi(s, "Xarid qilgan mijoz").value).toBe(2);
    expect(kpi(s, "Yangi mijoz").value).toBe(1);
    expect(kpi(s, "Qayta kelgan mijoz").value).toBe(50);
    expect(table(s, "Necha marta xarid qilishgan").rows).toEqual([["1 marta", 2, 240_000], ["2 marta", 1, 240_000]]);
    expect(table(s, "Anchadan beri kelmaganlar").rows).toHaveLength(1);
  });

  it("hamma bo'lim bo'sh bazada ham, savdo bilan ham ochiladi, Excel fayli o'qiladi, tarjimasi bor", async () => {
    const lost = new Set<string>();
    const read = async () => {
      const all = [];
      for (const id of Object.keys(SECTIONS) as SectionId[]) all.push({ name: SECTIONS[id], ...(await buildSection(id, lastDays(30))) });
      const texts = all.flatMap((s) => [
        s.name, ...s.kpis.flatMap((k) => [k.name, k.note ?? ""]),
        ...s.tables.flatMap((x) => [x.title, x.empty, x.note ?? "", ...x.columns.map((c) => c.name), ...x.rows.flatMap((r) => r.filter((_, i) => x.columns[i]!.kind === "word").map(String))]),
      ]).filter(Boolean);
      for (const lang of ["ru", "en"] as const) for (const text of texts) if (!Object.hasOwn(ALL, text) && translator(lang).say(text) === text) lost.add(text);
      return all;
    };
    await read();
    await receive(f.storeA, f.v1, 10, 50_000);
    await sell(); await order(f, {}, "10.0.0.9");
    const all = await read();
    const names = { Shahar: 1, Instagram: 1 };
    expect([...lost].filter((x) => !(x in names))).toEqual([]);
    for (const s of all) for (const x of s.tables) for (const r of x.rows) expect(r, x.title).toHaveLength(x.columns.length);
    for (const lang of LANGS) {
      const file = Buffer.from(await reportFile(translator(lang), lastDays(30), all));
      const sheets = (await readSheet(file)) as unknown as { sheet: string; data: unknown[][] }[];
      expect(sheets.length).toBeGreaterThan(20);
      if (lang === "uz") expect(sheets.find((x) => x.sheet === "Do'konlar")!.data[1]!.slice(0, 2)).toEqual(["A", 120_000]);
    }
  });
});
