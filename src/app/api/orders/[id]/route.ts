import { db } from "@/db";
import {
  inventoryLogs,
  orders,
  products,
  type OrderStatusEvent,
} from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerMutation } from "@/lib/auth";
import { parseSafeJsonBody } from "@/lib/security";
import { orderUpdateSchema } from "@/lib/validation";
import { eq, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

const DEFAULT_STATUS_NOTES: Record<string, string> = {
  pending: "Order placed in queue.",
  confirmed: "Order confirmed by the atelier.",
  shipped: "Order dispatched for delivery.",
  completed: "Order delivered and completed.",
  cancelled: "Order cancelled and stock returned to inventory.",
};

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  const bodyResult = await parseSafeJsonBody(req, 16 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    const { id } = await context.params;
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      return Response.json({ error: "Invalid order ID." }, { status: 400 });
    }

    const parsed = orderUpdateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload." },
        { status: 400 }
      );
    }

    const existingRows = await db
      .select()
      .from(orders)
      .where(eq(orders.id, numId))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) {
      return Response.json({ error: "Order not found." }, { status: 404 });
    }

    const nextStatus = parsed.data.status ?? existing.status;
    const nextCarrier = parsed.data.carrier ?? existing.carrier;
    const nextTracking = parsed.data.trackingNumber ?? existing.trackingNumber;
    const statusChanged = nextStatus !== existing.status;
    const trackingChanged =
      nextTracking !== existing.trackingNumber ||
      nextCarrier !== existing.carrier;

    const history: OrderStatusEvent[] = Array.isArray(existing.statusHistory)
      ? [...existing.statusHistory]
      : [];

    if (statusChanged || trackingChanged || parsed.data.statusNote) {
      const noteParts: string[] = [];
      if (parsed.data.statusNote) {
        noteParts.push(parsed.data.statusNote);
      } else if (statusChanged) {
        noteParts.push(
          DEFAULT_STATUS_NOTES[nextStatus] || `Status updated to ${nextStatus}.`
        );
      }
      if (trackingChanged && nextTracking) {
        noteParts.push(
          `Tracking: ${nextCarrier ? `${nextCarrier} · ` : ""}${nextTracking}`
        );
      }
      history.push({
        status: nextStatus,
        timestamp: new Date().toISOString(),
        note: noteParts.join(" "),
      });
    }

    const updated = await db.transaction(async (tx) => {
      // Restore stock automatically when transitioning into cancelled
      if (existing.status !== "cancelled" && nextStatus === "cancelled") {
        for (const item of existing.items ?? []) {
          const [prod] = await tx
            .select()
            .from(products)
            .where(eq(products.id, item.productId))
            .limit(1);
          if (!prod) continue;
          const [restored] = await tx
            .update(products)
            .set({
              stockCount: sql`${products.stockCount} + ${item.quantity}`,
              inStock: true,
              updatedAt: new Date(),
            })
            .where(eq(products.id, prod.id))
            .returning();

          if (restored) {
            await tx.insert(inventoryLogs).values({
              productId: prod.id,
              productTitle: prod.title,
              changeQty: item.quantity,
              previousStock: prod.stockCount,
              newStock: restored.stockCount,
              reason: "order_cancelled_restock",
              reference: existing.orderNumber,
            });
          }
        }
      }

      const [row] = await tx
        .update(orders)
        .set({
          status: nextStatus,
          carrier: nextCarrier,
          trackingNumber: nextTracking,
          statusHistory: history,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, existing.id))
        .returning();

      return row;
    });

    await recordAuditLog({
      actor: auth.owner.email,
      action: "order.updated",
      entityType: "order",
      entityId: updated.orderNumber,
      summary: `Order ${updated.orderNumber} updated to ${updated.status}${
        updated.trackingNumber ? ` (Tracking: ${updated.trackingNumber})` : ""
      }`,
    });

    return Response.json({ order: updated });
  } catch (err) {
    console.error("PATCH /api/orders/[id] error:", err);
    return Response.json(
      { error: "Unable to update order." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      return Response.json({ error: "Invalid order ID." }, { status: 400 });
    }

    const [deleted] = await db
      .delete(orders)
      .where(eq(orders.id, numId))
      .returning();

    if (deleted) {
      await recordAuditLog({
        actor: auth.owner.email,
        action: "order.deleted",
        entityType: "order",
        entityId: deleted.orderNumber,
        summary: `Deleted order ${deleted.orderNumber}`,
      });
    }

    return Response.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/orders/[id] error:", err);
    return Response.json(
      { error: "Unable to delete order." },
      { status: 500 }
    );
  }
}
