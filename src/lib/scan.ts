/** Kameradan shtrix-kod o'qish. Android Chrome buni o'zi biladi, qolgan telefonlarda kerak bo'lgandagina yuklanadigan dastur o'qiydi */
type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorClass = { new (options: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> };
export type ReadFrame = (video: HTMLVideoElement) => Promise<string | null>;

const FORMATS = ["ean_13", "ean_8", "upc_a", "code_128", "code_39"];

async function nativeReader(): Promise<ReadFrame | null> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (!Native) return null;
  const known = await Native.getSupportedFormats().catch(() => [] as string[]);
  if (!known.includes("ean_13") || !known.includes("code_128")) return null;
  const detector = new Native({ formats: FORMATS.filter((f) => known.includes(f)) });
  return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
}

async function ownReader(): Promise<ReadFrame> {
  const { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } = await import("@zxing/library");
  const reader = new MultiFormatReader();
  reader.setHints(new Map<number, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39]],
    [DecodeHintType.TRY_HARDER, true],
  ]));
  const canvas = document.createElement("canvas"), context = canvas.getContext("2d", { willReadFrequently: true })!;
  return async (video) => {
    // Ekranda ko'rinadigan o'rta qism yetarli: kichik rasm tezroq o'qiladi
    const width = Math.min(960, video.videoWidth), scale = width / video.videoWidth, height = Math.round(video.videoHeight * scale * 0.6);
    canvas.width = width; canvas.height = height;
    context.drawImage(video, 0, video.videoHeight * 0.2, video.videoWidth, video.videoHeight * 0.6, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height), gray = new Uint8ClampedArray(width * height);
    for (let i = 0; i < gray.length; i++) gray[i] = (data[i * 4]! * 77 + data[i * 4 + 1]! * 151 + data[i * 4 + 2]! * 28) >> 8;
    try {
      return reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, width, height)))).getText();
    } catch {
      return null; // Shu kadrda kod yo'q
    }
  };
}

export const createReader = async () => (await nativeReader()) ?? ownReader();

/** Amerika tovarlaridagi 12 raqamli kod ba'zi skanerda oldiga 0 qo'yilib, 13 raqam bo'lib keladi */
export const codeForms = (code: string) => [code, ...(/^0\d{12}$/.test(code) ? [code.slice(1)] : /^\d{12}$/.test(code) ? [`0${code}`] : [])];
export const sameCode = (a: string | null, b: string) => a !== null && codeForms(b).includes(a);

/** Kamera bitta yorliqni soniyada bir necha marta o'qiydi. Yorliq ekrandan ketib qaytsagina yana sanaladi */
export function onceUntilGone(gap = 1200) {
  let last = "", at = 0;
  return (code: string, now: number) => {
    const isNew = code !== last || now - at > gap;
    last = code; at = now;
    return isNew;
  };
}
