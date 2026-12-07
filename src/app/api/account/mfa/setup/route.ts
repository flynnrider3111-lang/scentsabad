import QRCode from "qrcode";
import { db } from "@/db";
import { mfaAuthenticators } from "@/db/schema";
import { requireUserMutation } from "@/lib/auth-user";
import { createTotpProvisioningUri, createTotpSecret, decryptTotpSecret, encryptTotpSecret } from "@/lib/mfa-crypto";
import { parseSafeJsonBody } from "@/lib/security";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireUserMutation(req);
  if (!auth.ok) return auth.response;
  const body = await parseSafeJsonBody(req, 1024);
  if (!body.ok) return body.response;
  try {
    const [existing] = await db.select().from(mfaAuthenticators).where(eq(mfaAuthenticators.userId, auth.user.id)).limit(1);
    if (existing?.enabledAt && !existing.pending) return Response.json({ error: "Authenticator MFA is already enabled." }, { status: 409 });
    const secret = existing?.pending ? decryptTotpSecret(existing) : createTotpSecret();
    if (!existing?.pending) {
      const encrypted = encryptTotpSecret(secret);
      await db.insert(mfaAuthenticators).values({ userId: auth.user.id, ownerUserId: null, ...encrypted, pending: true })
        .onConflictDoUpdate({ target: mfaAuthenticators.userId, set: { ...encrypted, pending: true, enabledAt: null, lastAcceptedStep: null, createdAt: new Date() } });
    }
    const uri = createTotpProvisioningUri(secret, auth.user.email);
    const qrDataUrl = await QRCode.toDataURL(uri, { errorCorrectionLevel: "M", margin: 2, width: 240 });
    return Response.json({ secret, uri, qrDataUrl, digits: 6, period: 30 }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Authenticator setup requires the deployment MFA encryption key." }, { status: 503 });
  }
}
