import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } from "@zxing/library";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));

import { db } from "@/db";
import * as t from "@/db/schema";
import { barcodeBars, ownBarcode } from "@/lib/barcode";
import { onceUntilGone, sameCode } from "@/lib/scan";
import { findByCode } from "@/server/catalog";
import { fixture, receive, type Fixture } from "./helpers";

describe("yorliq kodi", () => {
  it("o'zimiz chiqargan yorliqni skaner to'g'ri o'qiydi", () => {
    for (const code of [ownBarcode(41), "4006381333931", "ABC-12"]) {
      const bits = `${"0".repeat(12)}${barcodeBars(code)}${"0".repeat(12)}`, width = bits.length * 3, height = 60;
      const gray = Uint8ClampedArray.from({ length: width * height }, (_, i) => (bits[Math.floor((i % width) / 3)] === "1" ? 0 : 255));
      const reader = new MultiFormatReader();
      reader.setHints(new Map<number, unknown>([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.CODE_128]]]));
      expect(reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, width, height)))).getText()).toBe(code);
    }
  });
  it("12 va 13 raqamli ko'rinish bitta kod", () => {
    expect(sameCode("036000291452", "0036000291452")).toBe(true);
    expect(sameCode("0036000291452", "036000291452")).toBe(true);
    expect(sameCode(null, "1")).toBe(false);
    expect(sameCode("4006381333931", "4006381333932")).toBe(false);
  });
  it("bitta yorliq ekranda turguncha bir marta sanaladi", () => {
    const isNew = onceUntilGone(1000);
    expect([isNew("a", 0), isNew("a", 500), isNew("a", 1400), isNew("a", 2500), isNew("b", 2600)]).toEqual([true, false, false, true, true]);
  });
});

describe("kod bo'yicha tovar", () => {
  let f: Fixture;
  beforeEach(async () => { f = await fixture(); await receive(f.storeA, f.v1, 2, 80_000); });
  it("sotuvdagi tovar topiladi, yashirilgani va begona kod topilmaydi", async () => {
    await db.update(t.productVariants).set({ barcode: ownBarcode(f.v1) }).where(eq(t.productVariants.id, f.v1));
    const found = await findByCode(ownBarcode(f.v1));
    expect(found?.variant).toMatchObject({ id: f.v1, stores: { [f.storeA]: 2 } });
    expect(await findByCode("4006381333931")).toBeNull();
    await db.update(t.products).set({ status: "hidden" });
    expect(await findByCode(ownBarcode(f.v1))).toBeNull();
  });
});
