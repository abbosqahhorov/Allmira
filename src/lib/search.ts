import { SYNONYMS, WIDER } from "./synonyms";

/**
 * Tovar qidiruvining o'zi. Bazaga ham, sahifaga ham bog'liq emas: src/server/search.ts tovarlarni beradi.
 * So'z avval bitta ko'rinishga keltiriladi: "Кўйлак", "ko'ylak" va "koylak" bir xil bo'ladi.
 */
const LETTERS: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", ғ: "g", д: "d", е: "e", ж: "j", з: "z", и: "i", й: "y", к: "k", қ: "q", л: "l", м: "m", н: "n", о: "o", ў: "o", п: "p", р: "r", с: "s",
  т: "t", у: "u", ф: "f", х: "h", ҳ: "h", ц: "s", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya", ё: "yo",
  x: "h", é: "e",
};
/** O'zbekchada "енги" va "yengi" bitta so'z: so'z boshida va unlidan keyin "е" "ye" o'qiladi */
export const fold = (text: string) =>
  text.toLowerCase().replace(/['’‘`ʻʼ´]/g, "").replace(/(^|[^а-яёўқғҳ]|[аеёиоуыэюяўьъ])е/g, "$1ye")
    .replace(/[а-яёўқғҳxé]/g, (c) => LETTERS[c] ?? c).replace(/ts/g, "s").replace(/([a-z])\1+/g, "$1");

/** raw: yozilgani, w: bitta ko'rinishga kelgan so'z, s: ruscha va inglizcha qo'shimchasiz o'zagi */
export type Word = { w: string; s: string; raw: string };
const RU_END = /(иями|ями|ами|ыми|ими|ого|его|ому|ему|ев|ов|ей|ой|ом|ем|ий|ый|ая|яя|ое|ее|ые|ие|ых|их|ую|юю|ам|ям|ах|ях|а|я|о|е|и|ы|у|ю|ь|й)$/;
function root(word: string) {
  if (/^[а-яё]{4,}$/.test(word)) { const cut = word.replace(RU_END, ""); return cut.length >= 3 ? cut : word; }
  if (/^[a-z]{4,}(s|x|ch|sh)es$/.test(word)) return word.slice(0, -2);
  return /^[a-z]{3,}[^s']s$/.test(word) ? word.slice(0, -1) : word;
}
export const words = (text: string): Word[] =>
  (text.toLowerCase().replace(/['’‘`ʻʼ´]/g, "").match(/[\p{L}\p{N}]+/gu) ?? []).map((raw) => ({ w: fold(raw), s: fold(root(raw)), raw })).filter((x) => x.w);

/** O'zbekcha qo'shimchalar: ko'ylak+lar+ni, qiz+lar+ga, jun+li */
const UZ_END = /^(cha|li|lik|gi|ki)?(lar)?(i|im|ing|si|imiz|ingiz|lari)?(ni|ning|ga|ka|qa|dan|da|cha|dagi|dek)?$/;
const grows = (short: string, long: string) => short.length >= 3 && long.length > short.length && long.startsWith(short) && UZ_END.test(long.slice(short.length));
/** Ko'ylak+i "ko'ylagi" bo'ladi */
const soft = (w: string) => (w.length >= 5 ? w.replace(/g(i|im|ing|ini|ining|iga|idan|ida)$/, "k") : w);

/** 1: aynan shu so'z, 0.9: qo'shimchasi boshqa, 0.5: shu harflar bilan boshlanadi, 0: boshqa so'z */
export function closeness(asked: Word, found: Word) {
  if (asked.w === found.w) return 1;
  if ((asked.s === found.s && asked.s.length >= 3) || grows(found.w, asked.w) || grows(asked.w, found.w) || soft(asked.w) === found.w) return 0.9;
  return asked.w.length >= 2 && found.w.startsWith(asked.w) ? 0.5 : 0;
}

/** Nechta harf xato: tushib qolgan, ortiqcha, boshqa yoki o'rni almashgan. limit dan oshsa, aniq soni kerak emas */
export function mistakes(a: string, b: string, limit: number) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j]!, before[j - 2]! + 1);
    }
    if (Math.min(...row) > limit) return limit + 1;
    before = last;
    last = row;
  }
  return last[b.length]!;
}
const allowed = (w: string) => (/\d/.test(w) || w.length < 4 ? 0 : w.length < 8 ? 1 : 2);

const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.", RU = "йцукенгшщзхъфывапролджэячсмитьбю";
/** Klaviatura almashtirilmagan: "rehnrf" aslida "куртка", "лщндфл" aslida "koylak" */
export const otherKeyboard = (text: string) => {
  const [from, to] = /[а-яё]/i.test(text) ? [RU, EN] : [EN, RU];
  return [...text.toLowerCase()].map((c) => to[from.indexOf(c)] ?? c).join("");
};

// ---------------------------------------------------------------- Gapdagi narx, yosh va boshqa shartlar

export type Wish = {
  /** Qolgan so'zlar: tovarning o'zi haqida */
  rest: Word[]; priceFrom: number | null; priceTo: number | null;
  /** Bolaning yoshi. months: oyda yozilgan */
  age: { from: number; to: number; months: boolean } | null;
  sale: boolean; fresh: boolean; cheap: boolean;
};

/** Son yonidagi birlik: "ming", "тыс", "ming so'm". Birinchi qavs birlikni beradi */
const UNIT = "(?: (ming|k|tis\\w*|thousand|mln|milion\\w*|som|sum\\w*))", MONEY = `(?:${UNIT}(?:lik)?(?: (?:som|sum\\w*)(?:lik)?)?)`;
const HOW = (unit: string | undefined, n: number) => (/^m(ln|il)/.test(unit ?? "") ? n * 1_000_000 : /^(ming|k|tis|thou)/.test(unit ?? "") || n < 1000 ? n * 1000 : n);
/** Yakka turgan gap bo'laklari: bular tovar nomida qidirilmaydi */
const EMPTY = new Set(words("uchun va bilan ham yoki menga kerak bormi bor qanaqa qanday eng razmer razmeri razmerli размер size o'lcham so'm so'mlik sum yosh yoshli для и с на в из или мне нужен нужна есть сум сумов цена narx narxi for and the with a an of to in").map((x) => x.w));
/** Topilsa yaxshi, topilmasa ham bo'ladi: "bolalar kiyimi", "yangi model" */
export const OPTIONAL = new Set(words("kiyim kiyimi kiyimlar kiyimlari tovar tovarlar narsa narsalar model modeli modelli modalar moda rang rangli одежда вещи вещь товар модель цвет цвета clothes clothing wear colour color product chiroyli zamonaviy sifatli красивый модный качественный beautiful").map((x) => x.w));
const among = (set: Set<string>, { w, s }: Word) => set.has(w) || set.has(s) || [...set].some((x) => grows(x, w));
const some = (text: string) => new Set(words(text).flatMap((x) => [x.w, x.s]));
const SALE = some("chegirma chegirmali chegirmada aksiya aksiyada скидка скидки распродажа акция sale discount"), FRESH = some("yangi yangilari новинка новинки новый новые new"), CHEAP = some("arzon arzoni arzonroq дешевый дешевые недорогой недорогие дешево недорого cheap cheapest");

export function readWish(query: string): Wish {
  const wish: Wish = { rest: [], priceFrom: null, priceTo: null, age: null, sale: false, fresh: false, cheap: false };
  // "300 000" bitta son, "300ming" ikki so'z
  let text = ` ${query.toLowerCase().replace(/(\d)[\s\u00a0](?=\d{3}(?!\d))/g, "$1").replace(/(\d)[.,](?=\d{3}(?!\d))/g, "$1").replace(/(\d)([\p{L}])/gu, "$1 $2").replace(/[–—]/g, "-")} `;
  // "300 minggacha" ham, "300 ming gacha" ham bir xil o'qiladi
  text = ` ${text.split(/\s+/).map((x) => (/\p{L}/u.test(x) ? fold(x).replace(/^mingacha$/, "ming gacha").replace(/^(ming|mln|milion|som|sum)(gacha|dan)$/, "$1 $2") : x)).join(" ")} `;
  const take = (pattern: string, run: (m: RegExpMatchArray) => void) => {
    const found = text.match(new RegExp(` ${pattern}(?= )`));
    if (found) { run(found); text = text.replace(found[0], " "); }
    return Boolean(found);
  };
  const range = (a: string, b: string, unitA?: string, unitB?: string) => {
    // "200-300 ming": birlik oxirida bir marta yoziladi
    const [x, y] = [HOW(unitA ?? unitB, Number(a)), HOW(unitB, Number(b))];
    [wish.priceFrom, wish.priceTo] = x <= y ? [x, y] : [y, x];
  };
  const AGE = "(yosh\\w*|yesh\\w*|lyet|let|god\\w*|year\\w*|yo)", MONTH = "(oy\\w*|mes\\w*|month\\w*)";
  const age = (months: boolean) => (m: RegExpMatchArray) => { const [a, b] = [Number(m[1]), Number(m[2] ?? m[1])]; wish.age = { from: Math.min(a, b), to: Math.max(a, b), months }; };
  take(`(\\d{1,2})(?: ?- ?(\\d{1,2}))? ${MONTH}`, age(true)) || take(`(\\d{1,2})(?: ?- ?(\\d{1,2}))? ${AGE}`, age(false));
  // Birinchi mos kelgani olinadi, shuning uchun aniqrog'i oldin turadi
  take(`(\\d+)${MONEY}? dan (\\d+)${MONEY}? gacha`, (m) => range(m[1]!, m[3]!, m[2], m[4]))
    || take(`(?:ot|from) (\\d+)${MONEY}? (?:do|to) (\\d+)${MONEY}?`, (m) => range(m[1]!, m[3]!, m[2], m[4]))
    || take(`(\\d+) ?- ?(\\d+)${MONEY}`, (m) => range(m[1]!, m[2]!, undefined, m[3]))
    || take(`(?:do|under|below|up to) (\\d{2,})${MONEY}?`, (m) => { wish.priceTo = HOW(m[2], Number(m[1])); })
    || take(`(?:ot|over|from|above) (\\d{2,})${MONEY}?`, (m) => { wish.priceFrom = HOW(m[2], Number(m[1])); })
    || take(`(\\d+)${MONEY} gacha`, (m) => { wish.priceTo = HOW(m[2], Number(m[1])); })
    || take(`(\\d{2,})${MONEY}? gacha`, (m) => { wish.priceTo = HOW(m[2], Number(m[1])); })
    || take(`(\\d{2,})${MONEY}? dan(?: (?:yuqori|qimat|kop))?`, (m) => { wish.priceFrom = HOW(m[2], Number(m[1])); })
    || take(`(\\d{2,})${MONEY}`, (m) => { wish.priceTo = HOW(m[2], Number(m[1])); });
  // Asl yozuvdan olinadi: ruscha o'zak kirillchada aniqlanadi. Ishlatilgan son va birliklar tushib qoladi
  const left = new Set(text.trim().split(/\s+/));
  for (const word of words(query.toLowerCase().replace(/(\d)[\s\u00a0](?=\d{3}(?!\d))/g, "$1").replace(/(\d)([\p{L}])/gu, "$1 $2"))) {
    if (![...left].some((x) => x === word.w || x.split(/[^\p{L}\p{N}]+/u).includes(word.w)) || EMPTY.has(word.w)) continue;
    if (among(SALE, word)) wish.sale = true;
    else if (among(FRESH, word)) wish.fresh = true;
    else if (among(CHEAP, word)) wish.cheap = true;
    else wish.rest.push(word);
  }
  return wish;
}

/** Bola kiyimining razmeri bo'yi bilan yoziladi. Yoshidan taxminiy bo'yi */
const HEIGHTS = [68, 80, 92, 98, 104, 110, 116, 122, 128, 134, 140, 146, 152, 158, 164];
const heightAt = (n: number, months: boolean) => (months ? [56, 62, 62, 62, 68, 68, 68, 74, 74, 74, 80, 80, 80][n] ?? 86 : HEIGHTS[n] ?? 170);
export function fitsAge(label: string, age: NonNullable<Wish["age"]>) {
  const size = Number(label);
  return size >= heightAt(age.from, age.months) - 3 && size <= heightAt(age.to, age.months) + (age.months ? 3 : 6);
}

// ---------------------------------------------------------------- Ro'yxat va topish

/** Bir tovarning bir joyidagi matnlar: nomi, rangi, matosi. weight: shu joyda topilsa, necha ball */
export type Field = { weight: number; texts: string[]; /** Razmer va kod: faqat to'liq mos kelsa */ exact?: boolean };
type Place = { doc: number; field: number; weight: number; exact: boolean };
type Entry = { word: Word; shown: string; places: Place[] };
export type Index = { entries: Entry[]; docs: number; groups: Word[][][]; wider: [Word[][], Word[][]][]; known: Entry[] };

export function buildIndex(docs: Field[][], own: string[][] = []): Index {
  const entries = new Map<string, Entry>();
  docs.forEach((fields, doc) => fields.forEach(({ weight, texts, exact = false }, field) => {
    for (const text of new Set(texts)) {
      const plain = text.toLowerCase().match(/[\p{L}\p{N}'’‘`ʻʼ´]+/gu) ?? [];
      for (const shown of plain) for (const word of words(shown)) {
        const key = `${word.w}|${word.s}`, entry = entries.get(key) ?? { word, shown, places: [] };
        entries.set(key, entry);
        const last = entry.places.at(-1);
        if (last?.doc !== doc || last.field !== field) entry.places.push({ doc, field, weight, exact });
      }
    }
  }));
  const list = [...entries.values()], phrase = (text: string) => words(text).filter((x) => x.w);
  const groups = [...own, ...SYNONYMS].map((g) => g.map(phrase).filter((x) => x.length));
  // Imlo xatosini tuzatishda lug'atdagi so'zlar ham hisobga olinadi: "kurtqa" do'konda faqat "пуховик" bo'lsa ham topiladi
  const extra = [...own, ...SYNONYMS, ...WIDER.map(([from]) => from)].flat().flatMap((text) => (text.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? []).flatMap((shown) => words(shown).map((word) => ({ word, shown, places: [] }))));
  return { entries: list, docs: docs.length, groups, wider: WIDER.map(([from, to]) => [from.map(phrase), to.map(phrase)]), known: [...list, ...extra] };
}

type Hits = Map<number, number>;
const best = (hits: Hits, doc: number, score: number) => { if (score > (hits.get(doc) ?? 0)) hits.set(doc, score); };

/** So'z qaysi tovarning qaysi joyida bor. weak: shu harflar bilan boshlanadigan boshqa so'zlar ham ("qiz" yozilganda "qizil") */
function lookup(index: Index, word: Word, weak: boolean) {
  const found = index.entries.flatMap((e) => { const near = closeness(word, e.word); return near ? [{ near, places: e.places }] : []; });
  const strong = found.filter((f) => f.near > 0.5);
  return (strong.length && !weak ? strong : found).flatMap(({ near, places }) => places.flatMap((p) => (p.exact && near < 1 ? [] : [{ ...p, score: p.weight * near }])));
}
/** Bir necha so'zli ibora bitta joyda to'liq turishi kerak: "bosh kiyim" nomi "bo'sh" ko'ylakka tushmaydi */
function phraseHits(index: Index, phrase: Word[], weak: boolean): Hits {
  const hits: Hits = new Map();
  const [first, ...others] = phrase.map((w) => Map.groupBy(lookup(index, w, weak), (p) => `${p.doc}-${p.field}`));
  for (const [key, places] of first ?? []) {
    if (others.every((o) => o.has(key))) best(hits, places[0]!.doc, Math.max(...places.map((p) => p.score)));
  }
  return hits;
}

const same = (a: Word, b: Word) => a.w === b.w || (a.s === b.s && a.s.length >= 3) || (b.w.length >= 3 && grows(b.w, a.w)) || soft(a.w) === b.w;
const samePhrase = (a: Word[], b: Word[]) => a.length === b.length && a.every((x, i) => same(x, b[i]!));

/** Yozilgan ibora va uning ma'nodoshlari. Topilmasa null */
function termHits(index: Index, phrase: Word[], weak: boolean) {
  const all = phraseHits(index, phrase, weak);
  const groups = index.groups.filter((g) => g.some((x) => samePhrase(phrase, x)));
  const others: [Word[], number][] = [
    ...groups.flat().map((x): [Word[], number] => [x, 0.8]),
    ...index.wider.filter(([from]) => from.some((x) => samePhrase(phrase, x))).flatMap(([, to]) => to.map((x): [Word[], number] => [x, 0.5])),
  ];
  const strong: Hits = new Map(all);
  for (const [x, share] of others) for (const [doc, score] of phraseHits(index, x, false)) best(strong, doc, score * share);
  return { hits: strong, known: groups.length > 0 || others.length > 0 };
}

const frame = (w: string) => w.replace(/[aeiou]/g, "");

/** Do'konda ham, lug'atda ham yo'q so'zga eng yaqini */
function repair(index: Index, word: Word): Entry | null {
  const limit = allowed(word.w);
  if (!limit) return null;
  let found: Entry | null = null, least = Infinity;
  for (const e of index.known) {
    if (e.word.w.length < 3 || /\d/.test(e.word.w)) continue;
    const n = Math.min(mistakes(word.w, e.word.w, limit), mistakes(word.w, e.word.s, limit) + 0.1);
    if (n > limit + 0.1) continue;
    // Teng bo'lsa: undoshlari bir xil ("palta" va "palto"), boshi bir xil, tovar nomida bor va ko'p uchraydigani
    const cost = n + (frame(word.w) === frame(e.word.w) ? 0 : 0.4) + (word.w[0] === e.word.w[0] ? 0 : 0.5) - Math.max(0, ...e.places.map((p) => p.weight)) / 50 - Math.min(e.places.length, 40) / 400;
    if (cost < least) [least, found] = [cost, e];
  }
  return found;
}

export type Found = {
  /** Tovar raqami va balli, balandidan pastiga */
  docs: { doc: number; score: number }[];
  /** So'z tuzatilgan bo'lsa, tuzatilgan yozuv */
  fixed: string | null;
  /** Hamma so'zga mos tovar yo'q, yaqinlari chiqdi */
  near: boolean;
};

/** typing: hali yozilyapti, oxirgi so'z tugamagan bo'lishi mumkin */
export function find(index: Index, asked: Word[], typing = false): Found {
  let fixed = false;
  const shown: string[] = [];
  const isKnown = (word: Word) => index.entries.some((e) => closeness(word, e.word) > 0) || index.groups.some((g) => g.some((x) => x.some((y) => same(word, y)))) || index.wider.some(([from]) => from.some((x) => x.some((y) => same(word, y))));
  const list = asked.map((word) => {
    if (OPTIONAL.has(word.w) || isKnown(word)) { shown.push(word.raw); return word; }
    const closest = repair(index, word);
    if (closest) fixed = true;
    shown.push(closest?.shown ?? word.raw);
    return closest?.word ?? word;
  });

  const terms: { hits: Hits; optional: boolean }[] = [];
  for (let i = 0; i < list.length;) {
    // Avval eng uzun ibora: "sport kostyumi" bitta tushuncha
    let taken = 0;
    for (const n of [3, 2]) {
      const phrase = list.slice(i, i + n);
      if (phrase.length < n || taken) continue;
      const { hits, known } = termHits(index, phrase, false);
      if (known && hits.size) { terms.push({ hits, optional: false }); taken = n; }
    }
    if (!taken) {
      const word = list[i]!;
      terms.push({ hits: termHits(index, [word], typing && i === list.length - 1).hits, optional: OPTIONAL.has(word.w) });
      taken = 1;
    }
    i += taken;
  }
  const needed = terms.filter((t) => !t.optional).length;
  const scores = new Map<number, { score: number; met: number }>();
  for (const { hits, optional } of terms) for (const [doc, score] of hits) {
    const own = scores.get(doc) ?? { score: 0, met: 0 };
    scores.set(doc, { score: own.score + score * (optional ? 0.3 : 1), met: own.met + (optional ? 0 : 1) });
  }
  const text = fixed ? shown.join(" ") : null;
  // Faqat "kiyim" yoki "chiroyli model" yozilgan
  if (!needed) return { docs: Array.from({ length: index.docs }, (_, doc) => ({ doc, score: scores.get(doc)?.score ?? 0 })).sort((a, b) => b.score - a.score), fixed: text, near: false };
  const top = Math.max(0, ...[...scores.values()].map((x) => x.met));
  const docs = [...scores].filter(([, x]) => x.met > 0 && x.met === top).map(([doc, x]) => ({ doc, score: x.score })).sort((a, b) => b.score - a.score || a.doc - b.doc);
  return { docs, fixed: text, near: docs.length > 0 && top < needed };
}
