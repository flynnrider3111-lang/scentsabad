import crypto from "crypto";
import { cookies } from "next/headers";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const COOKIE = { state: "sa_google_state", nonce: "sa_google_nonce", verifier: "sa_google_pkce" };

export async function GET(req: Request) {
  const limited = await checkRateLimit(req, "oauth:google-start", 12, 10 * 60 * 1000);
  if (!limited.ok) return limited.response;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  const origin = process.env.SITE_URL;
  if (!clientId || !clientSecret || !redirectUri || !origin) return Response.redirect(new URL("/account?error=google_unavailable", req.url), 303);

  try {
    const exactCallback = new URL("/api/auth/google/callback", origin).toString();
    if (new URL(redirectUri).toString() !== exactCallback) return Response.json({ error: "OAuth callback URI configuration mismatch." }, { status: 503 });
    const google = new OAuth2Client({ clientId, clientSecret, redirectUri });
    const { codeVerifier, codeChallenge } = await google.generateCodeVerifierAsync();
    const state = crypto.randomBytes(32).toString("base64url");
    const nonce = crypto.randomBytes(32).toString("base64url");
    const authUrl = google.generateAuthUrl({
      response_type: "code",
      scope: ["openid", "email", "profile"],
      state,
      nonce,
      prompt: "select_account",
      code_challenge: codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
    });
    const secure = process.env.COOKIE_SECURE === "true" || new URL(req.url).protocol === "https:";
    const jar = await cookies();
    for (const [name, value] of [[COOKIE.state, state], [COOKIE.nonce, nonce], [COOKIE.verifier, codeVerifier]]) {
      jar.set(name, value, { httpOnly: true, secure, sameSite: "lax", path: "/api/auth/google/callback", maxAge: 600 });
    }
    return Response.redirect(authUrl, 303);
  } catch {
    return Response.redirect(new URL("/account?error=google_unavailable", req.url), 303);
  }
}
