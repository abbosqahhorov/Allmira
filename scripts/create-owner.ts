/** Birinchi egasini ochish: npm run staff:create -- login "Ism Familiya". Parol tasodifiy tuziladi. */
import "./env";
import { randomBytes } from "node:crypto";
import { db } from "../src/db";
import { staff } from "../src/db/schema";
import { hashPassword } from "../src/server/staff-auth";

const [login, fullName] = process.argv.slice(2);
if (!login || !fullName) {
  console.error('Ishlatish: npm run staff:create -- login "Ism Familiya"');
  process.exit(1);
}
const password = randomBytes(12).toString("base64url");
await db.insert(staff).values({ login: login.toLowerCase(), fullName, role: "owner", passwordHash: await hashPassword(password) });
console.log(`Login: ${login.toLowerCase()}\nParol: ${password}\nParolni saqlab qo'ying, u boshqa ko'rsatilmaydi.`);
process.exit(0);
