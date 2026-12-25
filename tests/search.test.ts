import { describe, expect, it } from "vitest";
import { buildIndex, find, fitsAge, fold, otherKeyboard, readWish, words, type Field } from "@/lib/search";

const NAMES: [name: string, ru: string, category: string, color: string, facts?: string][] = [
  ["Jun palto", "Шерстяное пальто", "Ustki kiyim", "Bej", "Jun Qish"],
  ["Atlas ko'ylak", "Атласное платье", "Ko'ylak", "Qizil", "Atlas Butun yil"],
  ["Issiq kurtka", "Тёплая куртка", "Ustki kiyim", "Ko'k", "Poliester Qish Kapyushoni bor"],
  ["Keng jinsi shim", "Широкие джинсы", "Shim va jinsi", "Ko'k", "Paxta"],
  ["Charm sumka", "Кожаная сумка", "Sumka", "Qora", "Charm"],
  ["Issiq kombinezon", "Тёплый комбинезон", "Kombinezon", "Oq", "Paxta Bo'sh"],
];
const docs = NAMES.map(([name, ru, category, color, facts]): Field[] => [
  { weight: 10, texts: [name, ru] }, { weight: 7, texts: [category] }, { weight: 7, texts: [color] }, { weight: 4, texts: facts ? [facts] : [] },
]);
const index = buildIndex(docs, [["dublyonka", "palto"]]);
const names = (query: string, typing = false) => find(index, readWish(query).rest, typing).docs.map((d) => NAMES[d.doc]![0]);

describe("so'zning bir xil ko'rinishi", () => {
  it("kirill, lotin va tutuq belgisi farq qilmaydi", () => {
    expect(new Set(["Кўйлак", "ko'ylak", "KOʻYLAK", "koylak"].map(fold)).size).toBe(1);
    expect(fold("Қизил шарф")).toBe(fold("qizil sharf"));
    expect(fold("енги")).toBe("yengi");
  });
  it("almashtirilmagan klaviaturani o'giradi", () => {
    expect(otherKeyboard("rehnrf")).toBe("куртка");
    expect(otherKeyboard("лгкелф")).toBe("kurtka");
  });
});

describe("topish", () => {
  it.each([
    ["ko'ylak", "Atlas ko'ylak"], ["кўйлак", "Atlas ko'ylak"], ["ko'ylaklar", "Atlas ko'ylak"], ["ko'ylagi", "Atlas ko'ylak"], ["платья", "Atlas ko'ylak"], ["dresses", "Atlas ko'ylak"],
    ["qizil ko'ylak", "Atlas ko'ylak"], ["ko'ylak qizil", "Atlas ko'ylak"], ["красное платье", "Atlas ko'ylak"],
    ["пуховик", "Issiq kurtka"], ["qishki kurtka", "Issiq kurtka"], ["куртки", "Issiq kurtka"], ["paxtali shim", "Keng jinsi shim"], ["джинсы", "Keng jinsi shim"], ["dublyonka", "Jun palto"],
  ])("%s", (query, first) => expect(names(query)[0]).toBe(first));

  it("imlo xatosini tuzatadi va nimaga tuzatganini aytadi", () => {
    for (const [query, first] of [["kurtqa", "Issiq kurtka"], ["kuylak", "Atlas ko'ylak"], ["palta", "Jun palto"], ["сумкка", "Charm sumka"], ["kombenizon", "Issiq kombinezon"], ["пальтто", "Jun palto"]] as const) {
      expect([query, names(query)[0]]).toEqual([query, first]);
    }
    expect(find(index, words("kurtqa")).fixed).toBe("kurtka");
    expect(find(index, words("kurtka")).fixed).toBeNull();
  });
  it("ma'nosiz yozuvga hech narsa chiqarmaydi", () => {
    expect(names("asdfghjkl")).toEqual([]);
    expect(names("televizor")).toEqual([]);
  });
  it("qiz yozilganda qizil chiqmaydi, yozilayotganda esa chiqadi", () => {
    expect(names("pal", true)).toContain("Jun palto");
    const two = buildIndex([[{ weight: 7, texts: ["Qizlar"] }], [{ weight: 7, texts: ["Qizil"] }]]);
    expect(find(two, words("qiz")).docs.map((d) => d.doc)).toEqual([0]);
    expect(find(two, words("qiz"), true).docs).toHaveLength(2);
  });
  it("hamma so'zga mos tovar bo'lmasa, yaqinini chiqarib, shuni aytadi", () => {
    const found = find(index, words("qizil sumka"));
    expect(found.near).toBe(true);
    expect(found.docs.map((d) => NAMES[d.doc]![0]).sort()).toEqual(["Atlas ko'ylak", "Charm sumka"]);
  });
  it("umumiy so'z talab qilinmaydi", () => expect(names("chiroyli palto modeli")).toEqual(["Jun palto"]));
});

describe("gapdagi shartlar", () => {
  const price = (q: string) => { const w = readWish(q); return [w.priceFrom, w.priceTo]; };
  it.each([
    ["kurtka 300 minggacha", null, 300_000], ["kurtka 300 ming gacha", null, 300_000], ["куртка до 300 тысяч", null, 300_000], ["куртка 300 минггача", null, 300_000], ["dress under 250k", null, 250_000],
    ["300 000 so'mgacha", null, 300_000], ["200 mingdan 400 minggacha", 200_000, 400_000], ["200-400 ming", 200_000, 400_000], ["от 200 до 400 тыс", 200_000, 400_000], ["500 mingdan yuqori", 500_000, null], ["1 mln gacha palto", null, 1_000_000],
  ])("%s", (q, from, to) => {
    expect(price(q)).toEqual([from, to]);
  });
  it("yosh, chegirma va arzon", () => {
    const wish = readWish("5 yoshga qishki kurtka 300 minggacha");
    expect(wish).toMatchObject({ age: { from: 5, to: 5, months: false }, priceTo: 300_000 });
    expect(wish.rest.map((x) => x.w)).toEqual(["qishki", "kurtka"]);
    expect(readWish("платье на 7 лет").age).toEqual({ from: 7, to: 7, months: false });
    expect(readWish("6-9 oylik bodi").age).toEqual({ from: 6, to: 9, months: true });
    expect(readWish("chegirmadagi arzon yangi palto")).toMatchObject({ sale: true, cheap: true, fresh: true });
    expect(["98", "104", "116", "128"].filter((x) => fitsAge(x, { from: 5, to: 5, months: false }))).toEqual(["116"]);
    expect(["62", "68", "74", "80"].filter((x) => fitsAge(x, { from: 6, to: 9, months: true }))).toEqual(["68", "74"]);
  });
});
