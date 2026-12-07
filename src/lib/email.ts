import crypto from "crypto";
import { db } from "@/db";
import { emailNotifications } from "@/db/schema";
import { sha256Hex } from "@/lib/passwords";

function getResendEndpoint(): string | null {
  const configured = process.env.RESEND_API_BASE_URL?.trim();
  if (!configured) return "https://api.resend.com/emails";
  try {
    const url = new URL(configured);
    const loopback = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
    // The loopback transport is exclusively for local integration tests with a
    // real mock Resend endpoint; production email is always delivered over HTTPS.
    if (url.protocol === "https:" || (loopback && process.env.AUTH_EMAIL_MOCK_TRANSPORT === "true")) {
      url.pathname = `${url.pathname.replace(/\/+$/, "")}/emails`;
      return url.toString();
    }
  } catch { /* reject malformed transport URL */ }
  return null;
}

export function emailDeliveryConfigured(): boolean {
  const from = process.env.AUTH_EMAIL_FROM || "";
  return Boolean(
    process.env.RESEND_API_KEY &&
    from &&
    process.env.SITE_URL &&
    !/[\r\n]/.test(from) &&
    getResendEndpoint()
  );
}

/**
 * Explicit sandbox-only verification preview. It is disabled automatically as
 * soon as a real email provider is configured and can be turned off with
 * AUTH_EMAIL_PREVIEW_MODE=false. It never sends or claims to send an email.
 */
export function isPreviewEmailMode(): boolean {
  return Boolean(process.env.E2B_SANDBOX) &&
    process.env.AUTH_EMAIL_PREVIEW_MODE !== "false" &&
    !emailDeliveryConfigured();
}

export function getVerificationOrigin(req: Request): string | null {
  const configured = getAuthPublicOrigin();
  if (configured) return configured;
  if (!isPreviewEmailMode()) return null;

  // Build a same-origin preview link only. Production requires SITE_URL.
  const forwardedHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const forwardedProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (!forwardedHost || !/^[a-zA-Z0-9.-]+(?::\d+)?$/.test(forwardedHost)) return null;
  const local = ["localhost", "127.0.0.1"].includes(forwardedHost.split(":")[0]);
  if (forwardedProto === "https") return `https://${forwardedHost}`;
  if (local) return `http://${forwardedHost}`;
  return null;
}

export function getAuthPublicOrigin(): string | null {
  const raw = process.env.SITE_URL;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const local = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    return url.origin;
  } catch { return null; }
}

export async function sendAuthEmail(params: {
  recipient: string;
  subject: string;
  text: string;
  html: string;
  eventType: string;
  idempotencyKey: string;
}): Promise<{ sent: boolean; providerId?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.AUTH_EMAIL_FROM;
  const endpoint = getResendEndpoint();
  if (!apiKey || !from || !endpoint) return { sent: false };
  if ([params.recipient, params.subject].some((v) => /[\r\n]/.test(v))) return { sent: false };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.recipient)) return { sent: false };

  try {
    // Native request against Resend's documented transactional-email endpoint.
    // No API key, raw verification token, password, or email body is logged.
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": params.idempotencyKey.slice(0, 240),
        "User-Agent": "SCENTSABAD-auth-email/1.0",
      },
      body: JSON.stringify({
        from,
        to: [params.recipient],
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    const data = await response.json().catch(() => null) as { id?: unknown } | null;
    if (!response.ok || typeof data?.id !== "string" || !data.id) {
      console.error("Transactional email provider rejected an auth notification", response.status);
      return { sent: false };
    }
    try {
      await db.insert(emailNotifications).values({
        recipientHash: sha256Hex(params.recipient.toLowerCase()),
        eventType: params.eventType,
        idempotencyKey: params.idempotencyKey,
        providerId: data.id,
        status: "sent",
      }).onConflictDoNothing();
    } catch { /* provider delivery succeeded; notification audit is best-effort */ }
    return { sent: true, providerId: data.id };
  } catch {
    console.error("Transactional email provider request failed.");
    return { sent: false };
  }
}

