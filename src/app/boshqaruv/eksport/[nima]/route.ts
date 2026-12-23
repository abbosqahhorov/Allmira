import { formatDateTime, formatPhone, ORDER_STATUS, PAYMENT_METHOD, tashkentDay } from "@/lib/format";
import { listOrders } from "@/server/admin-orders";
import { sampleFile } from "@/server/import";
import { listCustomers } from "@/server/people";
import { lastDays, salesByDay } from "@/server/reports";
import { currentStaff } from "@/server/session";

type Cell = string | number;

/** Excel formulasi bo'lib ochilib ketmasligi uchun =, +, -, @ bilan boshlangan matn oldiga ' qo'yiladi */
const cell = (value: Cell) => (typeof value === "number" ? String(value) : `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`);

/** Excel o'zbek va rus tilida ustunni nuqtali vergul bilan ajratadi */
const csv = (rows: Cell[][]) => `\uFEFF${rows.map((r) => r.map(cell).join(";")).join("\r\n")}\r\n`;

export async function GET(request: Request, { params }: { params: Promise<{ nima: string }> }) {
  const actor = await currentStaff();
  if (!actor) return Response.redirect(new URL("/boshqaruv/kirish", request.url));
  const { nima } = await params;
  const owner = actor.role === "owner";
  if (nima === "namuna" && owner) {
    return new Response(await sampleFile(), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": 'attachment; filename="allmira-tovarlar-namuna.xlsx"',
        "cache-control": "no-store",
      },
    });
  }
  let rows: Cell[][];
  if (nima === "buyurtmalar" && (owner || actor.role === "operator")) {
    const orders = await listOrders(actor, {}, 10_000);
    rows = [
      ["Raqam", "Vaqt", "Holat", "Mijoz", "Telefon", "Tovarlar", "Olish", "Do'kon", "Manzil", "Kuryer", "To'lov", "Jami, so'm"],
      ...orders.map((o) => [
        o.id, formatDateTime(o.createdAt), ORDER_STATUS[o.status], o.name, formatPhone(o.phone).slice(1), o.items ?? "",
        o.deliveryType === "pickup" ? "Do'kondan" : "Yetkazish", o.store, o.address, o.courier ?? "", PAYMENT_METHOD[o.paymentMethod], o.total,
      ]),
    ];
  } else if (nima === "mijozlar" && owner) {
    const customers = await listCustomers("", 50_000);
    rows = [["Mijoz", "Telefon", "Buyurtmalar", "Olgan tovarlari, so'm", "Izoh"], ...customers.map((c) => [c.name, formatPhone(c.phone).slice(1), c.orders, c.spent, c.note])];
  } else if (nima === "hisobot" && owner) {
    const days = await salesByDay(lastDays(new URL(request.url).searchParams.get("kun") === "30" ? 30 : 7));
    rows = [["Kun", "Buyurtmalar", "Savdo, so'm", "Olingan narxi, so'm", "Foyda, so'm"], ...days.map((d) => [d.day, d.orders, d.revenue, d.cost, d.revenue - d.cost])];
  } else {
    return new Response("Topilmadi", { status: 404 });
  }
  return new Response(csv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="allmira-${nima}-${tashkentDay()}.csv"`,
      "cache-control": "no-store",
    },
  });
}
