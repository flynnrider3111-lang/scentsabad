import crypto from "crypto";
import { db } from "@/db";
import { ensureSeeded, getStoreSettingsSafe } from "@/db/bootstrap";
import {
  inventoryLogs,
  orders,
  products,
  promoCodes,
  type OrderItem,
  type OrderStatusEvent,
} from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerSession } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseSafeJsonBody } from "@/lib/security";
import { orderCreateSchema } from "@/lib/validation";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

class OrderBusinessError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(orders)
      .orderBy(desc(orders.createdAt))
      .limit(200);
    return Response.json({ orders: rows });
  } catch (err) {
    console.error("GET /api/orders error:", err);
    return Response.json(
      { error: "Unable to fetch orders." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const rl = await checkRateLimit(req, "orders:create", 15, 15 * 60 * 1000);
  if (!rl.ok) return rl.response;

  const bodyResult = await parseSafeJsonBody(req, 32 * 1024);
  if (!bodyResult.ok) return bodyResult.response;

  try {
    await ensureSeeded();
    const parsed = orderCreateSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || "Invalid order details." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const settings = await getStoreSettingsSafe();
    const freeThreshold = settings?.freeShippingThresholdCents ?? 12000;
    const flatShipping = settings?.flatShippingCents ?? 1200;

    // Aggregate duplicate productId entries in the submitted bag
    const mergedMap = new Map<number, number>();
    for (const item of data.items) {
      mergedMap.set(
        item.productId,
        Math.min(50, (mergedMap.get(item.productId) ?? 0) + item.quantity)
      );
    }
    const mergedItems = Array.from(mergedMap.entries()).map(
      ([productId, quantity]) => ({ productId, quantity })
    );

    const randomCode = crypto.randomInt(1000, 9999);
    const suffix = crypto.randomBytes(1).toString("hex").toUpperCase();
    const orderNumber = `SA-${randomCode}${suffix}`;

    const created = await db.transaction(async (tx) => {
      const productIds = mergedItems.map((i) => i.productId);
      const catalogRows = await tx
        .select()
        .from(products)
        .where(inArray(products.id, productIds));

      const productMap = new Map(catalogRows.map((p) => [p.id, p]));

      const resolvedItems: OrderItem[] = [];
      let subtotalCents = 0;

      for (const item of mergedItems) {
        const product = productMap.get(item.productId);
        if (!product || !product.isPublished) {
          throw new OrderBusinessError(
            "One of the fragrances in your bag is no longer available.",
            400
          );
        }
        if (!product.inStock) {
          throw new OrderBusinessError(
            `${product.title} is currently sold out.`,
            409
          );
        }

        // Atomic conditional stock decrement to prevent overselling
        const [decremented] = await tx
          .update(products)
          .set({
            stockCount: sql`${products.stockCount} - ${item.quantity}`,
            inStock: sql`(${products.stockCount} - ${item.quantity}) > 0`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(products.id, product.id),
              gte(products.stockCount, item.quantity)
            )
          )
          .returning();

        if (!decremented) {
          throw new OrderBusinessError(
            product.stockCount <= 0
              ? `${product.title} just sold out.`
              : `Only ${product.stockCount} left in stock for ${product.title}.`,
            409
          );
        }

        await tx.insert(inventoryLogs).values({
          productId: product.id,
          productTitle: product.title,
          changeQty: -item.quantity,
          previousStock: product.stockCount,
          newStock: decremented.stockCount,
          reason: "order_placed",
          reference: orderNumber,
        });

        subtotalCents += product.priceCents * item.quantity;
        resolvedItems.push({
          productId: product.id,
          slug: product.slug,
          title: product.title,
          volumeMl: product.volumeMl,
          priceCents: product.priceCents,
          quantity: item.quantity,
          imageUrl: product.primaryImageUrl,
        });
      }

      // Authoritative promo code validation & atomic redemption
      let appliedPromoCode: string | null = null;
      let discountCents = 0;

      if (data.promoCode) {
        const [promo] = await tx
          .select()
          .from(promoCodes)
          .where(eq(promoCodes.code, data.promoCode))
          .limit(1);

        if (!promo || !promo.isActive) {
          throw new OrderBusinessError("Promo code is invalid or inactive.");
        }
        if (promo.expiresAt && new Date(promo.expiresAt) < new Date()) {
          throw new OrderBusinessError("That promo code has expired.");
        }
        if (promo.maxUses !== null && promo.usedCount >= promo.maxUses) {
          throw new OrderBusinessError(
            "That promo code has reached its redemption limit."
          );
        }
        if (subtotalCents < promo.minOrderCents) {
          throw new OrderBusinessError(
            `Minimum order of ${(promo.minOrderCents / 100).toFixed(2)} required for code ${promo.code}.`
          );
        }

        discountCents =
          promo.type === "percentage"
            ? Math.round((subtotalCents * promo.value) / 100)
            : Math.min(subtotalCents, promo.value);

        const [updatedPromo] = await tx
          .update(promoCodes)
          .set({
            usedCount: sql`${promoCodes.usedCount} + 1`,
          })
          .where(
            promo.maxUses !== null
              ? and(
                  eq(promoCodes.id, promo.id),
                  sql`${promoCodes.usedCount} < ${promo.maxUses}`
                )
              : eq(promoCodes.id, promo.id)
          )
          .returning();

        if (!updatedPromo) {
          throw new OrderBusinessError(
            "That promo code just reached its usage limit."
          );
        }

        appliedPromoCode = promo.code;
      }

      const discountedSubtotal = Math.max(0, subtotalCents - discountCents);
      const shippingCents =
        discountedSubtotal >= freeThreshold ? 0 : flatShipping;
      const totalCents = discountedSubtotal + shippingCents;

      const initialHistory: OrderStatusEvent[] = [
        {
          status: "pending",
          timestamp: new Date().toISOString(),
          note: appliedPromoCode
            ? `Order request received with code ${appliedPromoCode}.`
            : "Order request received and inventory reserved.",
        },
      ];

      const [orderRow] = await tx
        .insert(orders)
        .values({
          orderNumber,
          customerName: data.customerName,
          customerEmail: data.customerEmail.toLowerCase(),
          customerPhone: data.customerPhone,
          shippingAddress: data.shippingAddress,
          notes: data.notes ?? "",
          items: resolvedItems,
          promoCode: appliedPromoCode,
          discountCents,
          subtotalCents,
          shippingCents,
          totalCents,
          status: "pending",
          carrier: "",
          trackingNumber: "",
          statusHistory: initialHistory,
          updatedAt: new Date(),
        })
        .returning();

      return orderRow;
    });

    await recordAuditLog({
      actor: data.customerEmail.toLowerCase(),
      action: "order.created",
      entityType: "order",
      entityId: created.orderNumber,
      summary: `New order ${created.orderNumber} (${resolvedSummary(created.items)}) totaling ${(created.totalCents / 100).toFixed(2)}`,
    });

    return Response.json(
      {
        order: {
          id: created.id,
          orderNumber: created.orderNumber,
          promoCode: created.promoCode,
          discountCents: created.discountCents,
          subtotalCents: created.subtotalCents,
          shippingCents: created.shippingCents,
          totalCents: created.totalCents,
          status: created.status,
          items: created.items,
          createdAt: created.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof OrderBusinessError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/orders error:", err);
    return Response.json(
      { error: "Unable to place your order request right now." },
      { status: 500 }
    );
  }
}

function resolvedSummary(items: OrderItem[]): string {
  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  return `${count} ${count === 1 ? "item" : "items"}`;
}
