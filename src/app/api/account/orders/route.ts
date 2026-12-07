import { db } from "@/db";
import { orders } from "@/db/schema";
import { requireUserSession } from "@/lib/auth-user";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUserSession();
  if (!auth.ok) return auth.response;
  const rows = await db.select({ orderNumber: orders.orderNumber, status: orders.status, carrier: orders.carrier, trackingNumber: orders.trackingNumber, totalCents: orders.totalCents, createdAt: orders.createdAt, items: orders.items })
    .from(orders).where(eq(orders.customerEmail, auth.user.email)).orderBy(desc(orders.createdAt)).limit(50);
  return Response.json({ orders: rows }, { headers: { "Cache-Control": "private, no-store" } });
}
