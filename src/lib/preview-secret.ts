import crypto from "crypto";

const globalPreview = globalThis as typeof globalThis & {
  __scentsAbadSandboxSecrets?: Map<string, string>;
};

/**
 * Per-process, cryptographically random secrets used only inside the E2B preview
 * sandbox when deployment secrets are intentionally absent. They are never
 * logged or committed. Restarting the preview invalidates old preview sessions.
 * Real production deployments must configure their own durable secrets.
 */
export function getSandboxSecret(purpose: "verification-code" | "csrf"): string {
  if (!process.env.E2B_SANDBOX) {
    throw new Error("Sandbox-only secret requested outside the preview environment.");
  }
  const secrets = globalPreview.__scentsAbadSandboxSecrets ?? new Map<string, string>();
  const existing = secrets.get(purpose);
  if (existing) return existing;
  const secret = crypto.randomBytes(32).toString("hex");
  secrets.set(purpose, secret);
  globalPreview.__scentsAbadSandboxSecrets = secrets;
  return secret;
}
