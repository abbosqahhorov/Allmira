import { headers } from "next/headers";

/** Chegaralash uchun. Sarlavhani hosting proksisi qo'yadi, shuning uchun oxirgi manzil ishonchli */
export async function clientIp() {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",").at(-1)?.trim() || "unknown";
}
