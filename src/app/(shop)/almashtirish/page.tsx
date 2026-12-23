import Link from "next/link";
import { InfoPage } from "@/components/shop/page";
import { getReturnDays } from "@/server/content";

export const metadata = { title: "Almashtirish va qaytarish" };

const STEPS = [
  ["So'rov yuboring", "Buyurtma sahifasida Almashtirish yoki qaytarish tugmasini bosing, kerakli razmerni tanlang."],
  ["Tovarni bering", "Tanlagan do'koningizga olib boring yoki kuryerga topshiring."],
  ["Yangisini oling", "Shu tovarning boshqa razmeri beriladi. Uning narxi boshqa bo'lsa, farqi oldindan ko'rinadi."],
];

export default async function ReturnsPage() {
  const days = await getReturnDays();
  return (
    <InfoPage title="Almashtirish va qaytarish">
      <div className="steps-row">
        {STEPS.map(([title, text], i) => <div key={title} className="panel"><i>{i + 1}</i><b>{title}</b><span>{text}</span></div>)}
      </div>
      <div className="two">
        <section className="panel"><h2>Qabul qilamiz</h2><p>{days} kun ichida, kiyilmagan, yorlig'i olinmagan tovarni.</p></section>
        <section className="panel"><h2>Pul qaytarish</h2><p>Do'kon tovarni ko'rib chiqqandan keyin naqd yoki kartaga qaytariladi.</p></section>
      </div>
      <Link className="button" href="/kabinet/buyurtmalar">Buyurtmamni almashtirish</Link>
    </InfoPage>
  );
}
