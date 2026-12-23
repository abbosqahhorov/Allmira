import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Supabase'ning umumiy ulanish porti (6543), Vercel uchun.
 * - Tayyorlangan so'rovlarni saqlamaydi: prepare o'chiq.
 * - Bitta ulanishga javobni kutmay yuborilgan so'rovlar osilib qoladi: max_pipeline 1.
 * - Bepul tarifda jami 200 ta ulanish bor. Vercel javobdan keyin nusxani muzlatib qo'yadi va uning
 *   ulanishlari yopilmay qoladi. attachDatabasePool nusxani ular yopilguncha uyg'oq tutadi.
 */
const pooled = { max: 2, idle_timeout: 5, connect_timeout: 10, prepare: false, max_pipeline: 1 };

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL yozilmagan (.env.example'ga qarang)");
  if (!/:6543\//.test(url)) return drizzle(postgres(url, { max: 10 }), { schema });
  const client = postgres(url, pooled);
  if (process.env.VERCEL) attachDatabasePool(client);
  return drizzle(client, { schema });
}

// Ishlab chiqishda fayl o'zgarganda yangi ulanishlar ko'payib ketmasligi uchun
const globals = globalThis as { __allmiraDb?: ReturnType<typeof connect> };
export const db = (globals.__allmiraDb ??= connect());

export type Database = typeof db;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Tx;
