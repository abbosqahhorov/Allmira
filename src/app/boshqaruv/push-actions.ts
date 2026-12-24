"use server";

import { pushSchema } from "@/lib/push";
import { followWork } from "@/server/push";
import { requireStaff, sessionToken } from "@/server/session";

export async function followWorkHere(device: unknown): Promise<boolean> {
  await requireStaff();
  const parsed = pushSchema.safeParse(device), token = await sessionToken();
  if (!parsed.success || !token) return false;
  await followWork(parsed.data, token);
  return true;
}
