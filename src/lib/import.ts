/** Excel'dan yuklash: fayl ustunlari va tekshirish natijasi. Server ham, sahifa ham shundan foydalanadi */
export const IMPORT_COLUMNS = [
  { key: "name", title: "Nomi", required: true, width: 34, names: ["nomi", "nom", "tovar", "tovar nomi"] },
  { key: "category", title: "Kategoriya", required: true, width: 28, names: ["kategoriya", "kategoriyasi"] },
  { key: "color", title: "Rang", required: false, width: 16, names: ["rang", "rangi"] },
  { key: "size", title: "Razmer", required: false, width: 12, names: ["razmer", "razmeri", "olcham", "olchami"] },
  { key: "barcode", title: "Shtrix-kod", required: false, width: 20, names: ["shtrix kod", "shtrixkod", "shtrix kodi", "barkod", "kod"] },
  { key: "price", title: "Narxi", required: true, width: 14, names: ["narxi", "narx", "sotuv narxi"] },
  { key: "qty", title: "Soni", required: false, width: 10, names: ["soni", "son", "qoldiq"] },
  { key: "cost", title: "Olingan narxi", required: false, width: 16, names: ["olingan narxi", "olingan narx", "tannarx", "tannarxi"] },
  { key: "description", title: "Tavsifi", required: false, width: 50, names: ["tavsifi", "tavsif"] },
] as const;

export type ImportField = (typeof IMPORT_COLUMNS)[number]["key"];
/** line: Excel'dagi qator raqami */
/** extra: qo'shimcha ustunlar, nomi bilan: "Mato", "Fasl" yoki o'lcham "Uzunligi (sm)" */
export type ImportRow = { line: number; extra?: Record<string, string> } & Record<ImportField, string>;
export type ImportProblem = { line: number; field: string; message: string };

export type ImportCheck = {
  /** Qo'shishga tayyor tovarlar va ularning razmer-ranglari soni */
  products: number;
  variants: number;
  /** Tayyor qatorlardagi jami dona. Noldan katta bo'lsa, do'kon tanlanadi */
  pieces: number;
  problems: ImportProblem[];
  /** Shu nomli tovar bazada bor, qayta qo'shilmaydi */
  duplicates: { line: number; name: string }[];
  /** O'zi to'g'ri, lekin shu tovarning boshqa qatorida xato bor */
  waiting: number;
  /** Ro'yxatda yo'q rang, razmer va xususiyat qiymatlari */
  newValues: { name: string; values: string[] }[];
};

export const MAX_IMPORT_ROWS = 1000;
