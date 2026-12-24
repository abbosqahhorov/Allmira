/**
 * Saytning rangi, shrifti va burchaklari. Egasi bitta asosiy rangni tanlaydi, qolgan tuslari shundan
 * hisoblanadi. Yozuv o'qilmay qoladigan darajada och rang tanlansa, biroz to'qlashtiriladi.
 */
export const FONTS = {
  onest: { name: "Onest", family: "Onest Variable" },
  inter: { name: "Inter", family: "Inter Variable" },
  manrope: { name: "Manrope", family: "Manrope Variable" },
  golos: { name: "Golos", family: "Golos Text Variable" },
  rubik: { name: "Rubik", family: "Rubik Variable" },
  nunito: { name: "Nunito", family: "Nunito Variable" },
  montserrat: { name: "Montserrat", family: "Montserrat Variable" },
  raleway: { name: "Raleway", family: "Raleway Variable" },
  comfortaa: { name: "Comfortaa", family: "Comfortaa Variable" },
  unbounded: { name: "Unbounded", family: "Unbounded Variable" },
  playfair: { name: "Playfair", family: "Playfair Display Variable" },
  lora: { name: "Lora", family: "Lora Variable" },
} as const;
export type FontId = keyof typeof FONTS;
export const FONT_IDS = Object.keys(FONTS) as [FontId, ...FontId[]];
/** Keng yoki bezakli shriftlar: sarlavhaga yaxshi, uzun matnni o'qish qiyin */
export const HEADING_ONLY: FontId[] = ["unbounded", "comfortaa", "playfair"];

export const CORNERS = {
  sharp: { name: "To'g'ri", radius: 4, small: 3, scale: 0.3 },
  medium: { name: "O'rtacha", radius: 16, small: 11, scale: 1 },
  round: { name: "Yumaloq", radius: 26, small: 20, scale: 1.5 },
} as const;
export type Corners = keyof typeof CORNERS;

export type Theme = { accent: string; background: string; sale: string; bodyFont: FontId; headingFont: FontId; corners: Corners };
export const DEFAULT_THEME: Theme = { accent: "#5b3fa8", background: "#f4f3f8", sale: "#c4265b", bodyFont: "onest", headingFont: "onest", corners: "medium" };

export const PALETTES: { name: string; accent: string; background: string; sale: string }[] = [
  { name: "Binafsha", accent: "#5b3fa8", background: "#f4f3f8", sale: "#c4265b" },
  { name: "Ko'k", accent: "#1f5fbf", background: "#f2f5fa", sale: "#c62f3b" },
  { name: "Firuza", accent: "#0f6f78", background: "#f1f6f6", sale: "#bf3a2b" },
  { name: "Yashil", accent: "#2c6b45", background: "#f3f6f2", sale: "#bb3a3a" },
  { name: "Malina", accent: "#b01e5e", background: "#faf3f6", sale: "#b3341f" },
  { name: "Olcha", accent: "#8c2333", background: "#f8f4f3", sale: "#c2410c" },
  { name: "Terrakota", accent: "#a8492b", background: "#f9f5f1", sale: "#b0214f" },
  { name: "Qora", accent: "#2b2a30", background: "#f5f5f6", sale: "#c4265b" },
];

// ---------------------------------------------------------------- Rang hisobi (OKLCH)

type Lch = [l: number, c: number, h: number];
const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const linearRgb = (hex: string) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];

