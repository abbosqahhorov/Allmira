/** Egasi telefonini ham, zaxira kodlarini ham yo'qotsa: npm run staff:kod -- login. Shundan keyin parolning o'zi yetadi. */
import "./env";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { staff, staffSecond } from "../src/db/schema";
import { audit, closeSessions } from "../src/server/staff-auth";

const login = process.argv[2]?.toLowerCase() ?? "";
const [user] = await db.select({ id: staff.id }).from(staff).where(eq(staff.login, login));
if (!user) {
  console.error("Bunday login topilmadi. Ishlatish: npm run staff:kod -- login");
  process.exit(1);
}
await db.transaction(async (tx) => {
  await tx.delete(staffSecond).where(eq(staffSecond.staffId, user.id));
  await closeSessions(tx, user.id);
  await audit(tx, null, "second_dropped", "staff", user.id, { name: login });
});
console.log(`${login}: ikkinchi kod o'chirildi.`);
process.exit(0);
