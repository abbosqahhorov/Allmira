import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { testDatabaseUrl } from "./test-url";

export default async function setup() {
  const client = new Pool({ connectionString: testDatabaseUrl(), max: 1 });
  await client.query("drop schema public cascade");
  await client.query("create schema public");
  await client.query("drop schema if exists drizzle cascade");
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  await client.end();
}