export function toLab([r, g, b]: [number, number, number]): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function toLch(hex: string): Lch {
  const [l, a, b] = toLab(linearRgb(hex));
  return [l, Math.hypot(a, b), Math.atan2(b, a)];
}
function fromLch([l, c, h]: Lch): string {
  // Ekranga sig'maydigan to'yinganlik kamaytiriladi, tusi o'zgarmaydi
  for (let chroma = c; ; chroma -= 0.004) {
    const a = chroma * Math.cos(h), b = chroma * Math.sin(h);
    const [x, y, z] = [(l + 0.3963377774 * a + 0.2158037573 * b) ** 3, (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, (l - 0.0894841775 * a - 1.291485548 * b) ** 3];
    const rgb = [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
    if (chroma <= 0 || rgb.every((v) => v >= -0.0005 && v <= 1.0005)) {
      return `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, v)))) * 255).toString(16).padStart(2, "0")).join("")}`;
    }
  }
}
const luminance = (hex: string) => { const [r, g, b] = linearRgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}
/** Shu fonda o'qiladigan bo'lguncha to'qlashtiradi */
function readable(hex: string, on: string, ratio = 4.6) {
  let [l, c, h] = toLch(hex);
  let color = hex;
  while (contrast(color, on) < ratio && l > 0) color = fromLch([(l -= 0.01), c, h]);
  return color;
}

/** Tanlangan ranglardan saytda haqiqatda ishlatiladiganlari */
export function themeColors(theme: Theme) {
  let background = theme.background;
  // Fon och bo'lishi shart: matn to'q rangda yoziladi
  for (let [l, c, h] = toLch(background); l < 0.95; ) { l += 0.01; background = fromLch([l, Math.min(c, 0.03), h]); }
  const accent = readable(theme.accent, background), sale = readable(theme.sale, background);
  if (accent === DEFAULT_THEME.accent && background === DEFAULT_THEME.background && sale === DEFAULT_THEME.sale) return { accent, background, sale, tones: {} };
  const [l, c, h] = toLch(accent);
  /** Kulrangga yaqin rangda tuslar ham kulrang bo'ladi */
  const k = Math.min(1, c / 0.15);
  const [, saleC, saleH] = toLch(sale);
  const tone = (light: number, chroma: number) => fromLch([light, chroma * k, h]);
  return {
    accent, background, sale,
    tones: {
      "--ink": tone(0.22, 0.045), "--muted": readable(tone(0.5, 0.04), background, 4.8), "--line": tone(0.9, 0.018), "--field-line": tone(0.83, 0.032),
      "--accent-dark": fromLch([Math.max(0.2, l - 0.08), c, h]), "--tint": tone(0.932, 0.028), "--tint-strong": tone(0.89, 0.045), "--deep": fromLch([0.27, Math.min(c, 0.1), h]),
      "--soft": tone(0.905, 0.045), "--soft-strong": tone(0.88, 0.056), "--on-deep": tone(0.85, 0.05), "--glow": tone(0.82, 0.1),
      "--rose": fromLch([0.94, Math.min(saleC, 0.024), saleH]), "--rose-strong": fromLch([0.915, Math.min(saleC, 0.034), saleH]),
    } as Record<string, string>,
  };
}

/** Sahifadan tashqarida kerak bo'ladigan to'q ranglar: ilova belgisi va internetsiz sahifa. Odatdagilari base.css bilan bir xil */
export function darkColors(theme: Theme) {
  const { tones } = themeColors(theme);
  return { deep: tones["--deep"] ?? "#2a1c57", dark: tones["--accent-dark"] ?? "#452e86" };
}

export const fontStack = (id: FontId) => `"${FONTS[id].family}", system-ui, sans-serif`;

/** Butun sayt shu CSS o'zgaruvchilaridan rang oladi */
export function themeVars(theme: Theme): Record<string, string> {
  const { accent, background, sale, tones } = themeColors(theme);
  const corner = CORNERS[theme.corners];
  return {
    "--accent": accent, "--bg": background, "--sale": sale, ...tones,
    "--font": fontStack(theme.bodyFont), "--font-heading": fontStack(theme.headingFont),
    "--radius": `${corner.radius}px`, "--radius-s": `${corner.small}px`, "--round": String(corner.scale),
  };
}
export const themeCss = (theme: Theme) => `html:root{${Object.entries(themeVars(theme)).map(([k, v]) => `${k}:${v}`).join(";")}}`;

export const HEX = /^#[0-9a-f]{6}$/;
/** Sinab ko'rish cookie'si: faqat shu brauzerda ishlaydi */
export const PREVIEW_COOKIE = "allmira-korinish";
const KEYS = ["accent", "background", "sale", "bodyFont", "headingFont", "corners"] as const;
export const writePreview = (t: Theme) => KEYS.map((k) => t[k].replace("#", "")).join(".");

/** Begona yoki buzilgan qiymat saytga tushmaydi: har biri ro'yxatdan tekshiriladi */
export function cleanTheme(raw: Partial<Record<keyof Theme, unknown>> | null | undefined): Theme {
  const color = (key: "accent" | "background" | "sale") => { const v = String(raw?.[key] ?? "").toLowerCase(); return HEX.test(v) ? v : DEFAULT_THEME[key]; };
  const font = (key: "bodyFont" | "headingFont") => (FONT_IDS.includes(raw?.[key] as FontId) ? (raw![key] as FontId) : DEFAULT_THEME[key]);
  return {
    accent: color("accent"), background: color("background"), sale: color("sale"), bodyFont: font("bodyFont"), headingFont: font("headingFont"),
    corners: Object.hasOwn(CORNERS, String(raw?.corners)) ? (raw!.corners as Corners) : DEFAULT_THEME.corners,
  };
}
export function readPreview(value: string | undefined): Theme | null {
  const parts = value?.split(".");
  if (parts?.length !== KEYS.length) return null;
  return cleanTheme(Object.fromEntries(KEYS.map((k, i) => [k, i < 3 ? `#${parts[i]}` : parts[i]])));
}
