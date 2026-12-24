"use server";

import { pushSchema } from "@/lib/push";
import { getLang } from "@/server/i18n";
import { dropDevice, followOrder, pushKey } from "@/server/push";
import { clientIp } from "@/server/request";

export const getPushKey = async () => pushKey();

export async function followOrderHere(device: unknown, token: unknown): Promise<boolean> {
  const parsed = pushSchema.safeParse(device);
  if (!parsed.success || typeof token !== "string" || !/^[0-9a-f-]{36}$/.test(token)) return false;
  return followOrder(parsed.data, token, await getLang(), await clientIp());
}

export async function stopPushHere(endpoint: unknown) {
  if (typeof endpoint === "string" && endpoint.length <= 1000) await dropDevice(endpoint);
}
