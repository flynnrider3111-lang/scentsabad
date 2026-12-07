import { db } from "@/db";
import { mfaAuthenticators, mfaRecoveryCodes } from "@/db/schema";
import { requireOwnerSession } from "@/lib/auth";
import { and, eq, isNull } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerSession({ allowPendingMfa: true });
  if (!auth.ok) return auth.response;
  try {
    const [mfa] = await db.select().from(mfaAuthenticators)
      .where(eq(mfaAuthenticators.ownerUserId, auth.owner.id)).limit(1);
    const codes = await db.select({ id: mfaRecoveryCodes.id }).from(mfaRecoveryCodes)
      .where(and(eq(mfaRecoveryCodes.ownerUserId, auth.owner.id), isNull(mfaRecoveryCodes.usedAt)));
    return Response.json({
      required: auth.owner.mfaRequired,
      enabled: Boolean(mfa?.enabledAt && !mfa.pending),
      pending: Boolean(mfa?.pending),
      remainingRecoveryCodes: codes.length,
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch {
    return Response.json({ error: "Unable to load MFA status." }, { status: 500 });
  }
}
