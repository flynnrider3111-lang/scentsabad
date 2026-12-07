import { db } from "@/db";
import { ownerSessions } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import {
  listActiveOwnerSessions,
  requireOwnerMutation,
  requireOwnerSession,
  revokeOtherOwnerSessions,
} from "@/lib/auth";
import { and, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession();
  if (!auth.ok) return auth.response;

  try {
    const sessions = await listActiveOwnerSessions(
      auth.owner.id,
      auth.tokenHash
    );
    return Response.json(
      { sessions },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("GET /api/auth/sessions error:", err);
    return Response.json(
      { error: "Unable to list sessions." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await requireOwnerMutation(req);
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(req.url);
    const scope = url.searchParams.get("scope");
    const idParam = url.searchParams.get("id");

    if (scope === "others") {
      await revokeOtherOwnerSessions(auth.owner.id, auth.tokenHash);
      await recordAuditLog({
        actor: auth.owner.email,
        action: "auth.sessions_revoked",
        entityType: "security",
        entityId: auth.owner.id,
        summary: `Revoked all other active sessions`,
      });
      return Response.json({ ok: true });
    }

    if (idParam && /^\d+$/.test(idParam)) {
      const sessionId = Number(idParam);
      await db
        .delete(ownerSessions)
        .where(
          and(
            eq(ownerSessions.id, sessionId),
            eq(ownerSessions.userId, auth.owner.id)
          )
        );
      await recordAuditLog({
        actor: auth.owner.email,
        action: "auth.session_revoked",
        entityType: "security",
        entityId: sessionId,
        summary: `Revoked session #${sessionId}`,
      });
      return Response.json({ ok: true });
    }

    return Response.json(
      { error: "Specify ?scope=others or ?id=<sessionId>." },
      { status: 400 }
    );
  } catch (err) {
    console.error("DELETE /api/auth/sessions error:", err);
    return Response.json(
      { error: "Unable to revoke session." },
      { status: 500 }
    );
  }
}
