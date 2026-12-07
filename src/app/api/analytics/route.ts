import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import {
  auditLogs,
  contactMessages,
  inventoryLogs,
  newsletterSubscribers,
  orders,
  productReviews,
  products,
  promoCodes,
} from "@/db/schema";
import { requireOwnerSession } from "@/lib/auth";
import { asc, count, desc, eq, lte } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  try {
    await ensureSeeded();

    const [
      allOrders,
      allProducts,
      lowStockProducts,
      recentInventory,
      recentAudit,
      [{ total: subscriberCount }],
      [{ total: unreadInquiries }],
      [{ total: totalReviews }],
      [{ total: activePromos }],
    ] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(products),
      db
        .select({
          id: products.id,
          title: products.title,
          slug: products.slug,
          stockCount: products.stockCount,
          inStock: products.inStock,
        })
        .from(products)
        .where(lte(products.stockCount, 8))
        .orderBy(asc(products.stockCount)),
      db
        .select()
        .from(inventoryLogs)
        .orderBy(desc(inventoryLogs.createdAt))
        .limit(20),
      db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(25),
      db.select({ total: count() }).from(newsletterSubscribers),
      db
        .select({ total: count() })
        .from(contactMessages)
        .where(eq(contactMessages.status, "new")),
      db.select({ total: count() }).from(productReviews),
      db
        .select({ total: count() })
        .from(promoCodes)
        .where(eq(promoCodes.isActive, true)),
    ]);

    const nonCancelledOrders = allOrders.filter((o) => o.status !== "cancelled");
    const totalRevenueCents = nonCancelledOrders.reduce(
      (sum, o) => sum + o.totalCents,
      0
    );
    const totalDiscountsCents = nonCancelledOrders.reduce(
      (sum, o) => sum + (o.discountCents || 0),
      0
    );
    const averageOrderCents =
      nonCancelledOrders.length > 0
        ? Math.round(totalRevenueCents / nonCancelledOrders.length)
        : 0;

    const statusCounts: Record<string, number> = {
      pending: 0,
      confirmed: 0,
      shipped: 0,
      completed: 0,
      cancelled: 0,
    };
    const productSalesMap = new Map<
      number,
      { productId: number; title: string; unitsSold: number; revenueCents: number }
    >();

    for (const order of allOrders) {
      statusCounts[order.status] = (statusCounts[order.status] || 0) + 1;
      if (order.status === "cancelled") continue;
      for (const item of order.items ?? []) {
        const prev = productSalesMap.get(item.productId) ?? {
          productId: item.productId,
          title: item.title,
          unitsSold: 0,
          revenueCents: 0,
        };
        prev.unitsSold += item.quantity;
        prev.revenueCents += item.priceCents * item.quantity;
        productSalesMap.set(item.productId, prev);
      }
    }

    const topProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.revenueCents - a.revenueCents)
      .slice(0, 5);

    const totalInventoryUnits = allProducts.reduce(
      (sum, p) => sum + (p.stockCount || 0),
      0
    );

    return Response.json({
      kpis: {
        totalRevenueCents,
        totalDiscountsCents,
        averageOrderCents,
        totalOrders: allOrders.length,
        pendingOrders: statusCounts.pending,
        totalProducts: allProducts.length,
        publishedProducts: allProducts.filter((p) => p.isPublished).length,
        totalInventoryUnits,
        subscriberCount: Number(subscriberCount),
        unreadInquiries: Number(unreadInquiries),
        totalReviews: Number(totalReviews),
        activePromos: Number(activePromos),
      },
      statusCounts,
      topProducts,
      lowStockProducts,
      recentInventory,
      recentAudit,
    });
  } catch (err) {
    console.error("GET /api/analytics error:", err);
    return Response.json(
      { error: "Unable to compute store analytics." },
      { status: 500 }
    );
  }
}
