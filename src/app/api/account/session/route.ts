import { db } from "@/db";
import { mfaAuthenticators } from "@/db/schema";
import { getUserSession } from "@/lib/auth-user";
import { eq, and, isNull, isNotNull } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getUserSession();
  if (!session) return Response.json({ authenticated: false, user: null, csrfToken: null }, { headers: { "Cache-Control": "private, no-store" } });
  const [mfa] = await db.select({ enabledAt: mfaAuthenticators.enabledAt }).from(mfaAuthenticators)
    .where(and(eq(mfaAuthenticators.userId, session.user.id), isNull(mfaAuthenticators.pending), isNotNull(mfaAuthenticators.enabledAt))).limit(1);
  return Response.json({ authenticated: true, user: session.user, csrfToken: session.csrfToken, mfaEnabled: Boolean(mfa?.enabledAt) }, { headers: { "Cache-Control": "private, no-store" } });
}
