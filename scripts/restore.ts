import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { restoreBackup } from "../src/server/restore";

/** Zaxira nusxani yangi, bo'sh bazaga qaytaradi: RESTORE_DATABASE_URL=... npm run db:restore -- allmira-2026-12-24-....json.gz */
const url = process.env.RESTORE_DATABASE_URL, file = process.argv[2];
if (!url || !file) {
  console.error("Yozilishi: RESTORE_DATABASE_URL=<bo'sh baza manzili> npm run db:restore -- <nusxa fayli>");
  process.exit(1);
}
const pool = new Pool({ connectionString: url, max: 2 });
try {
  const { head, counts } = await restoreBackup(pool, await readFile(file));
  console.log(`${head.at} dagi nusxa qaytarildi: ${Object.values(counts).reduce((a, b) => a + b, 0)} qator, ${Object.keys(counts).length} jadval.`);
  console.log("Endi saytning DATABASE_URL'ini shu bazaga o'zgartiring, hamma qaytadan kiradi, Telegram kalitini Sozlamalarda qayta yozing.");
} finally { await pool.end(); }
