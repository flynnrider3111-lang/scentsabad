import crypto from "crypto";
import { getSandboxSecret } from "@/lib/preview-secret";

export const OWNER_CSRF_COOKIE_NAME = "sa_owner_csrf";
export const USER_CSRF_COOKIE_NAME = "sa_user_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

// A production authenticator MUST have a deployment-generated secret independent
// from the database credentials and rotating on a deliberate credential rotation.
function getCsrfSecret(): string {
  const configured = process.env.CSRF_SECRET || process.env.APP_SECRET;
  if (configured && configured.length >= 32) return configured;
  if (process.env.E2B_SANDBOX) return getSandboxSecret("csrf");
  if (process.env.NODE_ENV === "production") {
    throw new Error("CSRF_SECRET (32+ random characters) must be configured in production.");
  }
  return crypto.createHash("sha256")
    .update(`dev-only-csrf:${process.env.DATABASE_URL || "local"}`)
    .digest("hex");
}

export function deriveCsrfToken(sessionTokenHash: string): string {
  return crypto
    .createHmac("sha256", getCsrfSecret())
    .update(sessionTokenHash)
    .digest("hex");
}

export function verifyCsrfTokenConstantTime(
  providedToken: string | null | undefined,
  sessionTokenHash: string
): boolean {
  if (!providedToken || typeof providedToken !== "string") return false;
  const expected = deriveCsrfToken(sessionTokenHash);
  try {
    const a = Buffer.from(providedToken.trim(), "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function hashUserAgent(ua: string | null | undefined): string {
  const normalized = (ua || "").trim().slice(0, 300);
  if (!normalized) return "";
  return crypto
    .createHash("sha256")
    .update(`sa-ua:${normalized}`)
    .digest("hex")
    .slice(0, 32);
}

/**
 * Sanitizes free-text user input by normalizing Unicode, stripping control/bidi
 * spoofing characters, and neutralizing script/event-handler XSS vectors.
 */
export function sanitizeText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/<\s*\/?\s*(script|iframe|object|embed|svg|math|meta|link|style)\b[^>]*>/gi, "")
    .replace(/\b(javascript|vbscript|data)\s*:/gi, "")
    .replace(/\bon[a-z]{2,24}\s*=/gi, "")
    .trim();
}

function isPrivateOrReservedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa") ||
    host === "metadata.google.internal" ||
    host === "metadata" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host === "::"
  ) {
    return true;
  }

  // Block integer / hex / octal IP representations (e.g., http://2130706433)
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) {
    return true;
  }

  // IPv6 loopback / link-local / unique-local
  if (
    host.includes(":") &&
    (host === "::1" ||
      host.startsWith("fe80:") ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("::ffff:127.") ||
      host.startsWith("::ffff:10.") ||
      host.startsWith("::ffff:192.168.") ||
      host.startsWith("::ffff:169.254."))
  ) {
    return true;
  }

  // IPv4 private / loopback / link-local / metadata / CGNAT / multicast ranges
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map(Number);
    if (octets.some((o) => o < 0 || o > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; //Alibaba metadata / CGNAT
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
  }

  return false;
}

/**
 * Validates image URLs against XSS (javascript:/data:), Path Traversal, and SSRF.
 */
export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1024) return false;

  // Safe local static studio images
  if (/^\/images\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|gif)$/i.test(trimmed)) {
    return !trimmed.includes("..");
  }

  // Safe local PostgreSQL-served media assets
  if (/^\/api\/media\/[a-f0-9]{12,48}$/i.test(trimmed)) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== "443") return false;
    if (isPrivateOrReservedHostname(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function getExpectedHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  const xfHost = req.headers.get("x-forwarded-host");
  const host = req.headers.get("host");
  if (xfHost) {
    for (const part of xfHost.split(",")) {
      const h = part.trim().toLowerCase();
      if (h) hosts.add(h);
    }
  }
  if (host) {
    hosts.add(host.trim().toLowerCase());
  }
  return hosts;
}

/**
 * Verifies that state-changing requests originate from the same origin (CSRF defense).
 */
export function verifySameOrigin(
  req: Request
): { ok: true } | { ok: false; response: Response } {
  const secFetchSite = req.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") {
    return {
      ok: false,
      response: Response.json(
        { error: "Cross-site requests are forbidden." },
        { status: 403 }
      ),
    };
  }

  const expectedHosts = getExpectedHosts(req);
  const origin = req.headers.get("origin");
  if (origin) {
    if (origin === "null") {
      return {
        ok: false,
        response: Response.json(
          { error: "Null origin is forbidden." },
          { status: 403 }
        ),
      };
    }
    try {
      const parsedOrigin = new URL(origin);
      if (
        expectedHosts.size > 0 &&
        !expectedHosts.has(parsedOrigin.host.toLowerCase())
      ) {
        return {
          ok: false,
          response: Response.json(
            { error: "Origin mismatch." },
            { status: 403 }
          ),
        };
      }
    } catch {
      return {
        ok: false,
        response: Response.json(
          { error: "Malformed Origin header." },
          { status: 403 }
        ),
      };
    }
    return { ok: true };
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const parsedRef = new URL(referer);
      if (
        expectedHosts.size > 0 &&
        !expectedHosts.has(parsedRef.host.toLowerCase())
      ) {
        return {
          ok: false,
          response: Response.json(
            { error: "Referer mismatch." },
            { status: 403 }
          ),
        };
      }
    } catch {
      return {
        ok: false,
        response: Response.json(
          { error: "Malformed Referer header." },
          { status: 403 }
        ),
      };
    }
  }

  return { ok: true };
}

