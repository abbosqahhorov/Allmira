import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Pool, PoolClient } from "pg";
import { readBackup, type BackupHead } from "./backup-file";

const MIGRATIONS = "./drizzle";
const BATCH = 500;
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** Nusxa eski bo'lsa, avval baza o'sha paytdagi tuzilishda ochiladi, ma'lumot tushgach yangilanadi */
async function migrateTo(pool: Pool, count: number) {
  const folder = await mkdtemp(path.join(tmpdir(), "allmira-"));
  try {
    await cp(MIGRATIONS, folder, { recursive: true });
    const file = path.join(folder, "meta/_journal.json"), journal = JSON.parse(await readFile(file, "utf8")) as { entries: unknown[] };
    if (journal.entries.length < count) throw new Error("Nusxa bu dasturdan yangiroq. Avval dasturni yangilang");
    await writeFile(file, JSON.stringify({ ...journal, entries: journal.entries.slice(0, count) }));
    await migrate(drizzle(pool), { migrationsFolder: folder });
  } finally { await rm(folder, { recursive: true, force: true }); }
}

async function insertAll(client: PoolClient, file: Uint8Array) {
  const counts: Record<string, number> = {};
  let table = "", columns = "", rows: string[] = [];
  const flush = async () => {
    if (rows.length) await client.query(`insert into ${quote(table)} (${columns}) overriding system value select ${columns} from json_populate_recordset(null::${quote(table)}, $1::json)`, [`[${rows.join(",")}]`]);
    counts[table] = (counts[table] ?? 0) + rows.length;
    rows = [];
  };
  for await (const part of readBackup(file)) {
    if ("table" in part) {
      if (table) await flush();
      table = part.table;
      const found = await client.query<{ name: string }>("select column_name as name from information_schema.columns where table_schema = 'public' and table_name = $1 and is_generated = 'NEVER' order by ordinal_position", [table]);
      if (!found.rows.length) throw new Error(`Bazada ${table} jadvali yo'q`);
      columns = found.rows.map((r) => quote(r.name)).join(", ");
    } else if ("row" in part) {
      rows.push(part.row);
      if (rows.length === BATCH) await flush();
    }
  }
  if (table) await flush();
  return counts;
}

/** Faqat bo'sh bazaga yozadi: ishlab turgan bazaning ustidan yozib yuborib bo'lmaydi */
export async function restoreBackup(pool: Pool, file: Uint8Array) {
  const used = await pool.query("select 1 from pg_tables where schemaname = 'public' limit 1");
  if (used.rowCount) throw new Error("Bu baza bo'sh emas. Yangi, bo'sh baza oching");
  let head: BackupHead | undefined;
  for await (const part of readBackup(file)) { if ("head" in part) head = part.head; break; }
  if (!head) throw new Error("Fayl bo'sh");
  await migrateTo(pool, head.migrations);

  const client = await pool.connect();
  try {
    await client.query("begin");
    const links = (await client.query<{ tab: string; name: string }>("select conrelid::regclass::text as tab, conname as name from pg_constraint where contype = 'f' and connamespace = 'public'::regnamespace")).rows;
    const tables = (await client.query<{ name: string }>("select tablename as name from pg_tables where schemaname = 'public'")).rows;
    // Bog'lanishlar oxirida tekshiriladi, tarix yozadigan triggerlar esa ikkinchi marta yozmasligi uchun o'chib turadi
    for (const l of links) await client.query(`alter table ${l.tab} alter constraint ${quote(l.name)} deferrable initially deferred`);
    for (const { name } of tables) await client.query(`alter table ${quote(name)} disable trigger user`);
    // Migratsiyalarning o'zi yozgan qatorlar nusxada ham bor
    await client.query(`truncate ${tables.map((x) => quote(x.name)).join(", ")}`);
    const counts = await insertAll(client, file);
    await client.query("set constraints all immediate");
    for (const { name } of tables) await client.query(`alter table ${quote(name)} enable trigger user`);
    for (const l of links) await client.query(`alter table ${l.tab} alter constraint ${quote(l.name)} not deferrable`);
    const numbers = (await client.query<{ tab: string; col: string }>("select table_name as tab, column_name as col from information_schema.columns where table_schema = 'public' and is_identity = 'YES'")).rows;
    for (const { tab, col } of numbers) await client.query(`select setval(pg_get_serial_sequence($1, $2), greatest((select max(${quote(col)}) from ${quote(tab)}), 1), (select count(*) > 0 from ${quote(tab)}))`, [quote(tab), col]);
    await client.query("commit");
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS });
    return { head, counts };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally { client.release(); }
}
