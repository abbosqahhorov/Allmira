export type Faq = { title: string; items: { question: string; answer: string }[] };

/** Ko'p so'raladigan savollar. Narx va muddat bazadan olinadi, matn tizim haqiqatda qiladigan ishni aytadi */
export function buildFaq({ cheapest, returnDays }: { cheapest: string | null; returnDays: number }): Faq[] {
  return [
    {
      title: "Yetkazish",
      items: [
        { question: "Buyurtma necha kunda keladi?", answer: "Muddat hududga bog'liq, u Yetkazish va to'lov sahifasida yozilgan. Kunni buyurtma berishda o'zingiz tanlaysiz." },
        { question: "Yetkazish qancha turadi?", answer: `${cheapest ? `Hududga qarab ${cheapest}dan. ` : ""}Do'kondan olib ketish bepul.` },
        { question: "Buyurtmam qayerdaligini qanday bilaman?", answer: "Buyurtmam qayerda sahifasiga buyurtma raqami va telefoningizni yozing. Shu qurilmadan bergan buyurtmalaringiz Kabinetda ham turadi." },
      ],
    },
    {
      title: "To'lov",
      items: [
        { question: "Pulni qachon to'layman?", answer: "Tovarni olganda, naqd yoki karta bilan." },
        { question: "Narx o'zgarsa nima bo'ladi?", answer: "Buyurtma bergan paytdagi narx saqlanadi." },
      ],
    },
    {
      title: "Almashtirish",
      items: [
        { question: "Razmeri to'g'ri kelmasa nima qilaman?", answer: `${returnDays} kun ichida boshqa razmerga almashtirasiz. Buyurtma sahifasidagi Almashtirish tugmasini bosing, tovarni do'konga olib boring yoki kuryerga bering.` },
        { question: "Tovar qanday holatda bo'lishi kerak?", answer: "Kiyilmagan va yorlig'i olinmagan bo'lsin." },
      ],
    },
    {
      title: "Buyurtma",
      items: [
        { question: "Ro'yxatdan o'tish shartmi?", answer: "Yo'q. Ism va telefon raqami yetadi." },
        { question: "Buyurtma qilsam, do'konda kiyib ko'rsam bo'ladimi?", answer: "Ha. Buyurtmada Do'kondan olamanni tanlang, kiyib ko'rib, keyin to'laysiz." },
        { question: "Buyurtmani bekor qilsam bo'ladimi?", answer: "Ha. Operator buyurtmani tasdiqlash uchun qo'ng'iroq qilganda ayting yoki bizga o'zingiz yozing." },
      ],
    },
  ];
}
