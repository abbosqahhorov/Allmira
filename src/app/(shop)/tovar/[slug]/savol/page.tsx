import { notFound } from "next/navigation";
import { FeedbackForm, PhoneField } from "@/components/shop/feedback-form";
import { InfoPage } from "@/components/shop/page";
import { ProductLine } from "@/components/shop/product-line";
import { getAllCards } from "@/server/catalog";
import { submitQuestion } from "../../../actions";

export const metadata = { title: "Savol berish", robots: { index: false } };

export default async function QuestionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = (await getAllCards()).find((c) => c.slug === slug) ?? notFound();
  return (
    <InfoPage title="Savol berish" narrow>
      <ProductLine card={card} />
      <section className="panel">
        <FeedbackForm action={submitQuestion.bind(null, card.productId)} button="Savolni yuborish">
          <label className="field"><span>Savolingiz</span><textarea name="text" rows={4} required maxLength={2000} placeholder="Masalan: bo'yim 160, uzunligi qayergacha tushadi?" /></label>
          <PhoneField />
          <p className="muted">Foydali savollar javobi bilan tovar sahifasida ham chiqadi. Telefoningiz ko'rsatilmaydi.</p>
        </FeedbackForm>
      </section>
    </InfoPage>
  );
}
