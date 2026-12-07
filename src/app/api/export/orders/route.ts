import { db } from "@/db";
import { orders } from "@/db/schema";
import { requireOwnerSession } from "@/lib/auth";
import { sanitizeCsvCell } from "@/lib/security";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  try {
    const rows = await db
      .select()
      .from(orders)
      .orderBy(desc(orders.createdAt));

    const header = [
      "Order Number",
      "Date",
      "Status",
      "Customer Name",
      "Email",
      "Phone",
      "Address",
      "Items",
      "Promo Code",
      "Subtotal",
      "Discount",
      "Shipping",
      "Total",
      "Carrier",
      "Tracking Number",
      "Notes",
    ];

    const lines = [header.map(sanitizeCsvCell).join(",")];

    for (const o of rows) {
      const itemsText = (o.items ?? [])
        .map((i) => `${i.quantity}x ${i.title} (${i.volumeMl})`)
        .join("; ");
      lines.push(
        [
          o.orderNumber,
          new Date(o.createdAt).toISOString(),
          o.status,
          o.customerName,
          o.customerEmail,
          o.customerPhone,
          o.shippingAddress,
          itemsText,
          o.promoCode ?? "",
          (o.subtotalCents / 100).toFixed(2),
          ((o.discountCents ?? 0) / 100).toFixed(2),
          (o.shippingCents / 100).toFixed(2),
          (o.totalCents / 100).toFixed(2),
          o.carrier ?? "",
          o.trackingNumber ?? "",
          o.notes ?? "",
        ]
          .map(sanitizeCsvCell)
          .join(",")
      );
    }

    const csv = lines.join("\r\n");
    const stamp = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="SCENTSABAD-orders-${stamp}.csv"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("GET /api/export/orders error:", err);
    return Response.json(
      { error: "Unable to export orders CSV." },
      { status: 500 }
    );
  }
}
