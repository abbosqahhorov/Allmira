import { waitUntil } from "@vercel/functions";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const IDLE_SECONDS = 3;

/**
 * Supabase'ning umumiy ulanish porti (6543), Vercel uchun.
 * - Tayyorlangan so'rovlarni saqlamaydi: prepare o'chiq.
 * - Bitta ulanishga javobni kutmay yuborilgan so'rovlar osilib qoladi: max_pipeline 1.
 * - Bepul tarifda jami 200 ta ulanish bor. Vercel javobdan keyin nusxani muzlatib qo'yadi va uning
 *   ulanishlari yopilmay qoladi, shuning uchun nusxa ulanishlar yopilguncha uyg'oq turadi.
 */
const pooled = { max: 2, idle_timeout: IDLE_SECONDS, prepare: false, max_pipeline: 1 };

let lastQuery = 0;
let awake = false;
async function untilIdle() {
  const quiet = (IDLE_SECONDS + 1) * 1000;
  for (let left = quiet; left > 0; left = lastQuery + quiet - Date.now()) {
    await new Promise((done) => setTimeout(done, left));
  }
  awake = false;
}
const keepAwake = {
  logQuery() {
    lastQuery = Date.now();
    if (awake) return;
    awake = true;
    waitUntil(untilIdle());
  },
};

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL yozilmagan (.env.example'ga qarang)");
  if (!/:6543\//.test(url)) return drizzle(postgres(url, { max: 10 }), { schema });
  return drizzle(postgres(url, pooled), { schema, logger: process.env.VERCEL ? keepAwake : false });
}

// Ishlab chiqishda fayl o'zgarganda yangi ulanishlar ko'payib ketmasligi uchun
const globals = globalThis as { __allmiraDb?: ReturnType<typeof connect> };
export const db = (globals.__allmiraDb ??= connect());

export type Database = typeof db;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Tx;
