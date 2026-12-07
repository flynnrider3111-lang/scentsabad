import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { orders } from "@/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseSafeJsonBody } from "@/lib/security";
import { orderTrackSchema } from "@/lib/validation";
import { and, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const rl = await checkRateLimit(req, "orders:track", 20, 15 * 60 * 1000);
  if (!rl.ok) return rl.response;

  const bodyResult = await parseSafeJsonBody(req, 8 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    await ensureSeeded();
    const parsed = orderTrackSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Invalid lookup details." },
        { status: 400 }
      );
    }

    const normalizedRef = parsed.data.orderNumber.toUpperCase();
    const normalizedEmail = parsed.data.email.toLowerCase();

    const [order] = await db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.orderNumber, normalizedRef),
          eq(orders.customerEmail, normalizedEmail)
        )
      )
      .limit(1);

    if (!order) {
      return Response.json(
        {
          error:
            "No order matched that reference number and email address. Please verify both fields.",
        },
        { status: 404 }
      );
    }

    return Response.json({
      order: {
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        status: order.status,
        carrier: order.carrier,
        trackingNumber: order.trackingNumber,
        promoCode: order.promoCode,
        discountCents: order.discountCents,
        subtotalCents: order.subtotalCents,
        shippingCents: order.shippingCents,
        totalCents: order.totalCents,
        items: order.items,
        statusHistory: order.statusHistory,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      },
    });
  } catch (err) {
    console.error("POST /api/orders/track error:", err);
    return Response.json(
      { error: "Unable to look up order status right now." },
      { status: 500 }
    );
  }
}
