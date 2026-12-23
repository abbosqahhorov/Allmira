import Image from "next/image";
import Link from "next/link";
import { getReturnDays } from "@/server/content";

export const metadata = { title: "Biz haqimizda" };

export default async function AboutPage() {
  const days = await getReturnDays();
  const points = [
    ["Bir joyda", "Ona va bola kiyimi bitta buyurtmada"],
    ["Kiyib ko'rib", "Do'konda ko'rib, keyin to'laysiz"],
    ["Almashtirish oson", `Razmer to'g'ri kelmasa, ${days} kun ichida almashtirasiz`],
  ];
  return (
    <div className="wrap section info">
      <div className="about-hero">
        <div>
          <h1>Biz haqimizda</h1>
          <p>Allmira ayollar va bolalar kiyimlari do'konlari tarmog'i. Tovarni saytdan tanlab, uyga buyurtma qilsangiz ham, do'konga kelib kiyib ko'rsangiz ham bo'ladi.</p>
          <Link className="button" href="/dokonlar">Do'konlarimiz</Link>
        </div>
        <Image src="/namuna/katta1.webp" alt="Allmira kiyimlari" width={900} height={1260} sizes="(max-width: 820px) 100vw, 640px" />
      </div>
      <div className="steps-row">{points.map(([title, text]) => <div key={title} className="panel"><b>{title}</b><span>{text}</span></div>)}</div>
    </div>
  );
}
