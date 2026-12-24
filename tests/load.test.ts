import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { rateEvents } from "@/db/schema";
import { pageHref, pageNumbers, readPage } from "@/lib/pager";
import { claim } from "@/server/limits";
import { shared } from "@/server/shared";
import { fixture } from "./helpers";

describe("urinishlar chegarasi", () => {
  it("bir vaqtda yuborilgan ko'p so'rov ham chegaradan o'tmaydi, qaytarilgani sanalmaydi", async () => {
    await fixture();
    const limit = { key: "sinov", max: 5, minutes: 15 };
    const results = await Promise.all(Array.from({ length: 40 }, () => claim(limit)));
    expect(results.filter(Boolean).length).toBeLessThanOrEqual(5);
    await db.delete(rateEvents);
    for (let i = 0; i < 5; i++) expect(await claim(limit)).not.toBeNull();
    expect(await claim(limit)).toBeNull();
    expect(await db.$count(rateEvents)).toBe(5);
    await db.delete(rateEvents);
    for (let i = 0; i < 12; i++) await (await claim(limit))!();
    expect(await db.$count(rateEvents)).toBe(0);
  });
});

describe("ro'yxat sahifalari", () => {
  it("noto'g'ri sahifa raqami buzmaydi, filtrlar saqlanadi", () => {
    expect(readPage({ sahifa: "2" }, 80, 36)).toEqual({ page: 2, pages: 3, from: 36, to: 72 });
    for (const [sahifa, page] of [["99", 3], ["-1", 1], ["abc", 1], ["1.5", 1]] as const) expect(readPage({ sahifa }, 80, 36).page).toBe(page);
    expect(readPage({}, 0, 36)).toMatchObject({ page: 1, pages: 1 });
    expect(pageHref({ rang: ["1", "2"], sahifa: "5", q: "a&b" }, 3)).toBe("?rang=1&rang=2&q=a%26b&sahifa=3");
    expect(pageHref({ sahifa: "5" }, 1)).toBe("?");
    expect(pageNumbers(5, 9)).toEqual([1, null, 4, 5, 6, null, 9]);
    expect(pageNumbers(1, 2)).toEqual([1, 2]);
  });
});

describe("umumiy natija", () => {
  beforeEach(() => { vi.stubEnv("NODE_ENV", "production"); vi.useFakeTimers(); });
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

  it("belgi o'zgarmasa qayta yuklanmaydi, o'zgarsa yoki vaqti kelsa yuklanadi", async () => {
    let loads = 0, version = "1", until = Infinity;
    const get = shared(async () => ++loads, { check: 5, version: async () => version, freshUntil: () => until });
    expect(await Promise.all([get(), get(), get()])).toEqual([1, 1, 1]);
    vi.advanceTimersByTime(6000);
    expect(await get()).toBe(1);
    version = "2";
    expect(await get()).toBe(1);
    vi.advanceTimersByTime(6000);
    expect(await get()).toBe(2);
    // Tranzaksiya endi yakunlangan bo'lishi mumkin: yana bir marta yuklanadi, keyin tinchiydi
    vi.advanceTimersByTime(6000);
    until = Date.now() + 60_000;
    expect(await get()).toBe(3);
    vi.advanceTimersByTime(6000);
    expect(await get()).toBe(3);
    vi.advanceTimersByTime(60_000);
    expect(await get()).toBe(4);
  });

  it("yuklash xato bersa, keyingi so'rov qaytadan urinadi", async () => {
    let fail = true;
    const get = shared(async () => { if (fail) throw new Error("baza"); return "ok"; }, { check: 5, version: async () => "1", freshUntil: () => Infinity });
    await expect(get()).rejects.toThrow("baza");
    fail = false;
    expect(await get()).toBe("ok");
  });
});
