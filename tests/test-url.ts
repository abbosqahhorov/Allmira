import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

export function testDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL yozilmagan (.env.example'ga qarang)");
  // Testlar jadvallarni tozalaydi: asosiy baza yanglishib berilsa, to'xtaymiz
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("Test bazasi nomi _test bilan tugashi kerak");
  return url;
}
