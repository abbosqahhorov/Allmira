const BROWSERS: [RegExp, string][] = [
  [/Telegram/i, "Telegram"], [/Instagram/i, "Instagram"], [/FBAN|FBAV/, "Facebook"], [/YaBrowser/, "Yandex"], [/OPR\/|Opera/, "Opera"], [/Edg(e|A|iOS)?\//, "Edge"],
  [/SamsungBrowser/, "Samsung Internet"], [/Firefox|FxiOS/, "Firefox"], [/Chrome|CriOS/, "Chrome"], [/Safari/, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [[/iPhone/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"], [/Windows/, "Windows"], [/Macintosh|Mac OS/, "Mac"], [/CrOS/, "Chromebook"], [/Linux/, "Linux"]];
const find = (list: [RegExp, string][], userAgent: string) => list.find(([pattern]) => pattern.test(userAgent))?.[1];

/** "Chrome, Windows". Brauzer aytgan nom: aniq modeli emas, taxminiy belgi. Tanilmasa bo'sh */
export const deviceName = (userAgent: string) => [find(BROWSERS, userAgent), find(SYSTEMS, userAgent)].filter(Boolean).join(", ");

export const DEVICES = { phone: "Telefon", tablet: "Planshet", desktop: "Kompyuter" };
export type Device = keyof typeof DEVICES;
export const deviceKind = (userAgent: string): Device =>
  /iPad|Tablet/i.test(userAgent) || (/Android/.test(userAgent) && !/Mobile/.test(userAgent)) ? "tablet" : /Mobi|iPhone|Android/.test(userAgent) ? "phone" : "desktop";

/** O'zini tanitadigan robotlar. Saytni ochgan odam deb sanalmaydi */
export const isBot = (userAgent: string) => !userAgent || /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|python|curl|wget/i.test(userAgent);
