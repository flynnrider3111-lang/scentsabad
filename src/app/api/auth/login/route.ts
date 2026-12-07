import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { mfaAuthenticators, ownerUsers } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { createOwnerSession, setOwnerMfaChallenge } from "@/lib/auth";
import { hashPassword, isArgon2idHash, verifyPasswordConstantTime } from "@/lib/passwords";
import { checkRateLimit, checkRateLimitKey, clearRateLimitKey, clearRateLimitScope, getClientIp } from "@/lib/rate-limit";
import { parseSafeJsonBody } from "@/lib/security";
import { recordSecurityEvent } from "@/lib/security-events";
import { loginSchema } from "@/lib/validation";
import { and, eq, isNotNull } from "drizzle-orm";

export const dynamic = "force-dynamic";
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;

export async function POST(req: Request) {
  const ipReservation = await checkRateLimit(req, "auth:login_ip", MAX_FAILED_ATTEMPTS, LOCKOUT_WINDOW_MS, "Too many sign-in attempts from this network. Please wait 15 minutes.");
  if (!ipReservation.ok) return ipReservation.response;
  const body = await parseSafeJsonBody(req, 8 * 1024);
  if (!body.ok) return body.response;
  const parsed = loginSchema.safeParse(body.data);
  if (!parsed.success) return Response.json({ error: "Invalid credentials." }, { status: 400 });

  try {
    await ensureSeeded();
    const email = parsed.data.email.toLowerCase();
    const accountKey = `auth:owner-login:${email}`;
    const accountLimit = await checkRateLimitKey(accountKey, MAX_FAILED_ATTEMPTS, LOCKOUT_WINDOW_MS, "Too many attempts for this account. Please wait 15 minutes.");
    if (!accountLimit.ok) return accountLimit.response;

    const [owner] = await db.select().from(ownerUsers).where(eq(ownerUsers.email, email)).limit(1);
    const passwordValid = await verifyPasswordConstantTime(parsed.data.password, owner?.passwordHash);
    if (!owner || !owner.isActive || !owner.isVerified || !passwordValid) {
      await recordSecurityEvent({ req, ownerUserId: owner?.id ?? null, email, eventType: "auth.login_failed", classification: "authentication_failure", severity: "warning", outcome: "failure", reason: "Invalid credentials or inactive/unverified administrator account." });
      await recordAuditLog({ actor: getClientIp(req), action: "auth.login_failed", entityType: "security", entityId: email, summary: `Blocked owner sign-in attempt for ${email}` });
      return Response.json({ error: "Incorrect email or password." }, { status: 401 });
    }

    if (!isArgon2idHash(owner.passwordHash)) {
      const upgraded = await hashPassword(parsed.data.password);
      await db.update(ownerUsers).set({ passwordHash: upgraded, updatedAt: new Date() }).where(eq(ownerUsers.id, owner.id));
    }

    await Promise.all([clearRateLimitScope(req, "auth:login_ip"), clearRateLimitKey(accountKey)]);
    const [factor] = await db.select({ id: mfaAuthenticators.id })
      .from(mfaAuthenticators)
      .where(and(eq(mfaAuthenticators.ownerUserId, owner.id), eq(mfaAuthenticators.pending, false), isNotNull(mfaAuthenticators.enabledAt)))
      .limit(1);

    if (owner.mfaRequired && !factor) {
      const session = await createOwnerSession(owner.id, req, { mfaVerified: false });
      await recordSecurityEvent({ req, ownerUserId: owner.id, email, eventType: "auth.mfa_enrollment_required", classification: "mfa", severity: "warning", outcome: "challenged", reason: "Required administrator authenticator enrollment is incomplete." });
      return Response.json({ authenticated: true, mfaSetupRequired: true, csrfToken: session.csrfToken, owner: { id: owner.id, email: owner.email, name: owner.name, role: owner.role } }, { headers: { "Cache-Control": "no-store" } });
    }

    if (factor) {
      await setOwnerMfaChallenge(req, owner.id);
      await recordSecurityEvent({ req, ownerUserId: owner.id, email, eventType: "auth.mfa_challenge_issued", classification: "mfa", severity: "info", outcome: "challenged", reason: "Password verified; administrator authenticator challenge issued." });
      return Response.json({ authenticated: false, requiresMfa: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const session = await createOwnerSession(owner.id, req, { mfaVerified: !owner.mfaRequired });
    await recordSecurityEvent({ req, ownerUserId: owner.id, email, eventType: "auth.login_success", classification: "authentication", severity: "info", outcome: "success", reason: "Administrator signed in." });
    await recordAuditLog({ actor: owner.email, action: "auth.login", entityType: "owner", entityId: owner.id, summary: `Owner ${owner.email} signed in from ${getClientIp(req)}` });
    return Response.json({ authenticated: true, csrfToken: session.csrfToken, owner: { id: owner.id, email: owner.email, name: owner.name, role: owner.role } }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch {
    console.error("Owner sign-in failed.");
    return Response.json({ error: "Unable to sign in right now." }, { status: 500 });
  }
}
