import { Legal } from "@/components/shop/legal";

export const metadata = { title: "Shaxsiy ma'lumotlar siyosati" };

export default function PrivacyPage() {
  return (
    <Legal
      title="Shaxsiy ma'lumotlar siyosati"
      parts={[
        ["Nimalarni yig'amiz", "Buyurtma uchun ism, telefon, yetkazish manzili va buyurtmalar tarixi. Savol, sharh yoki xabar yozsangiz, uning matni."],
        ["Nima uchun", "Buyurtmani yetkazish, almashtirish va savolingizga javob berish uchun."],
        ["Kim ko'radi", "Do'kon xodimlari va shu buyurtmani olib boradigan kuryer. Kuryer faqat o'ziga berilgan buyurtmalarni ko'radi."],
        ["Qurilmangizda turadigani", "Savat, sevimlilar, ko'rilgan tovarlar, razmerlar, saqlangan manzil va buyurtmalaringiz havolasi shu brauzerda saqlanadi. Reklama havolasidan kirsangiz, qaysi reklama ekani ham yoziladi."],
        ["Bolalar ma'lumoti", "Bolaning faqat razmeri belgilanadi, ismi so'ralmaydi."],
        ["Qancha saqlaymiz", "Buyurtma ma'lumotini saqlash muddati yurist bilan kelishib yoziladi."],
        ["O'chirish", "Brauzerdagi ma'lumotni Kabinetdagi tugma bilan o'zingiz o'chirasiz. Buyurtma ma'lumotini o'chirish uchun Aloqa sahifasida yozing."],
      ]}
    />
  );
}
