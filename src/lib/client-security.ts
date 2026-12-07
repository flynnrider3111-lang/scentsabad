"use client";

export const OWNER_CSRF_COOKIE_NAME = "sa_owner_csrf";
export const USER_CSRF_COOKIE_NAME = "sa_user_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";

type AuthScope = "owner" | "user";
const csrfTokens: Record<AuthScope, string | null> = { owner: null, user: null };

export function setClientCsrfToken(
  token: string | null | undefined,
  scope: AuthScope = "owner"
): void {
  csrfTokens[scope] = token || null;
}

function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const safeName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${safeName}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : "";
}

export function getClientCsrfToken(scope: AuthScope = "owner"): string {
  if (csrfTokens[scope]) return csrfTokens[scope]!;
  const cookie = scope === "user" ? USER_CSRF_COOKIE_NAME : OWNER_CSRF_COOKIE_NAME;
  return readCookie(cookie);
}

function pathOf(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.pathname;
  try {
    return new URL(input.url).pathname;
  } catch {
    return "";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * API endpoints must always answer with JSON. A stopped preview, gateway error
 * page or Next.js HTML error page would otherwise crash callers with
 * `Unexpected token '<' ... is not valid JSON`. We normalise that into a
 * friendly structured error, and retry transient reads once after a short wait.
 */
function jsonFallbackError(status: number): Response {
  const httpStatus = status >= 400 && status < 600 ? status : 503;
  return new Response(
    JSON.stringify({
      error: "The server is temporarily unavailable. Please wait a moment and try again.",
      code: "UNAVAILABLE",
    }),
    {
      status: httpStatus,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    }
  );
}

function isJsonResponse(res: Response): boolean {
  return (res.headers.get("content-type") || "").toLowerCase().includes("application/json");
}

/**
 * Same-origin fetch with the correct session-family CSRF proof on every mutation.
 * Non-mutating requests are allowed through without an unnecessary header.
 */
export async function secureFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  attempt = 0
): Promise<Response> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers || {});
  const path = pathOf(input);

  if (method !== "GET" && method !== "HEAD") {
    const scope: AuthScope = /^\/(?:api\/account|api\/user|api\/customer)(?:\/|\?|$)/.test(path)
      ? "user"
      : "owner";
    const csrf = getClientCsrfToken(scope);
    if (csrf && !headers.has(CSRF_HEADER_NAME)) {
      headers.set(CSRF_HEADER_NAME, csrf);
    }
    headers.set("X-Requested-With", "XMLHttpRequest");
  }

  const safeMethod = method === "GET" || method === "HEAD";
  try {
    const res = await fetch(input, {
      ...init,
      credentials: "same-origin",
      headers,
      cache: init.cache ?? "no-store",
    });

    if (path.startsWith("/api/") && !isJsonResponse(res)) {
      // Reads are retried once to ride out a brief restart/redeploy.
      if (safeMethod && attempt < 1) {
        await sleep(700);
        return secureFetch(input, init, attempt + 1);
      }
      return jsonFallbackError(res.status);
    }
    return res;
  } catch (err) {
    if (safeMethod && attempt < 1) {
      await sleep(700);
      return secureFetch(input, init, attempt + 1);
    }
    if (err instanceof Error && /aborted/i.test(err.name)) throw err;
    return new Response(
      JSON.stringify({
        error: "Could not reach the server. Check your connection and try again.",
        code: "NETWORK_ERROR",
      }),
      { status: 503, headers: { "Content-Type": "application/json; charset=utf-8" } }
    );
  }
}
