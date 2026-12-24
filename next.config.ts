import type { NextConfig } from "next";

/** Telegram'ning brauzerdagi varianti saytni o'z oynasi ichida ochadi. Boshqa hech qaysi sayt ocholmaydi */
const TELEGRAM = "https://web.telegram.org https://*.telegram.org";

/** Sahifa faqat o'z manzilimizdan va Telegram'dan kod yuklaydi. 'unsafe-inline': Next.js sahifa ma'lumotini shunday uzatadi */
const policy = (frames: string) => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://telegram.org${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://t.me",
  `frame-ancestors ${frames}`,
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  typedRoutes: false,
  experimental: { serverActions: { bodySizeLimit: "10mb" } },
  images: {
    // Surat manzili hech qachon qayta ishlatilmaydi: bir marta kichraytirilgani bir yil saqlanadi
    minimumCacheTTL: 31_536_000,
    // Har o'lcham alohida hisoblanadi, shuning uchun keraklisi qoldirilgan
    deviceSizes: [640, 828, 1080, 1500],
    imageSizes: [96, 160, 256, 384],
  },
  async headers() {
    return [{
      // Yordamchi yangilansa, telefon darhol bilsin
      source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }],
    }, {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "Content-Security-Policy", value: policy(`'self' ${TELEGRAM}`) },
      ],
    }, {
      // Boshqaruvni hech kim o'z sahifasi ichiga joylab, xodimga bildirmay tugma bostirolmaydi
      source: "/boshqaruv/:path*",
      headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Content-Security-Policy", value: policy("'none'") }],
    }];
  },
};

export default config;
