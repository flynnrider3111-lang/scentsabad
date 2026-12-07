import { OAuth2Client } from "google-auth-library";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mfaAuthenticators, oauthIdentities, users } from "@/db/schema";
import { createUserSession, setUserMfaChallenge } from "@/lib/auth-user";
import { recordSecurityEvent } from "@/lib/security-events";
import { safeEqualString } from "@/lib/passwords";
import { and, eq, isNotNull } from "drizzle-orm";

export const dynamic = "force-dynamic";
const COOKIE = { state: "sa_google_state", nonce: "sa_google_nonce", verifier: "sa_google_pkce" };

function redirectToAccount(req: Request, key: string) {
  const response = NextResponse.redirect(new URL(`/account?error=${encodeURIComponent(key)}`, req.url), 303);
  const secure = process.env.COOKIE_SECURE === "true" || new URL(req.url).protocol === "https:";
  const options = { httpOnly: true, secure, sameSite: "lax" as const, path: "/api/auth/google/callback", maxAge: 0 };
  response.cookies.set(COOKIE.state, "", options);
  response.cookies.set(COOKIE.nonce, "", options);
  response.cookies.set(COOKIE.verifier, "", options);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (url.searchParams.has("error")) return redirectToAccount(req, "google_cancelled");
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const jar = await cookies();
  const expectedState = jar.get(COOKIE.state)?.value || "";
  const expectedNonce = jar.get(COOKIE.nonce)?.value || "";
  const verifier = jar.get(COOKIE.verifier)?.value || "";
  if (!code || code.length > 2048 || !state || !expectedState || !expectedNonce || !verifier || !safeEqualString(state, expectedState)) {
    await recordSecurityEvent({ req, eventType: "oauth.state_invalid", classification: "oauth_attack", severity: "high", outcome: "blocked", reason: "Google OIDC state validation failed." });
    return redirectToAccount(req, "google_retry");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) return redirectToAccount(req, "google_unavailable");

  try {
    const google = new OAuth2Client({ clientId, clientSecret, redirectUri });
    const { tokens } = await google.getToken({ code, codeVerifier: verifier });
    if (!tokens.id_token) return redirectToAccount(req, "google_retry");
    const ticket = await google.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
    const claims = ticket.getPayload();
    const issuerOk = Boolean(claims && ["accounts.google.com", "https://accounts.google.com"].includes(claims.iss));
    if (!claims?.sub || !claims.email || claims.email_verified !== true || !claims.nonce || !safeEqualString(claims.nonce, expectedNonce) || !issuerOk) {
      await recordSecurityEvent({ req, email: claims?.email || "", eventType: "oauth.claims_rejected", classification: "oauth_attack", severity: "high", outcome: "blocked", reason: "Google ID token issuer, audience, nonce, expiry, or verified-email validation failed." });
      return redirectToAccount(req, "google_retry");
    }

    const email = claims.email.toLowerCase();
    const [identity] = await db.select({ userId: oauthIdentities.userId }).from(oauthIdentities)
      .where(and(eq(oauthIdentities.provider, "google"), eq(oauthIdentities.providerSubject, claims.sub))).limit(1);
    let userId = identity?.userId;

    if (!userId) {
      const [sameEmail] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      // Never auto-link Google to a different password identity based on email equality.
      if (sameEmail) {
        await recordSecurityEvent({ req, userId: sameEmail.id, email, eventType: "oauth.account_link_conflict", classification: "account_linking", severity: "warning", outcome: "blocked", reason: "Google identity matched an existing password account; automatic linking refused." });
        return redirectToAccount(req, "google_link_required");
      }
      const created = await db.transaction(async (tx) => {
        const [user] = await tx.insert(users).values({
          email,
          displayName: (claims.name || email.split("@")[0]).slice(0, 80),
          passwordHash: null,
          role: "customer",
          status: "active",
          emailVerifiedAt: new Date(),
          lastLoginAt: new Date(),
        }).returning({ id: users.id });
        await tx.insert(oauthIdentities).values({ userId: user.id, provider: "google", providerSubject: claims.sub!, providerEmail: email });
        return user.id;
      });
      userId = created;
    }

    const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!user || user.status !== "active" || !user.emailVerifiedAt) return redirectToAccount(req, "google_retry");
    await db.update(users).set({ lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null, updatedAt: new Date() }).where(eq(users.id, user.id));

    const [mfa] = await db.select({ id: mfaAuthenticators.id }).from(mfaAuthenticators)
      .where(and(eq(mfaAuthenticators.userId, user.id), eq(mfaAuthenticators.pending, false), isNotNull(mfaAuthenticators.enabledAt))).limit(1);
    if (mfa) {
      await setUserMfaChallenge(req, user.id);
      await recordSecurityEvent({ req, userId: user.id, email, eventType: "oauth.mfa_challenge", classification: "mfa", severity: "info", outcome: "challenged", reason: "Google OIDC verified; customer authenticator challenge required." });
      return redirectToAccount(req, "mfa_required");
    }

    await createUserSession(user.id, req);
    await recordSecurityEvent({ req, userId: user.id, email, eventType: "oauth.login_success", classification: "authentication", severity: "info", outcome: "success", reason: "Google OpenID Connect identity verified with nonce and PKCE." });
    return redirectToAccount(req, "google_success");
  } catch {
    return redirectToAccount(req, "google_retry");
  }
}