export function makeIdempotencyKey(eventType: string, entityId: string | number): string {
  return `${eventType}/${entityId}/${crypto.randomBytes(8).toString("hex")}`.slice(0, 240);
}

function htmlEscape(str: string): string {
  return str.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

export function buildAuthLinkEmail(input: {
  displayName: string;
  actionUrl: string;
  action: "verify" | "reset";
  expiresMinutes: number;
  verificationCode?: string;
}) {
  const name = htmlEscape(input.displayName);
  const url = htmlEscape(input.actionUrl);
  const verify = input.action === "verify";
  const hasCode = verify && /^\d{6}$/.test(input.verificationCode || "");
  const subject = hasCode ? "Your SCENTSABAD verification code" : verify ? "Verify your SCENTSABAD email" : "Reset your SCENTSABAD password";
  const codeText = hasCode ? `Your six-digit verification code is ${input.verificationCode}. Enter it on the verification page within 10 minutes.` : "";
  const codeHtml = hasCode ? `<div style="margin:24px 0;padding:20px;border:1px solid #e6e3dc;background:#faf9f6;text-align:center"><p style="margin:0 0 10px;font-size:11px;letter-spacing:2px;color:#78756e">VERIFICATION CODE</p><strong style="font-size:30px;letter-spacing:9px;font-family:monospace">${input.verificationCode}</strong><p style="margin:10px 0 0;font-size:12px;color:#78756e">Expires in 10 minutes</p></div>` : "";
  const text = verify
    ? `Hello ${input.displayName}. ${codeText ? `${codeText} ` : ""}Verify your email using this one-time link: ${input.actionUrl}. The link expires in ${input.expiresMinutes} minutes. If you did not create this account, ignore this message.`
    : `Hello ${input.displayName}. Reset your password using this one-time link: ${input.actionUrl}. It expires in ${input.expiresMinutes} minutes. If you did not request this, ignore this message.`;
  const actionText = verify ? "Verify email address" : "Reset password";
  const intro = verify ? "Confirm your email to activate your account." : "A password reset was requested for your account.";
  const html = `<!doctype html><html><body style="margin:0;padding:32px;background:#f7f6f2;font-family:Arial,sans-serif;color:#141413"><main style="max-width:520px;margin:auto;background:#fff;border:1px solid #e6e3dc;padding:36px"><p style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#827f79">SCENTSABAD · ACCOUNT SECURITY</p><p>Hello ${name},</p><p>${intro}</p>${codeHtml}<p style="margin:28px 0"><a href="${url}" style="display:inline-block;padding:14px 24px;background:#141413;color:white;text-decoration:none;font-size:12px">${actionText}</a></p><p>The backup link expires in ${input.expiresMinutes} minutes. Do not forward this email.</p><p style="word-break:break-all;color:#5a5854;font-size:12px">${url}</p><p>If you did not request this message, you can safely ignore it.</p></main></body></html>`;
  return { subject, text, html };
}

export function buildSecurityAlertEmail(input: { displayName: string; event: string; occurredAt: Date }) {
  const subject = "Security notice for your SCENTSABAD account";
  const text = `Hello ${input.displayName}. ${input.event}. Time: ${input.occurredAt.toISOString()}. If this was not you, review your active sessions and change your password.`;
  const html = `<!doctype html><html><body style="margin:0;padding:32px;background:#f7f6f2;font-family:Arial,sans-serif;color:#141413"><main style="max-width:520px;margin:auto;background:#fff;border:1px solid #e6e3dc;padding:36px"><p style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#827f79">SCENTSABAD · SECURITY NOTICE</p><p>Hello ${htmlEscape(input.displayName)},</p><p>${htmlEscape(input.event)}</p><p>Time: ${input.occurredAt.toISOString()}</p><p>If this was not you, review your active sessions and change your password.</p></main></body></html>`;
  return { subject, text, html };
}
