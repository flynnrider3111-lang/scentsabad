import QRCode from "qrcode";
import { db } from "@/db";
import { mfaAuthenticators } from "@/db/schema";
import { recordAuditLog } from "@/lib/audit";
import { requireOwnerMutation } from "@/lib/auth";
import { createTotpProvisioningUri, createTotpSecret, encryptTotpSecret } from "@/lib/mfa-crypto";
import { parseSafeJsonBody } from "@/lib/security";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireOwnerMutation(req, { allowPendingMfa: true });
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 1024);
  if (!body.ok) return body.response;
  try {
    const [existing] = await db.select().from(mfaAuthenticators).where(eq(mfaAuthenticators.ownerUserId, auth.owner.id)).limit(1);
    if (existing?.enabledAt && !existing.pending) return Response.json({ error: "MFA is already enabled." }, { status: 409 });
    const secret = existing?.pending ? null : createTotpSecret();
    const plaintext = secret || (await import("@/lib/mfa-crypto")).decryptTotpSecret(existing!);
    const encrypted = secret ? encryptTotpSecret(plaintext) : undefined;
    if (encrypted) await db.insert(mfaAuthenticators).values({ ownerUserId: auth.owner.id, userId: null, ...encrypted, pending: true })
      .onConflictDoUpdate({ target: mfaAuthenticators.ownerUserId, set: { ...encrypted, pending: true, enabledAt: null, lastAcceptedStep: null, createdAt: new Date() } });
    const uri = createTotpProvisioningUri(plaintext, auth.owner.email);
    const qrDataUrl = await QRCode.toDataURL(uri, { errorCorrectionLevel: "M", margin: 2, width: 240 });
    await recordAuditLog({ actor: auth.owner.email, action: "mfa.setup_started", entityType: "security", entityId: auth.owner.id, summary: "Authenticator enrollment started." });
    return Response.json({ secret: plaintext, uri, qrDataUrl, digits: 6, period: 30 }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Authenticator setup requires a valid MFA_ENCRYPTION_KEY deployment secret." }, { status: 503 });
  }
}
