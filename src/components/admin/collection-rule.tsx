import type { CollectionRule } from "@/lib/home";
import type { ruleOptions } from "@/server/marketing";
import { getT } from "@/server/staff-i18n";

type Options = Awaited<ReturnType<typeof ruleOptions>>;

/** To'plamga tovar o'zi qo'shiladigan shart */
export async function RuleFields({ rule, options }: { rule: CollectionRule | null; options: Options }) {
  const t = await getT();
  const values = new Set(rule?.values), nodes = new Set(rule?.categories);
  const box = (name: string, id: number, label: string, on: boolean) => <label key={id} className="check"><input type="checkbox" name={name} value={id} defaultChecked={on} /> {label}</label>;
  return (
    <>
      <p className="muted">{t("Belgilangan hamma shartga mos tovar o'zi qo'shiladi, mos kelmay qolsa o'zi chiqib ketadi. Bitta ro'yxatda bir nechtasini belgilasangiz, birortasi mos kelsa yetadi.")}</p>
      <details open={nodes.size > 0}><summary className="link">{t("Bo'limlar")}</summary><div className="checks">{options.categories.map((c) => box("ruleCategory", c.id, c.parent ? `${c.parent}, ${c.name}` : c.name, nodes.has(c.id)))}</div></details>
      {options.attributes.map((a) => (
        <details key={a.id} open={a.values.some((v) => values.has(v.id))}><summary className="link">{a.name}</summary><div className="checks">{a.values.map((v) => box("ruleValue", v.id, v.value, values.has(v.id)))}</div></details>
      ))}
      <label className="field"><span>{t("Eng yuqori narxi, so'm")}</span><input name="rulePrice" inputMode="numeric" defaultValue={rule?.maxPrice?.toLocaleString("ru-RU") ?? ""} /></label>
      <label className="check"><input type="checkbox" name="ruleSale" defaultChecked={rule?.sale} /> {t("Faqat chegirmadagilar")}</label>
      <label className="check"><input type="checkbox" name="ruleFresh" defaultChecked={rule?.fresh} /> {t("Faqat oxirgi 30 kunda kelganlar")}</label>
    </>
  );
}
