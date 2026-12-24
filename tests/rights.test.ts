import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { can, type Actor } from "@/server/actor";
import { sectionFor } from "@/server/analytics";
import { acceptCash } from "@/server/cash";
import { changeBonus } from "@/server/bonus";
import { reprice } from "@/server/marketing";
import { assignCourier, changeStatus } from "@/server/orders";
import { listStaff, removeStaff, saveRights, updateStaff } from "@/server/people";
import { savePromo } from "@/server/promo";
import { lastDays } from "@/server/reports";
import { canOpen, ROLE_RIGHTS } from "@/lib/rights";
import { deliver, fixture, order, receive, type Fixture } from "./helpers";

let f: Fixture;
beforeEach(async () => { f = await fixture(); await receive(f.storeA, f.v1, 10, 80_000); });
const fresh = async (who: Actor) => (await db.select().from(t.staff).where(eq(t.staff.id, who.id)))[0]! as Actor;

describe("xodim huquqlari", () => {
  it("egasi qo'shgan huquq ishlaydi, olgani ishlamaydi, faqat farqi saqlanadi", async () => {
    const price = (who: Actor) => reprice(who, { productIds: [f.productId], kind: "price", unit: "sum", value: 10_000, from: "", until: "" } as never);
    await expect(price(f.sellerA)).rejects.toThrow("ruxsat");
    await saveRights(f.owner, f.sellerA.id, ["qoldiq", "narx", "yo'q-huquq"]);
    const now = await fresh(f.sellerA);
    expect(now.rights).toEqual({ almashtirish: false, kassa: false, narx: true });
    expect([can(now, "narx"), can(now, "kassa"), can(now, "qoldiq")]).toEqual([true, false, true]);
    expect([canOpen(now, "/chegirmalar"), canOpen(now, "/kassa"), canOpen(now, "/xodimlar")]).toEqual([true, false, false]);
    await deliver(f, (await order(f)).id);
    await expect(acceptCash(now, { courierId: f.courier.id, storeId: f.storeA, amount: 1000, note: "x" })).rejects.toThrow("ruxsat");
    const [log] = await db.select().from(t.auditLog).where(eq(t.auditLog.action, "rights_changed"));
    expect(JSON.stringify(log!.details)).toContain("Narx va chegirmani o'zgartirish");
    await saveRights(f.owner, f.sellerA.id, ROLE_RIGHTS.seller);
    expect((await fresh(f.sellerA)).rights).toEqual({});
  });

  it("huquqni faqat egasi beradi, o'ziga va boshqa egasiga tegmaydi, kuryerga do'kon ishi berilmaydi", async () => {
    await expect(saveRights(f.sellerA, f.sellerB.id, ["narx"])).rejects.toThrow();
    await expect(saveRights(f.owner, f.owner.id, [])).rejects.toThrow("O'zingiz");
    await saveRights(f.owner, f.courier.id, ["kassa", "hisobot"]);
    expect((await fresh(f.courier)).rights).toEqual({ hisobot: true });
  });

  it("lavozim almashsa, alohida huquqlar bekor bo'ladi", async () => {
    await saveRights(f.owner, f.sellerA.id, ["narx"]);
    await updateStaff(f.owner, f.sellerA.id, { fullName: "Xodim A", phone: "", role: "operator", storeId: null });
    expect(await fresh(f.sellerA)).toMatchObject({ role: "operator", rights: {} });
  });

  it("promo va bonus huquqsiz o'zgarmaydi", async () => {
    await expect(savePromo(f.sellerA, null, { code: "SALOM" } as never)).rejects.toThrow("ruxsat");
    await expect(changeBonus(f.sellerA, 1, 100, "x")).rejects.toThrow("ruxsat");
  });

  it("olingan narxni ko'rmaydigan xodimga hisobotda foyda umuman yuborilmaydi", async () => {
    await deliver(f, (await order(f)).id);
    await saveRights(f.owner, f.sellerA.id, ["hisobot"]);
    const now = await fresh(f.sellerA);
    for (const id of ["savdo", "qayerda", "tovarlar", "xodimlar", "reklama", "bonus"] as const) {
      const section = await sectionFor(now, id, lastDays(7), { tartib: "foyda" });
      expect(JSON.stringify([section.kpis.map((k) => k.name), section.tables.map((x) => x.columns)])).not.toMatch(/"[^"]*(foyda|Foyda)/);
      for (const x of section.tables) for (const r of x.rows) expect(r).toHaveLength(x.columns.length);
    }
  });
});

describe("xodimni o'chirish", () => {
  it("ishi yo'g'i butunlay o'chadi, ishi borining nomi tarixda qoladi, logini bo'shaydi", async () => {
    expect(await removeStaff(f.owner, f.sellerB.id)).toBe(true);
    const { id } = await order(f);
    await changeStatus({ ...f.sellerA, role: "operator", rights: {} } as Actor, id, "confirmed");
    expect(await removeStaff(f.owner, f.sellerA.id)).toBe(false);
    expect((await listStaff()).map((p) => p.login)).not.toContain("xodim-a");
    const [row] = await db.select().from(t.staff).where(eq(t.staff.id, f.sellerA.id));
    expect(row).toMatchObject({ fullName: "Xodim A", isActive: false, phone: "" });
    expect(row!.login).not.toBe("xodim-a");
    await expect(removeStaff(f.owner, f.sellerA.id)).rejects.toThrow("topilmadi");
  });

  it("tugamagan buyurtmasi yoki puli bor kuryer o'chmaydi", async () => {
    const { id } = await order(f);
    await changeStatus(f.owner, id, "confirmed");
    await assignCourier(f.owner, id, f.courier.id);
    await expect(removeStaff(f.owner, f.courier.id)).rejects.toThrow("tugamagan");
    await changeStatus(f.owner, id, "picked");
    await changeStatus(f.owner, id, "in_transit");
    await changeStatus(f.courier, id, "delivered");
    await expect(removeStaff(f.owner, f.courier.id)).rejects.toThrow("pul");
  });
});
