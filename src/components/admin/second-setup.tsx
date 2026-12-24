"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState } from "react";
import { setUpSecond } from "@/app/boshqaruv/actions";
import { useT } from "./i18n";

/** Uch qadam: parol, telefonga ulash, zaxira kodlarni yozib olish. Zaxira kodlar qayta ko'rsatilmaydi */
export function SecondSetupForm() {
  const t = useT(), router = useRouter();
  const [state, run, pending] = useActionState(setUpSecond, null);
  if (state?.spares) return (
    <div className="stack">
      <p className="notice good" role="status">{t("Ikkinchi kod yoqildi. Boshqa qurilmalardan chiqarildi.")}</p>
      <p><b>{t("Bu kodlarni hozir qog'ozga yozib oling.")}</b> {t("Telefon yo'qolsa, ular bilan kirasiz. Har biri bir marta ishlaydi va qayta ko'rsatilmaydi.")}</p>
      <ul className="spares">{state.spares.map((code) => <li key={code}>{code}</li>)}</ul>
      <button className="button" type="button" onClick={() => router.refresh()}>{t("Yozib oldim")}</button>
    </div>
  );
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); startTransition(() => run(data)); }}
      key={state?.secret ? "code" : "password"}
    >
      <fieldset disabled={pending} className="plain">
        {state?.secret ? (
          <>
            <input type="hidden" name="step" value="code" />
            <ol className="steps-list">
              <li>{t("Telefonga Google Authenticator yoki shunga o'xshash ilovani o'rnating.")}</li>
              <li>{t("Ilovada kod qo'shishni bosib, shu suratni kameraga ko'rsating.")}</li>
              <li>{t("Ilovada chiqqan 6 raqamni pastga yozing.")}</li>
            </ol>
            <div className="qr" role="img" aria-label={t("Ilova uchun QR kod")} dangerouslySetInnerHTML={{ __html: state.qr! }} />
            <p className="muted">{t("Shu telefonning o'zidan kirgan bo'lsangiz:")} <a className="link" href={state.link}>{t("ilovada ochish")}</a>. {t("Yoki kalitni qo'lda yozing:")} <code className="secret">{state.secret.match(/.{1,4}/g)!.join(" ")}</code></p>
            <label className="field"><span>{t("Ilovadagi kod")}</span><input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={7} autoFocus /></label>
            <button className="button">{t("Yoqish")}</button>
          </>
        ) : (
          <>
            <label className="field"><span>{t("Hozirgi parol")}</span><input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="button">{t("Ikkinchi kodni yoqish")}</button>
          </>
        )}
      </fieldset>
      {state?.error && <p className="notice bad" role="alert">{state.error}</p>}
    </form>
  );
}
