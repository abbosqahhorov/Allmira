import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));

import { LANGS, type Lang } from "@/lib/i18n/core";
import { makeStaffT } from "@/lib/i18n/say";
import { STAFF } from "@/lib/i18n/staff";
import { STAFF_MESSAGES } from "@/lib/i18n/staff-messages";
import { STAFF_UI } from "@/lib/i18n/staff-ui";
import { SHOP_WORDS } from "@/server/i18n";
import { staffClientWords } from "@/server/staff-i18n";

const ALL: Record<string, readonly string[]> = { ...SHOP_WORDS, ...STAFF_MESSAGES, ...STAFF, ...STAFF_UI };
const translator = (lang: Lang) => makeStaffT(lang, new Map(Object.entries(ALL).map(([key, entry]) => [key, entry[LANGS.indexOf(lang) - 1]!])));

const files = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f}`);
const parse = (file: string) => ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const visit = (node: ts.Node, see: (n: ts.Node) => void) => { see(node); node.forEachChild((n) => visit(n, see)); };

/** Ifodadagi yozuvlar. Ichiga qo'yiladigan qiymat o'rnida namuna turadi */
function texts(node: ts.Node | undefined): string[] {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return [node.head.text + node.templateSpans.map((s) => (/formatSom/.test(s.expression.getText()) ? "5 so'm" : "5") + s.literal.text).join("")];
  if (ts.isConditionalExpression(node)) return [...texts(node.whenTrue), ...texts(node.whenFalse)];
  if (ts.isBinaryExpression(node) && /^(\?\?|\|\|)$/.test(node.operatorToken.getText())) return [...texts(node.left), ...texts(node.right)];
  return ts.isParenthesizedExpression(node) ? texts(node.expression) : [];
}
const wordy = (text: string) => /\p{L}{2}/u.test(text.replace(/\{\w+\}/g, ""));

describe("boshqaruv tillari", () => {
  const pages = [...files("src/app/boshqaruv"), ...files("src/components/admin")];

  it("har yozuvning ruschasi ham, inglizchasi ham bor", () => {
    const lost: string[] = [];
    const sent = staffClientWords("ru");
    for (const file of pages) {
      const source = parse(file);
      const inBrowser = source.text.startsWith('"use client"');
      visit(source, (n) => {
        if (!ts.isCallExpression(n) || !/^(t|t\.rich|\(await getT\(\)\))$/.test(n.expression.getText())) return;
        for (const key of texts(n.arguments[0])) if (wordy(key) && !(inBrowser ? key in sent : key in ALL)) lost.push(`${file}: ${key}`);
      });
    }
    expect(lost).toEqual([]);
  });

  it("belgilar tushib qolmagan, ko'plik shakllari to'liq", () => {
    const bad: string[] = [];
    const marks = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort().join();
    for (const [key, entry] of Object.entries({ ...STAFF_MESSAGES, ...STAFF, ...STAFF_UI } as typeof ALL)) {
      entry.forEach((text, i) => {
        const forms = [...text.matchAll(/\[([^\]]*\|[^\]]*)\]/g)].map((m) => m[1]!.split("|").length);
        if (!text || marks(text) !== marks(key) || forms.some((n) => n !== (i ? 2 : 3)) || (i === 1 && /[а-яё]/i.test(text))) bad.push(`${key} → ${text}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it("serverdan chiqadigan har bir xabar tarjima bo'ladi", () => {
    const lost: string[] = [];
    const say = { ru: translator("ru").say, en: translator("en").say };
    for (const file of [...files("src/server"), ...pages.filter((f) => /actions\.ts$/.test(f))]) {
      const source = parse(file);
      const found: string[] = [];
      visit(source, (n) => {
        if (ts.isNewExpression(n) && n.expression.getText() === "UserError") found.push(...texts(n.arguments?.[0]));
        if (ts.isPropertyAssignment(n) && /^(ok|error|message)$/.test(n.name.getText())) found.push(...texts(n.initializer));
        if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && /^(min|max|regex|refine|email|length|gte|lte|int|positive)$/.test(n.expression.name.text)) n.arguments.forEach((a) => found.push(...texts(a)));
      });
      for (const text of found) if (/\p{L}{2,}.* /u.test(text) && !/\n/.test(text) && (say.ru(text) === text || say.en(text) === text)) lost.push(`${file}: ${text}`);
    }
    expect([...new Set(lost)]).toEqual([]);
  });

  it("yig'ilgan gap, son, sana va ism to'g'ri chiqadi", () => {
    const ru = translator("ru"), en = translator("en");
    expect(ru("{n} ta buyurtma", { n: 1 })).toBe("1 заказ");
    expect(ru("{n} ta buyurtma", { n: 3 })).toBe("3 заказа");
    expect(ru("{n} ta buyurtma", { n: "1 205" })).toBe("1 205 заказов");
    expect(ru.say("12 ta buyurtma")).toBe("12 заказов");
    expect(en.say("1 ta buyurtma")).toBe("1 order");
    expect(en.say("24-dekabr, 10:05")).toMatch(/24.*Dec.*10:05|Dec.*24.*10:05/);
    expect(ru.say("Umida Karimova")).toBe("Umida Karimova");
    expect(translator("uz").say("12 ta buyurtma")).toBe("12 ta buyurtma");
  });
});
