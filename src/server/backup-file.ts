import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { createGunzip } from "node:zlib";

/** Bazaga ulanmaydi: qaytarish skripti asosiy baza ishlamay qolganda ham ishlaydi */
export type BackupHead = { allmira: 1; at: string; migrations: number };

/** Faylni boshidan oxirigacha o'qiydi. Buzilgan yoki chala fayl shu yerda xato beradi */
export async function* readBackup(file: Uint8Array): AsyncGenerator<{ head: BackupHead } | { table: string } | { row: string }> {
  let first = true;
  for await (const line of createInterface({ input: Readable.from([file]).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (first) {
      const head = JSON.parse(line) as BackupHead;
      if (head.allmira !== 1) throw new Error("Bu Allmira nusxasi emas");
      first = false;
      yield { head };
    } else if (/^\{"table":"[a-z_]+"\}$/.test(line)) yield JSON.parse(line) as { table: string };
    else yield { row: line };
  }
}
