"use client";

import { startTransition, useActionState, useEffect } from "react";
import { begin, confirm } from "@/app/(shop)/kabinet/kirish/actions";
import { Icon } from "../icon";
import { saveProfile } from "./store";
import { useTelegram, useTelegramSignIn } from "./telegram";
import { toast } from "./toast";
import { useRouter, useT } from "./i18n";

/** Havola serverdan keladi: telefonda Telegram'ga o'tib qaytganda sahifa yangilansa ham kirish davom etadi */
export function SignIn({ bot, link }: { bot: string; link: string | null }) {
  const t = useT();
  const router = useRouter();
  const [started, start, starting] = useActionState(async () => { const result = await begin(); router.refresh(); return result; }, null);
  const [result, send, sending] = useActionState(confirm, null);
  useEffect(() => {
    if (!result || !("account" in result)) return;
    if (result.account.name) saveProfile(result.account);
    toast({ text: t("Kabinetga kirdingiz") });
    router.replace("/kabinet");
    router.refresh();
  }, [result, router]);
  const quick = useTelegramSignIn(useTelegram());
  const error = [result, started].find((r) => r && "error" in r) as { error: string } | undefined;

  if (quick && quick.state !== "failed") {
    return (
      <section className="panel stack">
        <p>{t("Kirsangiz, buyurtmalaringiz va bonusingiz shu yerda turadi, holati Telegram'ga yozib boriladi. Raqamingizni bir marta tasdiqlaysiz, kod kerak emas.")}</p>
        <div><button type="button" className="button" disabled={quick.state === "waiting"} onClick={quick.start}><Icon name="send" />{quick.state === "waiting" ? t("Tekshirilmoqda") : t("Raqamimni tasdiqlash")}</button></div>
        <p className="muted">{t("Buyurtma berish uchun kirish shart emas.")}</p>
      </section>
    );
  }
  if (!link) {
    return (
      <section className="panel stack">
        <p>{t("Kirsangiz, raqamingizga yozilgan buyurtmalar telefoningizda ham, kompyuteringizda ham ko'rinadi. Parol o'ylab topish kerak emas.")}</p>
        {error && <p className="error" role="alert">{error.error}</p>}
        <div><button type="button" className="button" disabled={starting} onClick={() => startTransition(start)}><Icon name="send" />{starting ? t("Tayyorlanmoqda") : t("Telegram orqali kirish")}</button></div>
        <p className="muted">{t("Buyurtma berish uchun kirish shart emas.")}</p>
      </section>
    );
  }
  return (
    <section className="panel">
      <ol className="sign-in">
        <li>
          <b>{t("Botni oching")}</b>
          <p className="muted">{t("Telegram'da @{bot} ochiladi, “Start” tugmasini bosing.", { bot })}</p>
          <a className="button" href={link} target="_blank" rel="noreferrer"><Icon name="send" />{t("Telegram'ni ochish")}</a>
        </li>
        <li>
          <b>{t("Raqamingizni yuboring")}</b>
          <p className="muted">{t("Botdagi “Raqamimni yuborish” tugmasini bosing. Keyingi kirishlarda so'ralmaydi.")}</p>
        </li>
        <li>
          <b>{t("Kodni yozing")}</b>
          <form className="sign-in-code" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => send(data)); }}>
            <label className="field"><span>{t("Botdan kelgan 6 xonali kod")}</span><input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required aria-invalid={error ? true : undefined} /></label>
            <button className="button" disabled={sending}>{sending ? t("Tekshirilmoqda") : t("Kirish")}</button>
          </form>
          {error && <p className="error" role="alert">{error.error}</p>}
        </li>
      </ol>
      <button type="button" className="link" disabled={starting} onClick={() => startTransition(start)}>{t("Qaytadan boshlash")}</button>
    </section>
  );
}
