import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { createGzip } from "node:zlib";
import { del, get, list, put } from "@vercel/blob";
import { eq, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { settings } from "@/db/schema";
import { tashkentDay } from "@/lib/format";
import type { Actor } from "./actor";
import { readBackup, type BackupHead } from "./backup-file";
import { requireOwner } from "./products";
import { audit } from "./staff-auth";
import { isCloud, storageRoot } from "./storage";

/**
 * Bazaning kunlik nusxasi. Bitta siqilgan fayl: birinchi qatorda ma'lumot, keyin jadval nomi va uning qatorlari.
 * Fayl bazadan boshqa joyda (Vercel Blob yoki STORAGE_DIR/zaxira) turadi. Qaytarish: scripts/restore.ts
 */
const FOLDER = "zaxira";
const NAME = /^allmira-\d{4}-\d{2}-\d{2}-[0-9a-f]{8}\.json\.gz$/;
const STATE = "backup";
const DAILY = 14, MONTHLY = 12;
/** Kirishlar va cheklov hisoblari nusxaga tushmaydi: qaytarilgandan keyin hamma qaytadan kiradi, ikkinchi kodni qayta yoqadi */
const SKIP = ["staff_sessions", "staff_challenges", "staff_second", "customer_sessions", "customer_logins", "rate_events", "push_subs", "push_orders", "saved_carts"];
/** Bu sozlamalar ham: Telegram kaliti faylda qolib ketmasin */
const SECRET_SETTINGS = ["telegram", "push", STATE];
const PAGE = 2000;

export type BackupFile = { name: string; size: number; at: Date };
type State = { at: string; ok: boolean; name?: string; size?: number; rows?: number };

async function* dump(tx: Tx): AsyncGenerator<string> {
  const [{ n } = { n: 0 }] = (await tx.execute<{ n: number }>(sql`select count(*)::int as n from drizzle.__drizzle_migrations`)).rows;
  yield `${JSON.stringify({ allmira: 1, at: new Date().toISOString(), migrations: n } satisfies BackupHead)}\n`;
  const tables = (await tx.execute<{ name: string }>(sql`select tablename as name from pg_tables where schemaname = 'public' order by tablename`)).rows;
  for (const { name } of tables) {
    if (SKIP.includes(name)) continue;
    yield `${JSON.stringify({ table: name })}\n`;
    const where = name === "settings" ? sql` where key not in ${SECRET_SETTINGS}` : sql``;
    await tx.execute(sql`declare nusxa no scroll cursor for select to_json(x)::text as row from ${sql.identifier(name)} x${where}`);
    for (;;) {
      const { rows } = await tx.execute<{ row: string }>(sql.raw(`fetch ${PAGE} from nusxa`));
      if (rows.length) yield `${rows.map((r) => r.row).join("\n")}\n`;
      if (rows.length < PAGE) break;
    }
    await tx.execute(sql`close nusxa`);
  }
}

async function countRows(file: Uint8Array) {
  let rows = 0;
  for await (const part of readBackup(file)) if ("row" in part) { JSON.parse(part.row); rows++; }
  return rows;
}

const dir = () => path.join(storageRoot(), FOLDER);

async function store(name: string, file: Buffer) {
  if (isCloud()) { await put(`${FOLDER}/${name}`, file, { access: "private", contentType: "application/gzip", addRandomSuffix: false }); return; }
  await mkdir(dir(), { recursive: true });
  await writeFile(path.join(dir(), name), file, { mode: 0o600 });
}
export async function readBackupFile(name: string) {
  if (!NAME.test(name)) return null;
  if (!isCloud()) return readFile(path.join(dir(), name)).catch(() => null);
  const found = await get(`${FOLDER}/${name}`, { access: "private" });
  return found?.stream ? Buffer.from(await new Response(found.stream).arrayBuffer()) : null;
}
/** Yangisi birinchi */
export async function listBackups(): Promise<BackupFile[]> {
  const files: BackupFile[] = [];
  if (isCloud()) {
    for (const b of (await list({ prefix: `${FOLDER}/`, limit: 1000 })).blobs) files.push({ name: b.pathname.slice(FOLDER.length + 1), size: b.size, at: new Date(b.uploadedAt) });
  } else {
    for (const name of await readdir(dir()).catch(() => [])) {
      const info = await stat(path.join(dir(), name));
      files.push({ name, size: info.size, at: info.mtime });
    }
  }
  return files.filter((f) => NAME.test(f.name)).sort((a, b) => b.at.getTime() - a.at.getTime());
}
const remove = (name: string) => (isCloud() ? del(`${FOLDER}/${name}`) : rm(path.join(dir(), name), { force: true }));

/** Oxirgi 14 kun va oxirgi 12 oyning har biridan bittadan qoladi */
export function outdated(files: BackupFile[]) {
  const keep = new Set<string>(), days = new Set<string>(), months = new Set<string>();
  for (const f of [...files].sort((a, b) => b.at.getTime() - a.at.getTime())) {
    const day = tashkentDay(f.at), month = day.slice(0, 7);
    if (!days.has(day) && days.size < DAILY) { days.add(day); keep.add(f.name); }
    if (!months.has(month) && months.size < MONTHLY) { months.add(month); keep.add(f.name); }
  }
  return files.filter((f) => !keep.has(f.name)).map((f) => f.name);
}

const remember = (value: State) => db.insert(settings).values({ key: STATE, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
export async function backupState() {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, STATE));
  return (row?.value as State | undefined) ?? null;
}

/** Nusxa olinadi, saqlangan joyidan qayta o'qib tekshiriladi, keyin eskilari o'chadi */
export async function makeBackup() {
  const at = new Date();
  try {
    const file = await db.transaction(async (tx) => {
      const chunks: Buffer[] = [];
      // Bitta lahzadagi holat: nusxa olinayotganda tushgan buyurtma yarim yozilib qolmaydi
      for await (const chunk of Readable.from(dump(tx)).pipe(createGzip({ level: 9 }))) chunks.push(chunk as Buffer);
      return Buffer.concat(chunks);
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
    const name = `allmira-${tashkentDay(at)}-${crypto.randomUUID().slice(0, 8)}.json.gz`;
    const expected = await countRows(file);
    await store(name, file);
    const saved = await readBackupFile(name);
    if (!saved || await countRows(saved) !== expected) throw new Error("Saqlangan fayl o'qilmadi");
    for (const old of outdated(await listBackups())) await remove(old);
    const state: State = { at: at.toISOString(), ok: true, name, size: file.length, rows: expected };
    await remember(state);
    return state;
  } catch (error) {
    console.error("Zaxira nusxa olinmadi", error);
    const state: State = { at: at.toISOString(), ok: false };
    await remember(state).catch(() => undefined);
    return state;
  }
}

export async function backupNow(actor: Actor) {
  requireOwner(actor);
  const state = await makeBackup();
  await audit(db, actor.id, "backup_made", "settings", STATE, { name: state.name ?? "" });
  return state;
}

export async function downloadBackup(actor: Actor, name: string) {
  requireOwner(actor);
  const file = await readBackupFile(name);
  if (file) await audit(db, actor.id, "backup_downloaded", "settings", STATE, { name });
  return file;
}

/** Ikki kundan beri nusxa olinmagan yoki oxirgisi xato bo'lsa, egasiga aytiladi. Hali biror marta ishlamagan bo'lsa, jim turadi */
export async function backupProblem() {
  const state = await backupState();
  if (!state) return null;
  if (!state.ok) return "Oxirgi nusxa olinmadi";
  return Date.now() - Date.parse(state.at) > 2 * 86_400_000 ? "Ikki kundan beri nusxa olinmagan" : null;
}
