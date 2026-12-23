import { Legal } from "@/components/shop/legal";
import { getReturnDays } from "@/server/content";

export const metadata = { title: "Ommaviy oferta" };

export default async function OfferPage() {
  const days = await getReturnDays();
  return (
    <Legal
      title="Ommaviy oferta"
      parts={[
        ["Umumiy qoidalar", "Bu hujjat Allmira do'konlari va saytdan buyurtma bergan xaridor o'rtasidagi kelishuv. Xaridor buyurtmani tasdiqlaganda shu qoidalarga rozi bo'ladi."],
        ["Buyurtma berish", "Buyurtma uchun ism va telefon raqami yetadi. Operator qo'ng'iroq qilib, tovar va manzilni aniqlaydi, shundan keyin buyurtma tasdiqlanadi."],
        ["Narx va to'lov", "Narx so'mda ko'rsatiladi va buyurtma bergan paytdagidek qoladi. To'lov tovarni olganda, naqd yoki karta bilan qilinadi."],
        ["Yetkazish", "Hududlar, narx va muddat Yetkazish va to'lov sahifasida yozilgan. Do'kondan olib ketish bepul."],
        ["Almashtirish va qaytarish", `Kiyilmagan va yorlig'i olinmagan tovar ${days} kun ichida almashtiriladi yoki qaytariladi. Pul do'kon tovarni ko'rib chiqqandan keyin qaytadi.`],
        ["Tomonlarning javobgarligi", "Nizo chiqsa, avval kelishib hal qilinadi, kelishilmasa O'zbekiston Respublikasi qonunlari bo'yicha ko'riladi."],
        ["Rekvizitlar", "Yuridik nom, STIR, manzil va telefon bu yerga yoziladi."],
      ]}
    />
  );
}
