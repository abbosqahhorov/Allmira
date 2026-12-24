import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { deviceKind, deviceName, isBot } from "@/lib/device";
import { listActivity, staffResults } from "@/server/activity";
import { changed } from "@/server/changes";
import { endOtherSessions, listCustomerSessions } from "@/server/customer-auth";
import { lastDays } from "@/server/reports";
import { audit, endSession, findSession, hashPassword, hashToken, listSessions, signIn, signOut } from "@/server/staff-auth";
import { recordInterest, recordOrdered, recordSearch, recordVisit, visitReport } from "@/server/visits";
import { fixture, order, receive, type Fixture } from "./helpers";

const PC = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const PASSWORD = "uzun-parol-2026";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });

describe("qurilma nomi", () => {
  it("brauzer va qurilma o'qiladi, robot ajraladi", () => {
    expect(deviceName(PC)).toBe("Chrome, Windows");
    expect(deviceName(PHONE)).toContain("Safari");
    expect([deviceKind(PC), deviceKind(PHONE)]).toEqual(["desktop", "phone"]);
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)")).toBe(true);
    expect(isBot(PHONE)).toBe(false);
  });
});

describe("kirishlar", () => {
  beforeEach(async () => { await db.update(t.staff).set({ passwordHash: await hashPassword(PASSWORD) }).where(eq(t.staff.id, f.sellerA.id)); });
  const enter = (login = "xodim-a", password = PASSWORD, userAgent = PC) => signIn(login, password, { ip: "10.1.1.1", userAgent });

  it("kirish, xato parol va chiqish qurilmasi bilan yoziladi", async () => {
    await enter("xodim-a", "xato-parol-000").catch(() => null);
    await enter("begona-login", "x").catch(() => null);
    const made = await enter();
    const token = typeof made === "string" ? made : (made as { token: string }).token;
    expect((await findSession(token))?.id).toBe(f.sellerA.id);
    await signOut(token);
    const { rows } = await listActivity({ signs: true });
    expect(rows.map((r) => r.action)).toEqual(["sign_out", "sign_in", "sign_in_failed", "sign_in_failed"]);
    expect(rows[1]!.details).toMatchObject({ device: "Chrome, Windows" });
    // Login o'rniga parol yozib yuborilgan bo'lishi mumkin
    expect(JSON.stringify(rows)).not.toContain("begona-login");
    expect((await listActivity({})).rows).toEqual([]);
  });

  it("boshqa qurilmani o'zi yoki egasi chiqaradi, begona xodim chiqara olmaydi", async () => {
    await enter(); await enter("xodim-a", PASSWORD, PHONE);
    const [first, second] = await listSessions(f.sellerA.id);
    await expect(endSession(f.sellerB, first!.id)).rejects.toThrow();
    await endSession(f.sellerA, first!.id);
    await endSession(f.owner, second!.id);
    expect(await listSessions(f.sellerA.id)).toEqual([]);
  });
});

describe("o'zgarishlar jurnali", () => {
  it("faqat o'zgargan qiymat oldingisi bilan yoziladi", () => {
    expect(changed({ name: "Eski", phone: "1" }, { name: "Yangi", phone: "1" }, { name: "Nomi", phone: "Telefon" })).toEqual([["Nomi", "Eski", "Yangi"]]);
  });

  it("xodim ishi va buyurtma bitta ro'yxatda, xodim va kun bo'yicha ajraladi", async () => {
    await receive(f.storeA, f.v1, 5, 50_000);
    const { id } = await order(f);
    await db.insert(t.orderEvents).values({ orderId: id, status: "confirmed", staffId: f.sellerB.id });
    await db.transaction((tx) => audit(tx, f.sellerA.id, "store_saved", "store", f.storeA));
    expect((await listActivity({})).rows.map((r) => r.staff).sort()).toEqual(["Xodim A", "Xodim B"]);
    expect((await listActivity({ staffId: f.sellerB.id })).rows.map((r) => r.entity)).toEqual(["order"]);
    expect((await listActivity({ entity: "store" })).rows).toHaveLength(1);
    expect((await listActivity({ day: "2020-01-01" })).rows).toEqual([]);
    const work = await staffResults(lastDays(1));
    expect(work.find((w) => w.id === f.sellerB.id)).toMatchObject({ orders: 1, changes: 0 });
    expect(work.find((w) => w.id === f.sellerA.id)).toMatchObject({ orders: 0, changes: 1 });
  });
});

it("xaridor boshqa qurilmalaridan chiqadi, o'zi qoladi", async () => {
  const [c] = await db.insert(t.customers).values({ phone: "+998901234567", name: "Malika" }).returning();
  const expiresAt = new Date(Date.now() + 1e7);
  await db.insert(t.customerSessions).values(["a", "b"].map((x) => ({ tokenHash: hashToken(x), customerId: c!.id, expiresAt, userAgent: x === "a" ? PC : PHONE })));
  expect(await listCustomerSessions(c!.id, "a")).toHaveLength(2);
  await endOtherSessions(c!.id, "a");
  expect((await db.select().from(t.customerSessions)).map((s) => s.tokenHash)).toEqual([hashToken("a")]);
});

describe("tashriflar", () => {
  const who = { ip: "10.2.2.2", userAgent: PHONE };
  const open = (path: string, over: Partial<typeof who> & { referrer?: string } = {}) => recordVisit({ path, referrer: "", host: "allmira.uz", ...who, ...over });

  it("odam kuniga bir marta sanaladi, robot, begona manzil va buyurtma havolasi yozilmaydi", async () => {
    await open("/ru/katalog/k", { referrer: "https://l.instagram.com/x?y=1" });
    await open("/tovar/koylak");
    await open("/", { userAgent: "Googlebot/2.1" });
    await open("/wp-admin"); await open("/buyurtma/maxfiy-kalit-123");
    const [row, ...rest] = await db.select().from(t.visits);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ lang: "ru", source: "Instagram", device: "phone", pages: 2, sawProduct: true, sawCheckout: false });
    expect(JSON.stringify(row)).not.toContain("10.2.2.2");
    expect((await db.select().from(t.pageViews)).map((p) => p.page).sort()).toEqual(["/katalog", `tovar:${f.productId}`]);
  });

  it("ko'rishdan buyurtmagacha yo'l va qidiruvlar hisobotda chiqadi", async () => {
    // Sahifani ochmagan odamning xabari sanalmaydi
    await recordInterest({ ...who, kind: "cart", variantId: f.v1 });
    await open("/tovar/koylak"); await open("/", { ip: "10.2.2.3" });
    await recordInterest({ ...who, kind: "cart", variantId: f.v1 });
    await recordInterest({ ...who, kind: "like", productId: f.productId });
    await recordInterest({ ...who, kind: "cart", variantId: 999_999 });
    await open("/buyurtma"); await recordOrdered(who);
    await recordSearch({ ...who, query: "  Qizil  PALTO ", found: false });
    await recordSearch({ ...who, query: "qizil palto", found: true });
    await recordSearch({ ...who, query: "90 123 45 67", found: false });
    const r = await visitReport(lastDays(7));
    expect(r.visitors).toBe(2);
    expect(r.steps).toEqual({ product: 1, cart: 1, checkout: 1, ordered: 1 });
    expect(r.products).toMatchObject([{ id: f.productId, views: 1, carts: 1, likes: 1 }]);
    expect(r.searches).toEqual([{ query: "qizil palto", times: 2, missed: 1 }]);
    expect(r.missed).toHaveLength(1);
    expect(r.sources).toMatchObject([{ value: 2, ordered: 1 }]);
  });
});
