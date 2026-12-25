import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({ lang: "uz" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-allmira-lang": request.lang }), cookies: async () => ({ get: () => undefined }) }));

import { db } from "@/db";
import * as t from "@/db/schema";
import { localPath, splitPath } from "@/lib/i18n/core";
import { searchCatalog } from "@/server/search";
import { getProductDetails } from "@/server/catalog";
import { builtIn, tFor } from "@/server/i18n";
import { countMissing, listPhrases, saveTranslations } from "@/server/translations";
import { fixture, receive, type Fixture } from "./helpers";

/** Bularni faqat xodim ko'radi, tarjimasi boshqaruv ro'yxatida */
const STAFF_ONLY = new Set([
  "“5” holatidan “5”ga o'tkazib bo'lmaydi", "Sababini yozing", "Avval kuryer yoki yetkazish xizmatini tanlang", "Olib ketish kodi to'g'ri kelmadi",
  "Qaytgan tovarni do'kon xodimi qabul qiladi", "Bu buyurtmada qaytadigan tovar yo'q", "Bunga ruxsatingiz yo'q", "Bu buyurtmaga hozir kuryer biriktirib bo'lmaydi",
  "Kuryer topilmadi", "Yig'ilgan buyurtma do'konini o'zgartirib bo'lmaydi", "Do'kon topilmadi", "Faqat o'z do'koningizda almashtirasiz", "5 5da yetarli emas",
  "Bu so'rov allaqachon ko'rib chiqilgan", "Avval so'rovni tasdiqlang", "Buni egasi yoki operator qiladi", "Bu xabar yopilgan", "Sharh topilmadi", "Javobni yozing", "Savol topilmadi",
]);

let f: Fixture;
beforeEach(async () => { f = await fixture(); request.lang = "uz"; });

describe("sayt tillari", () => {
  it("manzil: o'zbekcha old qo'shimchasiz, qolganlari /ru va /en bilan", () => {
    expect(localPath("uz", "/t/palto")).toBe("/t/palto");
    expect(localPath("ru", "/")).toBe("/ru");
    expect(localPath("en", "/t/palto")).toBe("/en/t/palto");
    expect(splitPath("/ru/t/palto")).toEqual({ lang: "ru", path: "/t/palto" });
    expect(splitPath("/ru")).toEqual({ lang: "ru", path: "/" });
    expect(splitPath("/rubashka")).toEqual({ lang: "uz", path: "/rubashka" });
  });

  it("ruscha son bilan so'z to'g'ri kelishadi", () => {
    const days = (lang: "ru" | "en", n: number) => tFor(lang).days({ daysMin: n, daysMax: n });
    expect([1, 2, 5, 11, 21, 22].map((n) => days("ru", n))).toEqual(["1 день", "2 дня", "5 дней", "11 дней", "21 день", "22 дня"]);
    expect([1, 2].map((n) => days("en", n))).toEqual(["1 day", "2 days"]);
  });

  it("xaridorga chiqadigan har bir xato ikkala tilda ham bor", () => {
    const lost: string[] = [];
    for (const name of ["orders", "exchanges", "inquiries", "limits", "photo-search", "reviews", "customer-auth", "customer-session"]) {
      const code = readFileSync(`src/server/${name}.ts`, "utf8");
      for (const [, raw] of code.matchAll(/(?:UserError\(|(?:min|max|regex|refine|length|enum)\([^"`\n]*?|(?:message|error): )("(?:[^"\\]|\\.)*"|`[^`]*`)/g)) {
        const text = raw!.slice(1, -1).replace(/\$\{formatSom[^}]*\}/g, "5 so'm").replace(/\$\{[^}]*\}/g, "5");
        // Bitta so'z ("cash") xabar emas, ichki qiymat
        if (text.includes(" ") && !STAFF_ONLY.has(text) && !(builtIn("ru", text) && builtIn("en", text))) lost.push(`${name}: ${text}`);
      }
    }
    expect(lost).toEqual([]);
  });

  it("egasi yozgan tarjima saytda chiqadi, o'chirsa o'zbekchasi qaytadi", async () => {
    await db.update(t.products).set({ name: "Bahorgi libos" }).where(eq(t.products.id, f.productId));
    await receive(f.storeA, f.v1, 1, 100);
    const before = await countMissing();
    await saveTranslations(f.owner, [{ source: "Bahorgi libos", lang: "ru", text: "Весенний наряд" }]);
    // Inglizchasi hali yo'q: ro'yxatda qoladi
    expect((await countMissing()).tovarlar).toBe(before.tovarlar);
    expect((await listPhrases("tovarlar")).find((p) => p.source === "Bahorgi libos")).toMatchObject({ missing: true, texts: { ru: "Весенний наряд", en: "" } });

    expect((await getProductDetails("koylak"))!.name).toBe("Bahorgi libos");
    request.lang = "ru";
    expect((await getProductDetails("koylak"))!.name).toBe("Весенний наряд");
    expect((await searchCatalog("весенний")).cards.map((c) => c.productId)).toEqual([f.productId]);
    expect((await searchCatalog("bahorgi")).cards.map((c) => c.productId)).toEqual([f.productId]);
    request.lang = "en";
    expect((await getProductDetails("koylak"))!.name).toBe("Bahorgi libos");

    await saveTranslations(f.owner, [{ source: "Bahorgi libos", lang: "ru", text: " " }]);
    request.lang = "ru";
    expect((await getProductDetails("koylak"))!.name).toBe("Bahorgi libos");
  });

  it("tarjimani faqat egasi yozadi, {kun} kabi belgi tushib qolmaydi", async () => {
    await expect(saveTranslations(f.sellerA, [{ source: "a", lang: "ru", text: "b" }])).rejects.toThrow();
    await expect(saveTranslations(f.owner, [{ source: "{kun} kun ichida", lang: "ru", text: "скоро" }])).rejects.toThrow("{kun}");
    await saveTranslations(f.owner, [{ source: "{kun} kun ichida", lang: "ru", text: "за {kun} дн." }]);
    expect(await db.$count(t.translations)).toBe(1);
  });

  it("raqam va o'lchamlar tarjima ro'yxatiga tushmaydi", async () => {
    const all = (await Promise.all((["tovarlar", "bolimlar", "sayt"] as const).map(listPhrases))).flat().map((p) => p.source);
    expect(all).not.toContain("Allmira");
    expect(all.filter((x) => /^[\d\s–-]+$/.test(x) || x === "XL")).toEqual([]);
  });
});
