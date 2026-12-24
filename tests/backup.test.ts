import { rm } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import * as t from "@/db/schema";
import { backupNow, backupProblem, listBackups, makeBackup, outdated, readBackupFile } from "@/server/backup";
import { restoreBackup } from "@/server/restore";
import { deliver, fixture, order, receive, type Fixture } from "./helpers";
import { testDatabaseUrl } from "./test-url";

const FOLDER = "/tmp/allmira-zaxira-sinov";
const spare = new URL(testDatabaseUrl());
spare.pathname = "/allmira_restore_test";
let f: Fixture;

beforeAll(async () => {
  process.env.STORAGE_DIR = FOLDER;
  await db.execute(sql`drop database if exists allmira_restore_test`);
  await db.execute(sql`create database allmira_restore_test`);
});
afterAll(async () => { await rm(FOLDER, { recursive: true, force: true }); });
beforeEach(async () => { await rm(FOLDER, { recursive: true, force: true }); f = await fixture(); });

describe("zaxira nusxa", () => {
  it("nusxa bo'sh bazaga aynan qaytadi, keyin yangi buyurtma raqami davom etadi", async () => {
    await receive(f.storeA, f.v1, 5, 50_000);
    const { token } = await order(f);
    const [row] = await db.select().from(t.orders);
    await deliver(f, row!.id);
    // Bo'lim ichidagi bo'lim raqami kichikroq bo'lsa ham qaytadi
    const [parent] = await db.insert(t.categories).values({ slug: "ota", name: "Ota; \"qo'shtirnoq\"\nqator" }).returning();
    await db.update(t.categories).set({ parentId: parent!.id }).where(sql`id = ${f.categoryId}`);
    await db.insert(t.settings).values({ key: "telegram", value: { token: "maxfiy-kalit" } });

    const state = await backupNow(f.owner);
    expect(state).toMatchObject({ ok: true });
    const file = (await readBackupFile(state.name!))!;
    const pool = new Pool({ connectionString: spare.href, max: 2 });
    try {
      const { counts } = await restoreBackup(pool, file);
      expect(counts.orders).toBe(1);
      const content = async (q: (text: string) => Promise<{ rows: unknown[] }>, table: string) => (await q(`select to_json(x)::text as x from "${table}" x order by 1`)).rows;
      const tables = (await pool.query<{ name: string }>("select tablename as name from pg_tables where schemaname = 'public'")).rows.map((r) => r.name);
      for (const name of tables.filter((n) => !["settings", "rate_events", "audit_log", "staff_sessions"].includes(n))) {
        expect(await content((q) => pool.query(q), name), name).toEqual(await content((q) => db.execute(sql.raw(q)), name));
      }
      expect((await pool.query("select 1 from settings where key = 'telegram'")).rowCount).toBe(0);
      expect((await pool.query("select token from orders")).rows).toEqual([{ token }]);
      const next = await pool.query("insert into brands(name) values ('Yangi') returning id");
      expect(next.rows[0].id).toBe(1);
      expect((await pool.query("insert into categories(slug, name) values ('z', 'Z') returning id")).rows[0].id).toBe(parent!.id + 1);
      // Tarix qaytarilgandan keyin ham himoyalangan
      await expect(pool.query("delete from stock_movements")).rejects.toThrow();
      await expect(restoreBackup(pool, file)).rejects.toThrow("bo'sh emas");
    } finally { await pool.end(); }
  });

  it("faqat egasi oladi, begona nom o'qilmaydi, eskisi haqida ogohlantiradi", async () => {
    await expect(backupNow(f.sellerA)).rejects.toThrow();
    expect(await readBackupFile("../../etc/passwd")).toBeNull();
    expect(await backupProblem()).toBeNull();
    expect((await makeBackup()).ok).toBe(true);
    expect(await listBackups()).toHaveLength(1);
    expect(await backupProblem()).toBeNull();
    await db.update(t.settings).set({ value: { at: new Date(Date.now() - 3 * 86_400_000).toISOString(), ok: true } }).where(sql`key = 'backup'`);
    expect(await backupProblem()).toContain("Ikki kundan");
  });

  it("14 kun va 12 oydan bittadan qoladi", () => {
    const files = Array.from({ length: 500 }, (_, i) => ({ name: `n${i}`, size: 1, at: new Date(Date.UTC(2026, 11, 24, 12) - i * 86_400_000) }));
    const gone = outdated(files);
    expect(files.length - gone.length).toBeGreaterThanOrEqual(24);
    expect(files.length - gone.length).toBeLessThanOrEqual(26);
    expect(gone).not.toContain("n13");
    expect(gone).toContain("n499");
  });
});
