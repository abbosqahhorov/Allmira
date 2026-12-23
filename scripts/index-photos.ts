/** Surat bo'yicha qidiruv uchun hali hisoblanmagan tovar suratlarini hisoblaydi. Qayta ishga tushsa, borini takrorlamaydi */
import "./env";
import { indexPhotos } from "../src/server/photo-search";

console.log(`${await indexPhotos(5000)} ta surat hisoblandi`);
process.exit(0);
