import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * Vercel ko'p nusxa ochadi va javobdan keyin ularni muzlatib qo'yadi, shuning uchun u yerda har
 * nusxaga kam ulanish beriladi va attachDatabasePool ular yopilguncha nusxani uyg'oq tutadi.
 * Aks holda Supabase bepul tarifidagi 200 ta ulanish tugab qoladi.
 */
function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL yozilmagan (.env.example'ga qarang)");
  const vercel = Boolean(process.env.VERCEL);
  const pool = new Pool({
    connectionString: url,
    max: vercel ? 2 : 10,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  });
  // Bo'sh turgan ulanish uzilsa, server to'xtab qolmasin: hovuz yangisini ochadi
  pool.on("error", (error) => console.error("Baza ulanishi uzildi", error.message));
  if (vercel) attachDatabasePool(pool);
  return drizzle(pool, { schema });
}

// Ishlab chiqishda fayl o'zgarganda yangi ulanishlar ko'payib ketmasligi uchun
const globals = globalThis as { __allmiraDb?: ReturnType<typeof connect> };
export const db = (globals.__allmiraDb ??= connect());

export type Database = typeof db;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Tx;
