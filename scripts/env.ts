import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL yozilmagan (.env.example'ga qarang)");
  process.exit(1);
}
