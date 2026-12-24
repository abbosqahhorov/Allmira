import { UserError } from "@/lib/errors";
import { isFromTelegram } from "@/server/telegram";
import { handleUpdate, type Update } from "@/server/telegram-updates";

/** Telegram botga kelgan xabarlarni shu yerga yuboradi */
export async function POST(request: Request) {
  if (!(await isFromTelegram(request.headers.get("x-telegram-bot-api-secret-token")))) return new Response(null, { status: 401 });
  try {
    await handleUpdate((await request.json()) as Update);
  } catch (error) {
    // 200 qaytadi, aks holda Telegram shu xabarni qayta-qayta yuboradi
    console.error("Bot xabari bajarilmadi:", error instanceof UserError ? error.message : error);
  }
  return new Response(null, { status: 200 });
}
