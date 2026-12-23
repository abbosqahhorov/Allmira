import "./env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

// Umumiy ulanish porti band bo'lsa (saytga odam ko'p kirgan payt), bo'shashini kutamiz
const BUSY = "EMAXCONN";
for (let attempt = 1; ; attempt++) {
  const client = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    break;
  } catch (error) {
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : "";
    if (!cause.includes(BUSY) || attempt === 20) throw error;
    console.log("Baza band, 15 soniyadan keyin qayta urinamiz");
    await new Promise((done) => setTimeout(done, 15_000));
  } finally {
    await client.end();
  }
}
console.log("Baza tayyor");
