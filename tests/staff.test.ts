import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { createProduct, getProductForAdmin, setProductStatus, updateProduct } from "@/server/products";
import { findSession, hashPassword, setPassword, signIn as start, signOut, type Visit } from "@/server/staff-auth";
import { fixture, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); });
const signIn = async (login: string, password: string, visit: Visit) => {
  const entry = await start(login, password, visit);
  if (!("token" in entry)) throw new Error("ikkinchi kod so'raldi");
  return entry.token;
};
const context = { ip: "10.0.0.1", userAgent: "test" };

describe("xodim kirishi", () => {
  beforeEach(async () => {
    await db.update(t.staff).set({ passwordHash: await hashPassword("juda-maxfiy-parol") }).where(eq(t.staff.login, "egasi"));
  });

  it("to'g'ri parol bilan ochiladi, chiqqanda yopiladi", async () => {
    const token = await signIn(" Egasi ", "juda-maxfiy-parol", context);
    expect(await findSession(token)).toMatchObject({ role: "owner" });
    await signOut(token);
    expect(await findSession(token)).toBeNull();
  });

  it("ishdan ketgan xodimning kirishi darhol yopiladi", async () => {
    const token = await signIn("egasi", "juda-maxfiy-parol", context);
    await db.update(t.staff).set({ isActive: false }).where(eq(t.staff.login, "egasi"));
    expect(await findSession(token)).toBeNull();
    await expect(signIn("egasi", "juda-maxfiy-parol", context)).rejects.toThrow("noto'g'ri");
  });

  it("parol almashganda boshqa qurilmalar chiqariladi", async () => {
    const old = await signIn("egasi", "juda-maxfiy-parol", context);
    const current = await signIn("egasi", "juda-maxfiy-parol", context);
    await setPassword(f.owner.id, "yangi-maxfiy-parol", current);
    expect(await findSession(old)).toBeNull();
    expect(await findSession(current)).not.toBeNull();
  });

  it("5 ta xatodan keyin to'g'ri parol ham o'tmaydi", async () => {
    for (let i = 0; i < 5; i++) await expect(signIn("egasi", "xato", context)).rejects.toThrow("noto'g'ri");
    await expect(signIn("egasi", "juda-maxfiy-parol", context)).rejects.toThrow("15 daqiqa");
  });
});

describe("tovar", () => {
  async function axes() {
    const [color, size] = await db
      .insert(t.attributes)
      .values([{ slug: "rang", name: "Rang", isVisual: true }, { slug: "razmer", name: "Razmer" }])
      .returning();
    await db.insert(t.categoryAttributes).values([color, size].map((a, sort) => ({ categoryId: f.categoryId, attributeId: a!.id, isVariant: true, sort })));
    const values = await db
      .insert(t.attributeValues)
      .values([
        { attributeId: color!.id, value: "Qizil" }, { attributeId: color!.id, value: "Ko'k" },
        ...["S", "M", "L"].map((value) => ({ attributeId: size!.id, value })),
      ])
      .returning();
    return values.map((v) => v.id);
  }
  const base = () => ({ name: "Yangi ko'ylak", description: "", categoryId: f.categoryId, price: 200_000 });

  it("3 razmer va 2 rangdan 6 ta variant ochadi, suratsiz saytga chiqmaydi", async () => {
    const id = await createProduct(f.owner, { ...base(), valueIds: await axes() });
    const product = await getProductForAdmin(id);
    expect(product!.status).toBe("draft");
    expect(product!.variants).toHaveLength(6);
    expect(new Set(product!.variants.map((v) => v.label)).size).toBe(6);
    await expect(setProductStatus(f.owner, id, "active")).rejects.toThrow("surat");
  });

  it("razmer tanlanmasa xato beradi, xodim tovar qo'sha olmaydi", async () => {
    const ids = await axes();
    await expect(createProduct(f.owner, { ...base(), valueIds: ids.slice(0, 2) })).rejects.toThrow("Razmer");
    await expect(createProduct(f.sellerA, { ...base(), valueIds: ids })).rejects.toThrow("ruxsat");
  });

  it("narx o'zgarsa, eski va yangi narx kim o'zgartirgani bilan yoziladi", async () => {
    const variant = { id: f.v1, price: 150_000, salePrice: 130_000, barcode: "" };
    await updateProduct(f.owner, f.productId, { name: "Ko'ylak", description: "", variants: [variant] });
    await updateProduct(f.owner, f.productId, { name: "Ko'ylak 2", description: "", variants: [variant] });
    const history = await db.select().from(t.priceHistory).where(eq(t.priceHistory.variantId, f.v1)).orderBy(t.priceHistory.id);
    expect(history).toHaveLength(2);
    expect(history[1]).toMatchObject({ oldPrice: 120_000, newPrice: 150_000, newSalePrice: 130_000, staffId: f.owner.id });
    await expect(db.execute(sql`delete from price_history`)).rejects.toThrow();
  });

  it("yangi chegirma eskisining tugagan muddatini olmaydi", async () => {
    const save = (salePrice: number) =>
      updateProduct(f.owner, f.productId, { name: "Ko'ylak", description: "", variants: [{ id: f.v1, price: 120_000, salePrice, barcode: "" }] });
    const until = async () =>
      (await db.select({ until: t.productVariants.saleUntil }).from(t.productVariants).where(eq(t.productVariants.id, f.v1)))[0]!.until;
    await db.update(t.productVariants).set({ salePrice: 100_000, saleUntil: new Date(0) }).where(eq(t.productVariants.id, f.v1));
    await save(100_000);
    expect(await until()).toEqual(new Date(0));
    await save(90_000);
    expect(await until()).toBeNull();
  });

  it("bir shtrix-kod ikki tovarga yozilmaydi", async () => {
    const variants = [f.v1, f.v2].map((id) => ({ id, price: 120_000, salePrice: null, barcode: "478001" }));
    await expect(updateProduct(f.owner, f.productId, { name: "Ko'ylak", description: "", variants })).rejects.toThrow("shtrix-kod");
  });
});
