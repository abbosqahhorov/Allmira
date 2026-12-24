import { formatPhone, ORDER_STATUS, PAYMENT_METHOD, tashkentDay } from "@/lib/format";
import { listOrders } from "@/server/admin-orders";
import { sampleFile } from "@/server/import";
import { listCustomers } from "@/server/people";
import { can, isManager } from "@/server/actor";
import { names, readFilter } from "@/server/breakdown";
import { sectionFor, readPeriod, SECTIONS, type SectionId } from "@/server/analytics";
import { reportFile } from "@/server/report-file";
import { currentStaff } from "@/server/session";
import { getT } from "@/server/staff-i18n";

type Cell = string | number;

/** Excel formulasi bo'lib ochilib ketmasligi uchun =, +, -, @ bilan boshlangan matn oldiga ' qo'yiladi */
const cell = (value: Cell) => (typeof value === "number" ? String(value) : `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`);

/** Excel o'zbek va rus tilida ustunni nuqtali vergul bilan ajratadi */
const csv = (rows: Cell[][]) => `\uFEFF${rows.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;

const xlsx = (name: string) => ({
  "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "content-disposition": `attachment; filename="${name}.xlsx"`, "cache-control": "no-store",
});

export async function GET(request: Request, { params }: { params: Promise<{ nima: string }> }) {
  const actor = await currentStaff();
  if (!actor) return Response.redirect(new URL("/boshqaruv/kirish", request.url));
  const { nima } = await params;
  const exports = can(actor, "eksport");
  if (nima === "namuna" && can(actor, "tovar_ozgartirish")) {
    return new Response(await sampleFile(), {
      headers: xlsx("allmira-tovarlar-namuna"),
    });
  }
  const t = await getT(), head = (...names: string[]) => names.map(t.say);
  let rows: Cell[][];
  if (nima === "buyurtmalar" && isManager(actor)) {
    const orders = await listOrders(actor, {}, 10_000);
    rows = [
      head("Raqam", "Vaqt", "Holat", "Mijoz", "Telefon", "Tovarlar", "Olish", "Do'kon", "Manzil", "Kuryer", "To'lov", "Jami, so'm"),
      ...orders.map((o) => [
        o.id, t.dateTime(o.createdAt), t.say(ORDER_STATUS[o.status]), o.name, formatPhone(o.phone).slice(1), o.items ?? "",
        o.deliveryType === "pickup" ? t("Do'kondan") : t("Yetkazish"), o.store, o.address, o.courier ?? "", t.say(PAYMENT_METHOD[o.paymentMethod]), o.total,
      ]),
    ];
  } else if (nima === "mijozlar" && exports && can(actor, "mijozlar")) {
    const customers = await listCustomers("", 50_000);
    rows = [head("Mijoz", "Telefon", "Buyurtmalar", "Olgan tovarlari, so'm", "Izoh"), ...customers.map((c) => [c.name, formatPhone(c.phone).slice(1), c.orders, c.spent, c.note])];
  } else if (nima === "hisobot" && exports && can(actor, "hisobot")) {
    const query = Object.fromEntries(new URL(request.url).searchParams), { period } = readPeriod(query);
    const all = Object.keys(SECTIONS) as SectionId[], one = all.find((id) => id === query.bolim);
    const picked = one ? [one] : all, sections = [], filter = one === "qayerda" ? readFilter(query, await names()) : undefined;
    // Navbat bilan: bazaga bir paytda o'nlab so'rov yuborilmaydi
    for (const id of picked) sections.push({ name: SECTIONS[id], ...(await sectionFor(actor, id, period, filter)) });
    return new Response(await reportFile(t, period, sections), { headers: xlsx(`allmira-hisobot-${one ?? "hammasi"}-${period.from}-${period.to}`) });
  } else {
    return new Response(t("Topilmadi"), { status: 404 });
  }
  return new Response(csv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="allmira-${nima}-${tashkentDay()}.csv"`,
      "cache-control": "no-store",
    },
  });
}
