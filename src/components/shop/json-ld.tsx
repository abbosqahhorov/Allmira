/** "<" almashtiriladi: tovar nomi yoki sharh orqali sahifaga kod kirita olmaydi */
export const JsonLd = ({ data }: { data: unknown }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
);
