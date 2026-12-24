import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { dropSecond } from "@/server/people";
import { base32, codeAt, confirmSecond, currentStep, finishSignIn, secondState, startSecond, stopSecond } from "@/server/second-code";
import { findSession, hashPassword, setPassword, signIn } from "@/server/staff-auth";
import { fixture, type Fixture } from "./helpers";

const PASSWORD = "juda-maxfiy-parol";
const visit = { ip: "10.0.0.1", userAgent: "test" };
let f: Fixture;
beforeEach(async () => {
  f = await fixture();
  await db.update(t.staff).set({ passwordHash: await hashPassword(PASSWORD) }).where(eq(t.staff.id, f.sellerA.id));
});

/** Yoqadi. Yoqishda joriy oraliq kodi ishlatiladi, keyingi kirishga navbatdagisi kerak */
async function turnOn() {
  const { secret } = await startSecond(f.sellerA, PASSWORD, visit);
  const spares = await confirmSecond(f.sellerA, codeAt(secret, currentStep()), visit);
  return { spares, next: codeAt(secret, currentStep() + 1) };
}
const enter = async () => {
  const entry = await signIn("xodim-a", PASSWORD, visit);
  if (!("challenge" in entry)) throw new Error("kod so'ralmadi");
  return entry.challenge;
};

describe("ikkinchi kod", () => {
  it("RFC 6238 namunalariga mos", () => {
    const secret = base32(Buffer.from("12345678901234567890"));
    expect([59, 1111111109, 2000000000].map((s) => codeAt(secret, Math.floor(s / 30)))).toEqual(["287082", "081804", "279037"]);
  });

  it("yoqilganda parolning o'zi yetmaydi, kod bir marta o'tadi", async () => {
    const { next } = await turnOn();
    const first = await enter(), second = await enter();
    expect(await findSession(first)).toBeNull();
    expect(await findSession(await finishSignIn(first, next, visit))).toMatchObject({ id: f.sellerA.id });
    await expect(finishSignIn(second, next, visit)).rejects.toThrow("noto'g'ri yoki eskirgan");
    await expect(finishSignIn(first, next, visit)).rejects.toThrow("Vaqt o'tib ketdi");
  });

  it("zaxira kod bir marta ishlaydi", async () => {
    const { spares } = await turnOn();
    expect(new Set(spares).size).toBe(8);
    await finishSignIn(await enter(), spares[0]!.toLowerCase(), visit);
    expect(await secondState(f.sellerA.id)).toEqual({ spares: 7 });
    await expect(finishSignIn(await enter(), spares[0]!, visit)).rejects.toThrow("noto'g'ri yoki eskirgan");
  });

  it("5 ta xatodan keyin to'g'ri kod ham o'tmaydi, bir vaqtda yuborilsa ham", async () => {
    const { spares } = await turnOn();
    const challenge = await enter();
    const tries = await Promise.allSettled(Array.from({ length: 12 }, () => finishSignIn(challenge, "AAAA", visit)));
    expect(tries.filter((r) => r.status === "rejected" && String(r.reason).includes("eskirgan")).length).toBeLessThanOrEqual(5);
    await expect(finishSignIn(challenge, spares[0]!, visit)).rejects.toThrow("15 daqiqa");
  });

  it("sozlash tugamaguncha kirishga ta'sir qilmaydi, parolsiz boshlanmaydi", async () => {
    await expect(startSecond(f.sellerA, "xato", visit)).rejects.toThrow("Hozirgi parol");
    await startSecond(f.sellerA, PASSWORD, visit);
    expect(await signIn("xodim-a", PASSWORD, visit)).toHaveProperty("token");
  });

  it("yoqish va parol almashtirish boshqa kirishlarni yopadi", async () => {
    const entry = await signIn("xodim-a", PASSWORD, visit);
    const { spares } = await turnOn();
    expect(await findSession((entry as { token: string }).token)).toBeNull();
    const challenge = await enter();
    await setPassword(f.sellerA.id, "yangi-maxfiy-parol");
    await expect(finishSignIn(challenge, spares[0]!, visit)).rejects.toThrow("Vaqt o'tib ketdi");
  });

  it("kod bilan o'zi, kodsiz faqat egasi o'chiradi", async () => {
    const { spares } = await turnOn();
    await expect(stopSecond(f.sellerA, "000000x", visit)).rejects.toThrow();
    await expect(dropSecond(f.sellerB, f.sellerA.id)).rejects.toThrow();
    await stopSecond(f.sellerA, spares[0]!, visit);
    expect(await signIn("xodim-a", PASSWORD, visit)).toHaveProperty("token");
    await turnOn();
    await dropSecond(f.owner, f.sellerA.id);
    expect(await secondState(f.sellerA.id)).toBeNull();
  });
});
