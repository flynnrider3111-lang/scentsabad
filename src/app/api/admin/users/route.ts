import { db } from "@/db";
import { authSessions, roles, users } from "@/db/schema";
import { requireOwnerSession } from "@/lib/auth";
import { escapeLikePattern } from "@/lib/security";
import { and, asc, count, eq, ilike, or, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;
  try {
    const url = new URL(req.url);
    const query = url.searchParams.get("q")?.trim().slice(0, 80) || "";
    const status = url.searchParams.get("status")?.trim();
    const role = url.searchParams.get("role")?.trim();
    const page = Math.min(10000, Math.max(0, Number(url.searchParams.get("page")) || 0));
    const pageSize = 25;
    const filters = [];
    if (status && ["active", "pending_verification", "suspended"].includes(status)) filters.push(eq(users.status, status));
    if (role && ["customer", "support"].includes(role)) filters.push(eq(users.role, role));
    if (query) {
      const p = `%${escapeLikePattern(query)}%`;
      filters.push(or(ilike(users.email, p), ilike(users.displayName, p), sql`CAST(${users.id} AS TEXT) ILIKE ${p}`));
    }
    const list = await db.select({
      id: users.id, email: users.email, displayName: users.displayName, role: users.role,
      status: users.status, emailVerifiedAt: users.emailVerifiedAt,
      failedLoginCount: users.failedLoginCount, lockedUntil: users.lockedUntil,
      lastLoginAt: users.lastLoginAt, createdAt: users.createdAt,
      activeSessionCount: sql<number>`(SELECT count(*) FROM auth_sessions s WHERE s.user_id = ${users.id} AND s.expires_at > now())`,
    }).from(users).where(filters.length ? and(...filters) : undefined)
      .orderBy(asc(users.email)).limit(pageSize).offset(page * pageSize);
    const [{ total }] = await db.select({ total: count() }).from(users);
    const [{ verified }] = await db.select({ verified: count() }).from(users).where(sql`${users.emailVerifiedAt} IS NOT NULL`);
    const [{ active }] = await db.select({ active: count() }).from(users).where(eq(users.status, "active"));
    const [{ pending }] = await db.select({ pending: count() }).from(users).where(eq(users.status, "pending_verification"));
    const [{ suspended }] = await db.select({ suspended: count() }).from(users).where(eq(users.status, "suspended"));
    const [{ sessionTotal }] = await db.select({ sessionTotal: count() }).from(authSessions).where(sql`${authSessions.expiresAt} > now()`);
    return Response.json({ users: list, pagination: { page, pageSize, total: Number(total) }, stats: { total: Number(total), verified: Number(verified), active: Number(active), pending: Number(pending), suspended: Number(suspended), activeSessions: Number(sessionTotal) } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Unable to load accounts." }, { status: 500 });
  }
}
