import { db } from "@/db";
import { authSessions } from "@/db/schema";
import { requireUserMutation, requireUserSession, revokeAllUserSessions } from "@/lib/auth-user";
import { parseSafeJsonBody } from "@/lib/security";
import { and, desc, eq, gt } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUserSession();
  if (!auth.ok) return auth.response;
  const rows = await db.select({ id: authSessions.id, ipAddress: authSessions.ipAddress, userAgent: authSessions.userAgent, createdAt: authSessions.createdAt, lastSeenAt: authSessions.lastSeenAt, expiresAt: authSessions.expiresAt, tokenHash: authSessions.tokenHash })
    .from(authSessions).where(and(eq(authSessions.userId, auth.user.id), gt(authSessions.expiresAt, new Date())))
    .orderBy(desc(authSessions.createdAt));
  return Response.json({ sessions: rows.map((s) => ({ id: s.id, ipAddress: s.ipAddress, userAgent: s.userAgent, createdAt: s.createdAt, lastSeenAt: s.lastSeenAt, expiresAt: s.expiresAt, isCurrent: s.tokenHash === auth.tokenHash })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(req: Request) {
  const auth = await requireUserMutation(req);
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 2 * 1024);
  if (!body.ok) return body.response;
  const data = body.data as { id?: unknown; allOther?: unknown };
  if (data.allOther === true) {
    const all = await db.select({ id: authSessions.id }).from(authSessions).where(eq(authSessions.userId, auth.user.id));
    await revokeAllUserSessions(auth.user.id);
    // Preserve only the current device by re-authentication is safer than trying to copy a token.
    return Response.json({ ok: true, revokedCount: all.length, message: "All devices were signed out. Please sign in again." });
  }
  if (typeof data.id !== "number" || !Number.isSafeInteger(data.id) || data.id <= 0) return Response.json({ error: "Invalid session id." }, { status: 400 });
  await db.delete(authSessions).where(and(eq(authSessions.id, data.id), eq(authSessions.userId, auth.user.id)));
  return Response.json({ ok: true });
}
