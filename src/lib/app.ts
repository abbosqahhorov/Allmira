import type { Lang } from "./i18n/core";

/** Ikki ilova: xaridorniki butun sayt, xodimniki faqat /boshqaruv. Telefonda alohida belgi bo'lib turadi */
export const APPS = ["sayt", "xodim"] as const;
export type App = (typeof APPS)[number];
export const isApp = (value: unknown): value is App => APPS.some((a) => a === value);

export const manifestPath = (app: App, lang: Lang) => `/ilova.webmanifest?kim=${app}&til=${lang}`;
/** maska: Android belgini doira yoki kvadratga kesadi, shuning uchun chetida joy qoladi. telefon: iPhone burchagini o'zi yumaloqlaydi */
export const ICON_SHAPES = { "192": 192, "512": 512, maska: 512, telefon: 180, xabar: 96 } as const;
export type IconShape = keyof typeof ICON_SHAPES;
export const iconPath = (app: App, shape: IconShape) => `/belgi/${app}-${shape}`;
