import { NextResponse, type NextRequest } from "next/server";

const ALLOWED_METHODS = new Set([
  "GET",
  "HEAD",
  "OPTIONS",
  "POST",
  "PATCH",
  "DELETE",
]);

const BLOCKED_PATH_PATTERNS = [
  /(?:^|\/)\.(?:env|git|svn|hg|htaccess|htpasswd|aws|ssh|docker|npmrc)(?:\/|$|\.)/i,
  /(?:wp-admin|wp-login|xmlrpc\.php|phpmyadmin|phpinfo|cgi-bin|actuator|vendor\/phpunit)/i,
];

const STOREFRONT_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const ADMIN_AND_API_CSP = `${STOREFRONT_CSP}; frame-ancestors 'none'`;

function applySecurityHeaders(
  res: NextResponse,
  isAdminOrApi: boolean
): NextResponse {
  res.headers.set(
    "Content-Security-Policy",
    isAdminOrApi ? ADMIN_AND_API_CSP : STOREFRONT_CSP
  );
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set(
    "Strict-Transport-Security",
    "max-age=63072000; includeSubDomains; preload"
  );
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), interest-cohort=(), browsing-topics=()"
  );
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  res.headers.set("X-DNS-Prefetch-Control", "off");
  res.headers.set("X-Permitted-Cross-Domain-Policies", "none");

  if (isAdminOrApi) {
    res.headers.set("X-Frame-Options", "DENY");
    res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  }

  return res;
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const rawUrl = req.url;
  const method = req.method.toUpperCase();
  const isApi = pathname.startsWith("/api/");
  const isOwnerPortal = pathname === "/owner" || pathname.startsWith("/owner/");
  const isAdminOrApi = isApi || isOwnerPortal;

  // 1. Block dangerous / unexpected HTTP methods (TRACE, TRACK, CONNECT, etc.)
  if (!ALLOWED_METHODS.has(method)) {
    return applySecurityHeaders(
      NextResponse.json({ error: "Method Not Allowed" }, { status: 405 }),
      true
    );
  }

  // 2. Block null bytes, encoded traversal, and automated exploit scanner paths
  if (
    rawUrl.includes("%00") ||
    rawUrl.toLowerCase().includes("%2e%2e") ||
    pathname.includes("..") ||
    BLOCKED_PATH_PATTERNS.some((rx) => rx.test(pathname))
  ) {
    return applySecurityHeaders(
      new NextResponse("Not Found", { status: 404 }),
      true
    );
  }

  // 3. Enforce strict payload size limits & cross-site mutation protection on /api/*
  if (isApi && method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const contentLength = Number(req.headers.get("content-length") || "0");
    const maxAllowedBytes = pathname.startsWith("/api/media")
      ? 4.25 * 1024 * 1024 // 4.25 MB multipart wrapper cap
      : 128 * 1024; // 128 KB JSON cap

    if (Number.isFinite(contentLength) && contentLength > maxAllowedBytes) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Payload Too Large" }, { status: 413 }),
        true
      );
    }

    const secFetchSite = req.headers.get("sec-fetch-site")?.toLowerCase();
    if (secFetchSite === "cross-site") {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Cross-site requests are forbidden." },
          { status: 403 }
        ),
        true
      );
    }

    const origin = req.headers.get("origin");
    if (origin) {
      if (origin === "null") {
        return applySecurityHeaders(
          NextResponse.json({ error: "Forbidden origin." }, { status: 403 }),
          true
        );
      }
      try {
        const originHost = new URL(origin).host.toLowerCase();
        const expectedHosts = new Set<string>();
        const xfHost = req.headers.get("x-forwarded-host");
        const host = req.headers.get("host");
        if (xfHost) {
          for (const h of xfHost.split(",")) {
            if (h.trim()) expectedHosts.add(h.trim().toLowerCase());
          }
        }
        if (host) expectedHosts.add(host.trim().toLowerCase());

        if (expectedHosts.size > 0 && !expectedHosts.has(originHost)) {
          return applySecurityHeaders(
            NextResponse.json({ error: "Origin mismatch." }, { status: 403 }),
            true
          );
        }
      } catch {
        return applySecurityHeaders(
          NextResponse.json({ error: "Malformed Origin." }, { status: 403 }),
          true
        );
      }
    }
  }

  const response = NextResponse.next();
  return applySecurityHeaders(response, isAdminOrApi);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|images/).*)",
  ],
};
