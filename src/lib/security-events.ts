import { db } from "@/db";
import { securityEvents } from "@/db/schema";
import { emailDeliveryConfigured, buildSecurityAlertEmail, makeIdempotencyKey, sendAuthEmail } from "@/lib/email";
import { sanitizeText } from "@/lib/security";
import { getClientIp } from "@/lib/rate-limit";

export type SecuritySeverity = "info" | "warning" | "high" | "critical";

export async function recordSecurityEvent(input: {
  req?: Request;
  userId?: number | null;
  ownerUserId?: number | null;
  email?: string;
  eventType: string;
  classification: string;
  severity?: SecuritySeverity;
  outcome?: "success" | "failure" | "blocked" | "challenged";
  reason: string;
  metadata?: Record<string, string | number | boolean | null>;
}): Promise<void> {
  try {
    const req = input.req;
    const ua = req?.headers.get("user-agent") || "";
    const path = req ? new URL(req.url).pathname : "";
    const severity = input.severity ?? "info";
    const cleanEmail = input.email?.trim().toLowerCase().slice(0, 120) ?? "";
    const safeReason = sanitizeText(input.reason).slice(0, 500);
    await db.insert(securityEvents).values({
      userId: input.userId ?? null,
      ownerUserId: input.ownerUserId ?? null,
      email: cleanEmail,
      eventType: input.eventType.slice(0, 80),
      classification: input.classification.slice(0, 80),
      severity,
      outcome: input.outcome ?? "success",
      ipAddress: req ? getClientIp(req) : "unknown",
      userAgent: sanitizeText(ua).slice(0, 300),
      method: req?.method.slice(0, 12) ?? "",
      path: sanitizeText(path).slice(0, 240),
      reason: safeReason,
      // Do not place authentication secrets in metadata.
      metadata: input.metadata ?? {},
    });

    // Email is only a signal: the durable source of truth is the security_events table.
    // Rate-limit severe notifications to prevent alert flooding / email-cost DoS.
    if (
      (severity === "critical" || severity === "high") &&
      emailDeliveryConfigured() &&
      process.env.AUTH_SUPPORT_EMAIL &&
      !input.eventType.endsWith("_failed") &&
      !input.eventType.endsWith(".failed")
    ) {
      const email = buildSecurityAlertEmail({
        displayName: "SCENTSABAD administrator",
        event: `${input.eventType}: ${safeReason.slice(0, 280)}`,
        occurredAt: new Date(),
      });
      await sendAuthEmail({
        recipient: process.env.AUTH_SUPPORT_EMAIL,
        ...email,
        eventType: "admin.security_alert",
        idempotencyKey: makeIdempotencyKey("security-alert", input.eventType),
      }).catch(() => ({ sent: false }));
    }
  } catch {
    // Security logging must never expose secrets or break the primary request.
    console.error("Security event write failed.");
  }
}

export function classifyUserAgent(raw: string): { browser: string; os: string } {
  const ua = raw.slice(0, 500);
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Other";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad|iOS/.test(ua)
        ? "iOS"
        : /Mac OS/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Other";
  return { browser, os };
}
