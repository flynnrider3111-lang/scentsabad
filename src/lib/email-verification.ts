import crypto from "crypto";
import { randomOpaqueToken, sha256Hex, safeEqualString } from "@/lib/passwords";
import { sanitizeText } from "@/lib/security";
import { getSandboxSecret } from "@/lib/preview-secret";

export const VERIFICATION_LINK_TTL_MS = 30 * 60 * 1000;
export const VERIFICATION_CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_VERIFICATION_ATTEMPTS = 5;

function getPepper(): string {
  const secret = process.env.AUTH_TOKEN_PEPPER || process.env.CSRF_SECRET || process.env.APP_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.E2B_SANDBOX) return getSandboxSecret("verification-code");
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_TOKEN_PEPPER (or CSRF_SECRET) is required for verification-code hashing in production.");
  }
  return "development-verification-pepper-only";
}

export function createEmailVerificationToken() {
  const token = randomOpaqueToken(32);
  return { token, tokenHash: sha256Hex(token) };
}

export function createVerificationCode(): { code: string; codeHash: string } {
  // CSPRNG 000000–999999. Each attempt is additionally HMAC hashed at rest.
  const code = crypto.randomInt(0, 1000000).toString().padStart(6, "0");
  return { code, codeHash: hashVerificationCode(code) };
}

export function hashVerificationCode(code: string): string {
  return crypto
    .createHmac("sha256", getPepper())
    .update(`verification-code:v1:${sanitizeText(code).trim()}`)
    .digest("hex");
}

export function verifyCodeHash(input: string, storedHash: string): boolean {
  try { return safeEqualString(hashVerificationCode(input), storedHash); } catch { return false; }
}
