/** Namuna tovar va matnlarning ruscha va inglizchasi. Haqiqiy tovarlarniki boshqaruvda yoziladi: /boshqaruv/tarjimalar */
import "./env";
import { db } from "../src/db";
import { translations } from "../src/db/schema";
import { textKey } from "../src/server/i18n";

// Vercel yig'ayotganda (--sinov) faqat sinov saytida va bir marta: egasi o'chirgan tarjima qaytib kelmasin
if (process.argv.includes("--sinov") && (process.env.NAMUNA !== "1" || (await db.$count(translations)))) process.exit(0);

const SAMPLES: [source: string, ru: string, en: string][] = [
  ["Charm sumka", "Кожаная сумка", "Leather bag"],
  ["Qopqoqli kichik sumka. Tasmasi uzayadi, yelkaga ham, qiya ham taqiladi.", "Небольшая сумка с клапаном. Ремень регулируется: можно носить на плече или через плечо.", "A small flap bag. The strap adjusts, so you can wear it on the shoulder or across the body."],
  ["Keng jinsi shim", "Широкие джинсы", "Wide-leg jeans"],
  ["Beli baland, pochasi keng jinsi.", "Джинсы с высокой посадкой и широкими штанинами.", "High-waisted jeans with wide legs."],
  ["Issiq kombinezon", "Тёплый комбинезон", "Warm romper"],
  ["Old tomoni tugmali yumshoq kombinezon. Qalpoqcha va paypoqchasi birga.", "Мягкий комбинезон на пуговицах спереди. В комплекте шапочка и носочки.", "A soft romper that buttons at the front. Comes with a hat and socks."],
  ["To'qilgan sviter", "Вязаный свитер", "Knitted sweater"],
  ["Yirik to'qilgan, bo'sh bichimli sviter.", "Свитер крупной вязки свободного кроя.", "A chunky knit sweater with a loose fit."],
  ["Issiq kurtka", "Тёплая куртка", "Warm jacket"],
  ["Yengil va issiq kurtka. Kapyushoni bor, zanjirli qulfini bola o'zi taqa oladi.", "Лёгкая и тёплая куртка с капюшоном. Молнию ребёнок застегнёт сам.", "A light, warm jacket with a hood. Children can do up the zip themselves."],
  ["Baxmal ko'ylak", "Бархатное платье", "Velvet dress"],
  ["Oq yoqali baxmal ko'ylak. Orqasida tugmasi bor, beli burma.", "Бархатное платье с белым воротником. Застёжка на пуговицу сзади, сборка на талии.", "A velvet dress with a white collar. It buttons at the back and is gathered at the waist."],
  ["Ikki qismli kostyum", "Костюм-двойка", "Two-piece suit"],
  ["Pidjak va keng shim. Ikkalasini alohida ham kiysa bo'ladi.", "Пиджак и широкие брюки. Их можно носить и по отдельности.", "A blazer and wide trousers. You can also wear them separately."],
  ["Atlas ko'ylak", "Атласное платье", "Satin dress"],
  ["Beli bog'ichli, tizzadan past atlas ko'ylak. Yengi uzun, yoqasi yopiq.", "Атласное платье ниже колена с поясом. Длинные рукава, закрытый ворот.", "A satin dress that falls below the knee and ties at the waist. Long sleeves and a high neck."],
  ["Jun palto", "Шерстяное пальто", "Wool coat"],
  ["Ikki qator tugmali, to'g'ri bichimli palto. Ichidan qalin sviter ham sig'adi.", "Двубортное пальто прямого кроя. Под него поместится и толстый свитер.", "A straight-cut, double-breasted coat with room for a thick sweater underneath."],
  ["24 × 18 × 8 sm", "24 × 18 × 8 см", "24 × 18 × 8 cm"],
  ["Kombinezon, qalpoq, paypoq", "Комбинезон, шапочка, носочки", "Romper, hat, socks"],
  ["Pidjak, shim", "Пиджак, брюки", "Blazer, trousers"],
  ["Kuz, qish", "Осень, зима", "Autumn, winter"],
  ["Qish, bahor", "Зима, весна", "Winter, spring"],
  ["Qishki palto va kurtkalar", "Зимние пальто и куртки", "Winter coats and jackets"],
  ["Ayollar va bolalarga chegirma narxda", "Со скидкой для женщин и детей", "On sale for women and children"],
  ["Chegirmalarni ko'rish", "Смотреть скидки", "See the sale"],
  ["Maktab va sayrga issiq kiyim", "Тёплая одежда для школы и прогулок", "Warm clothes for school and play"],
  ["3 yoshdan 10 yoshgacha, 104–140 razmer", "От 3 до 10 лет, размеры 104–140", "Ages 3 to 10, sizes 104–140"],
  ["Bolalarga tanlash", "Выбрать детям", "Shop for kids"],
  ["Ona va qizga bir xil rang", "Один цвет для мамы и дочки", "Matching colours for mum and daughter"],
  ["Atlas va baxmal ko'ylak", "Атласные и бархатные платья", "Satin and velvet dresses"],
  ["Ko'ylaklarni ko'rish", "Смотреть платья", "See the dresses"],
  ["Maktabga va bog'chaga", "Для школы и детского сада", "For school and nursery"],
  ["Kurtka, ko'ylak va shimlar", "Куртки, платья и брюки", "Jackets, dresses and trousers"],
  ["Ishga to'plam", "Для работы", "For work"],
  ["Kostyum, palto, sumka", "Костюм, пальто, сумка", "Suit, coat, bag"],
  ["Bayramga", "Для праздника", "For celebrations"],
  ["Ona va qizga ko'ylaklar", "Платья для мамы и дочки", "Dresses for mum and daughter"],
  ["Sayrga", "Для прогулок", "For days out"],
  ["Jinsi, sviter va kurtkalar", "Джинсы, свитеры и куртки", "Jeans, sweaters and jackets"],
  ["Uyga va sovg'aga", "Для дома и в подарок", "For home and gifts"],
  ["Yumshoq, issiq kiyimlar", "Мягкая тёплая одежда", "Soft, warm clothes"],
  ["Obrazni to'liq oling", "Соберите образ целиком", "Get the full look"],
  ["Suratdagi to'rt tovar ham do'konimizda bor.", "Все четыре вещи с фото есть в нашем магазине.", "All four items in the photo are in our store."],
];

await db.insert(translations).values(SAMPLES.flatMap(([source, ru, en]) => [
  { lang: "ru", key: textKey(source), source, text: ru }, { lang: "en", key: textKey(source), source, text: en },
])).onConflictDoNothing();
console.log(`${SAMPLES.length} ta namuna matn tarjimasi yozildi`);
process.exit(0);
