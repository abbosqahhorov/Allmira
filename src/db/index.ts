import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// Supabase'ning umumiy ulanish porti tayyorlangan so'rovlarni saqlamaydi, bitta ulanishga
// javobni kutmay ketma-ket yuborilgan so'rovlar esa osilib qoladi. Bepul tarifda jami 200 ta ulanish bor,
// Vercel esa xaridor ko'paysa ko'p nusxa ochadi, shuning uchun har nusxaga 3 tadan
const TRANSACTION_POOLER = /:6543\//;

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL yozilmagan (.env.example'ga qarang)");
  return drizzle(postgres(url, TRANSACTION_POOLER.test(url) ? { max: 3, idle_timeout: 10, prepare: false, max_pipeline: 1 } : { max: 10 }), { schema });
}

// Ishlab chiqishda fayl o'zgarganda yangi ulanishlar ko'payib ketmasligi uchun
const globals = globalThis as { __allmiraDb?: ReturnType<typeof connect> };
export const db = (globals.__allmiraDb ??= connect());

export type Database = typeof db;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Tx;
