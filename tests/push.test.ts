import { createECDH, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const box = vi.hoisted(() => ({ sent: [] as { to: string; note: { title: string; body: string; url: string } }[], gone: new Set<string>() }));
vi.mock("web-push", async (original) => ({
  ...(await original<typeof import("web-push")>()),
  sendNotification: async (sub: { endpoint: string }, payload: string) => {
    if (box.gone.has(sub.endpoint)) throw Object.assign(new Error("gone"), { statusCode: 410 });
    box.sent.push({ to: sub.endpoint, note: JSON.parse(payload) });
  },
}));

import { db } from "@/db";
import * as t from "@/db/schema";
import { isPushEndpoint, pushSchema, type PushDevice } from "@/lib/push";
import { alertCourier, alertNewOrder } from "@/server/alerts";
import { tellOrder } from "@/server/customer-news";
import { assignCourier, changeStatus } from "@/server/orders";
import { dropDevice, followOrder, followWork, pushKey } from "@/server/push";
import { openFor, signOut } from "@/server/staff-auth";
import { fixture, order, receive, type Fixture } from "./helpers";

const device = (name: string): PushDevice => {
  const pair = createECDH("prime256v1"); pair.generateKeys();
  return { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: pair.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") } };
};
const got = (name: string) => box.sent.filter((s) => s.to.endsWith(`/${name}`)).map((s) => s.note);
const visit = { ip: "10.0.0.9", userAgent: "" };

let f: Fixture;
beforeEach(async () => { f = await fixture(); box.sent = []; box.gone.clear(); await receive(f.storeA, f.v1, 5, 80_000); });

describe("qurilma manzili", () => {
  it("faqat brauzerlarning xabar xizmati qabul qilinadi", () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a", "https://db5p.notify.windows.com/w/?token=a"]) expect(isPushEndpoint(ok), ok).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/a", "https://fcm.googleapis.com:8080/a", "https://fcm.googleapis.com.evil.uz/a", "https://evil.uz/fcm.googleapis.com", "https://a@web.push.apple.com/", "https://evilpush.apple.com/", "https://127.0.0.1/", "salom"]) expect(isPushEndpoint(bad), bad).toBe(false);
    expect(pushSchema.safeParse(device("a")).success).toBe(true);
    expect(pushSchema.safeParse({ ...device("a"), keys: { p256dh: "qisqa", auth: "x" } }).success).toBe(false);
  });
  it("kalit bir marta yaratiladi", async () => {
    const [a, b] = await Promise.all([pushKey(), pushKey()]);
    expect(a).toBe(b);
    expect(await pushKey()).toBe(a);
  });
});

describe("xaridor qurilmasi", () => {
  it("faqat kuzatayotgan buyurtmasi xabarini o'z tilida oladi, to'xtatsa bormaydi", async () => {
    const mine = await order(f), other = await order(f);
    expect(await followOrder(device("ali"), mine.token, "ru", "10.0.0.1")).toBe(true);
    expect(await followOrder(device("ali"), crypto.randomUUID(), "ru", "10.0.0.1")).toBe(false);
    for (const o of [mine, other]) { await changeStatus(f.owner, o.id, "confirmed"); await tellOrder({ id: o.id }); }
    expect(got("ali")).toHaveLength(1);
    expect(got("ali")[0]).toMatchObject({ title: expect.stringContaining(`№ ${mine.id}`), url: `/ru/buyurtma/${mine.token}` });
    expect(got("ali")[0]!.title).not.toContain("Tasdiqlandi");
    await dropDevice(device("ali").endpoint);
    await tellOrder({ id: mine.id });
    expect(got("ali")).toHaveLength(1);
  });
  it("ilova olib tashlangan bo'lsa, qurilma o'chiriladi", async () => {
    const { id, token } = await order(f);
    await followOrder(device("eski"), token, "uz", "10.0.0.1");
    box.gone.add(device("eski").endpoint);
    await tellOrder({ id });
    expect(await db.select().from(t.pushSubs)).toHaveLength(0);
  });
});

describe("xodim qurilmasi", () => {
  const enter = async (staffId: number, name: string) => { const token = await openFor(staffId, visit); await followWork(device(name), token); return token; };
  it("yangi buyurtma egasi va shu do'kon xodimiga boradi, mijoz ma'lumoti yozilmaydi", async () => {
    await enter(f.owner.id, "egasi"); await enter(f.sellerA.id, "a"); await enter(f.sellerB.id, "b"); await enter(f.courier.id, "kuryer");
    const { token } = await order(f);
    await alertNewOrder(token);
    expect(box.sent.map((s) => s.to.split("/").pop()).sort()).toEqual(["a", "egasi"]);
    expect(JSON.stringify(box.sent)).not.toMatch(/Malika|Navoiy|901234567/);
  });
  it("biriktirilgan buyurtma faqat o'sha kuryerga boradi; chiqsa yoki muddati tugasa, bormaydi", async () => {
    const session = await enter(f.courier.id, "k1"); await enter(f.courier2.id, "k2");
    const { id } = await order(f);
    await changeStatus(f.owner, id, "confirmed");
    await assignCourier(f.owner, id, f.courier.id);
    await alertCourier(id);
    expect(box.sent.map((s) => s.to.split("/").pop())).toEqual(["k1"]);
    await signOut(session);
    await alertCourier(id);
    await assignCourier(f.owner, id, f.courier2.id);
    await db.update(t.staffSessions).set({ expiresAt: new Date(0) }).where(eq(t.staffSessions.staffId, f.courier2.id));
    await alertCourier(id);
    expect(box.sent).toHaveLength(1);
  });
  it("bitta qurilma ham xodimniki, ham xaridorniki bo'lsa, ikkalasi ham ishlaydi", async () => {
    const { id, token } = await order(f);
    await followOrder(device("bir"), token, "en", "10.0.0.1");
    await enter(f.owner.id, "bir");
    await alertNewOrder(token); await tellOrder({ id });
    expect(got("bir").map((n) => n.url).sort()).toEqual([`/boshqaruv/buyurtmalar/${id}`, `/en/buyurtma/${token}`]);
  });
});