function stripDangerousObjectKeys(value: unknown, depth = 0): unknown {
  if (depth > 12) return null;
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousObjectKeys(item, depth + 1));
  }
  if (value !== null && typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") {
        continue;
      }
      clean[k] = stripDangerousObjectKeys(v, depth + 1);
    }
    return clean;
  }
  return value;
}

/**
 * Safely parses JSON bodies with strict Content-Type enforcement, payload size limits,
 * and Prototype Pollution key stripping.
 */
export async function parseSafeJsonBody(
  req: Request,
  maxBytes: number = 64 * 1024
): Promise<{ ok: true; data: unknown } | { ok: false; response: Response }> {
  const originCheck = verifySameOrigin(req);
  if (!originCheck.ok) return originCheck;

  const contentType = (req.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return {
      ok: false,
      response: Response.json(
        { error: "Content-Type must be application/json." },
        { status: 415 }
      ),
    };
  }

  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return {
        ok: false,
        response: Response.json(
          { error: "Request payload exceeds maximum allowed size." },
          { status: 413 }
        ),
      };
    }
  }

  try {
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
      return {
        ok: false,
        response: Response.json(
          { error: "Request payload exceeds maximum allowed size." },
          { status: 413 }
        ),
      };
    }
    if (!rawText.trim()) {
      return {
        ok: false,
        response: Response.json(
          { error: "Empty JSON body." },
          { status: 400 }
        ),
      };
    }
    const parsed = JSON.parse(rawText);
    return { ok: true, data: stripDangerousObjectKeys(parsed) };
  } catch {
    return {
      ok: false,
      response: Response.json(
        { error: "Malformed JSON payload." },
        { status: 400 }
      ),
    };
  }
}

/**
 * Escapes SQL LIKE / ILIKE wildcards (%, _, \) so user search strings are literal.
 */
export function escapeLikePattern(raw: string): string {
  return raw.slice(0, 80).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Neutralizes Spreadsheet / CSV Formula Injection (=, +, -, @, tab, CR) and quotes CSV cells.
 */
export function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? "");
  str = str.replace(/\u0000/g, "");
  // Prefix formula-triggering leading characters unless it's a pure numeric value
  if (
    /^[=+\-@\t\r|]/.test(str) &&
    !/^-\d+(\.\d+)?$/.test(str)
  ) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Inspects uploaded binary image buffers for valid magic bytes AND absence of
 * embedded HTML/JS/PHP/SVG polyglot payloads.
 */
export function inspectImageBufferSecurity(
  buf: Buffer
): { ok: true; mimeType: string } | { ok: false; reason: string } {
  if (buf.length < 16) {
    return { ok: false, reason: "Image file is truncated or invalid." };
  }

  let detectedMime: string | null = null;

  // JPEG: FF D8 FF ... and ends with FF D9 (or valid JPEG stream)
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    detectedMime = "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  else if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    detectedMime = "image/png";
  }
  // WEBP: RIFF....WEBP
  else if (
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    detectedMime = "image/webp";
  }
  // GIF: GIF87a or GIF89a
  else {
    const header6 = buf.toString("ascii", 0, 6);
    if (header6 === "GIF87a" || header6 === "GIF89a") {
      detectedMime = "image/gif";
    }
  }

  if (!detectedMime) {
    return {
      ok: false,
      reason: "Unsupported image format. Only valid JPG, PNG, WEBP, or GIF files are permitted.",
    };
  }

  // Scan head and tail (and small files entirely) for polyglot script/code markers
  const headSample = buf.subarray(0, Math.min(buf.length, 8192)).toString("latin1");
  const tailSample =
    buf.length > 8192
      ? buf.subarray(buf.length - 8192).toString("latin1")
      : "";
  const combined = `${headSample}\n${tailSample}`;

  if (
    /<\s*(script|html|iframe|svg|body|object|embed)\b/i.test(combined) ||
    /<\?php/i.test(combined) ||
    /\bjavascript\s*:/i.test(combined) ||
    /\bon(load|error|mouseover|click)\s*=/i.test(combined)
  ) {
    return {
      ok: false,
      reason: "Upload rejected: file contains suspicious embedded script signatures.",
    };
  }

  return { ok: true, mimeType: detectedMime };
}
