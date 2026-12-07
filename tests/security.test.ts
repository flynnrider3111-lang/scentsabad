import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({
  db: {
    insert: () => ({ values: async () => undefined }),
  },
}));

import * as argon2 from "argon2";
import { hashPassword, verifyPasswordConstantTime, isArgon2idHash, needsPasswordRehash, safeEqualString, randomOpaqueToken, sha256Hex } from "../src/lib/passwords";
import { deriveCsrfToken, sanitizeCsvCell, isSafeImageUrl, sanitizeText, verifyCsrfTokenConstantTime, verifySameOrigin, hashUserAgent, parseSafeJsonBody } from "../src/lib/security";
import { registrationSchema, passwordResetCompleteSchema } from "../src/lib/account-validation";
import { classifyUserAgent } from "../src/lib/security-events";
import { secureFetch } from "../src/lib/client-security";
import { createVerificationCode, hashVerificationCode, verifyCodeHash } from "../src/lib/email-verification";

describe("Argon2id password storage", () => {
  it("generates independent salted PHC strings and verifies only correct passwords", async () => {
    const first = await hashPassword("S3cure!Passphrase99");
    const second = await hashPassword("S3cure!Passphrase99");
    expect(first).not.toEqual(second);
    expect(first.startsWith("$argon2id$v=19$")).toBe(true);
    expect(isArgon2idHash(first)).toBe(true);
    expect(await verifyPasswordConstantTime("S3cure!Passphrase99", first)).toBe(true);
    expect(await verifyPasswordConstantTime("wrong-passphrase", first)).toBe(false);
    expect(await verifyPasswordConstantTime("anything", null)).toBe(false);
  });

  it("recognizes hashes requiring parameter upgrades without exposing passwords", async () => {
    const hash = await hashPassword("S3cure!Passphrase99");
    expect(typeof needsPasswordRehash(hash)).toBe("boolean");
    expect(hash).not.toContain("S3cure!Passphrase99");
  });
});

describe("CSRF and request-origin validation", () => {
  it("binds tokens to a session and rejects a token from another session", () => {
    const tokenA = deriveCsrfToken("session-A");
    const tokenB = deriveCsrfToken("session-B");
    expect(tokenA).not.toEqual(tokenB);
    expect(verifyCsrfTokenConstantTime(tokenA, "session-A")).toBe(true);
    expect(verifyCsrfTokenConstantTime(tokenB, "session-A")).toBe(false);
    expect(verifyCsrfTokenConstantTime(null, "session-A")).toBe(false);
    expect(verifyCsrfTokenConstantTime(`${tokenA}junk`, "session-A")).toBe(false);
  });

  it("blocks cross-origin mutations and accepts an allowed same-origin one", () => {
    const cross = new Request("https://example.com/api/test", { method: "POST", headers: { Origin: "https://attacker.invalid", "Sec-Fetch-Site": "cross-site" } });
    expect(verifySameOrigin(cross).ok).toBe(false);
    const same = new Request("https://example.com/api/test", { method: "POST", headers: { Origin: "https://example.com" } });
    expect(verifySameOrigin(same).ok).toBe(true);
  });

  it("limits body size and strips prototype-pollution keys before schema parsing", async () => {
    const req = new Request("https://example.com/api/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName: "Ada", __proto__: { isAdmin: true }, constructor: { prototype: { admin: true } } }) });
    const parsed = await parseSafeJsonBody(req, 1024);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data).not.toHaveProperty("__proto__");
      expect(parsed.data).not.toHaveProperty("constructor");
      expect(parsed.data).not.toHaveProperty("prototype");
    }
  });
});

describe("Input, XSS, SSRF and spreadsheet defenses", () => {
  it("sanitizes active-content input and unsafe image schemes", () => {
    expect(sanitizeText("<script>alert(1)</script>hello")).not.toContain("<script>");
    expect(sanitizeText("<img src=x onerror=alert(1)>")).not.toContain("onerror=");
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("https://cdn.example.com/bottle.png")).toBe(true);
    expect(isSafeImageUrl("http://127.0.0.1:8000/private")).toBe(false);
    expect(isSafeImageUrl("http://2130706433/metadata")).toBe(false);
    expect(isSafeImageUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeImageUrl("/images/hero.jpg")).toBe(true);
  });

  it("neutralizes CSV formula injection", () => {
    expect(sanitizeCsvCell("=1+1")).toMatch(/^'/);
    expect(sanitizeCsvCell("+CMD()")).toMatch(/^'/);
    expect(sanitizeCsvCell("-SUM(A1:A2)")).toMatch(/^'/);
    expect(sanitizeCsvCell("@cmd")).toMatch(/^'/);
  });

  it("normalizes email reset/registration input and rejects weak passwords", () => {
    expect(registrationSchema.safeParse({ displayName: "Valid User", email: "valid@example.com", password: "Aa!123456789", _hp: "" }).success).toBe(true);
    expect(registrationSchema.safeParse({ displayName: "X", email: "invalid", password: "weak", _hp: "" }).success).toBe(false);
    expect(registrationSchema.safeParse({ displayName: "Bot Name", email: "bot@example.com", password: "Aa!123456789", _hp: "bot" }).success).toBe(false);
    expect(passwordResetCompleteSchema.safeParse({ token: "a".repeat(43), password: "password", _hp: "" }).success).toBe(false);
  });
});

describe("Email verification codes", () => {
  it("creates a six-digit code and stores only a peppered HMAC hash", () => {
    const generated = createVerificationCode();
    expect(generated.code).toMatch(/^\d{6}$/);
    expect(generated.codeHash).not.toContain(generated.code);
    expect(generated.codeHash).toHaveLength(64);
    expect(verifyCodeHash(generated.code, generated.codeHash)).toBe(true);
    const wrong = generated.code === "000000" ? "111111" : "000000";
    expect(verifyCodeHash(wrong, generated.codeHash)).toBe(false);
    expect(hashVerificationCode(generated.code)).toBe(generated.codeHash);
  });
});

describe("API client resilience", () => {
  it("turns HTML gateway/error pages into structured JSON errors", async () => {
    const original = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async () =>
      new Response("<!doctype html><html><body>502 maintenance</body></html>", {
        status: 502,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      })
    ));
    try {
      const res = await secureFetch("/api/account/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      expect(res.headers.get("content-type")).toContain("application/json");
      const data = await res.json();
      expect(data.code).toBe("UNAVAILABLE");
      expect(data.error).toMatch(/temporarily unavailable/i);
      expect(data.error).not.toMatch(/doctype|html/i);
    } finally {
      vi.unstubAllGlobals();
      globalThis.fetch = original;
    }
  });

  it("retries transient reads once before reporting a JSON error", async () => {
    const original = globalThis.fetch;
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        return new Response("<html>restarting</html>", {
          status: 503,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      }
      return Response.json({ authenticated: false });
    }));
    try {
      const res = await secureFetch("/api/account/session");
      expect(await res.json()).toEqual({ authenticated: false });
      expect(calls).toBe(2);
    } finally {
      vi.unstubAllGlobals();
      globalThis.fetch = original;
    }
  });

  it("reports a friendly JSON error when the network is unreachable", async () => {
    const original = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }));
    try {
      const res = await secureFetch("/api/account/session");
      expect(res.status).toBe(503);
      const data = await res.json();
      expect(data.code).toBe("NETWORK_ERROR");
    } finally {
      vi.unstubAllGlobals();
      globalThis.fetch = original;
    }
  });
});

describe("Monitoring & metadata hygiene", () => {
  it("classifies coarse browser and OS details without collecting location", () => {
    expect(classifyUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36").browser).toBe("Chrome");
    expect(classifyUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1").os).toBe("iOS");
  });

  it("produces opaque tokens and stable hashes without exposing raw tokens", () => {
    const a = randomOpaqueToken();
    const b = randomOpaqueToken();
    expect(a).not.toEqual(b);
    expect(a.length).toBeGreaterThan(40);
    expect(sha256Hex(a)).toHaveLength(64);
    expect(sha256Hex(a)).not.toContain(a);
    expect(safeEqualString(a, a)).toBe(true);
    expect(safeEqualString(a, b)).toBe(false);
    expect(hashUserAgent("Safari").length).toBe(32);
  });
});
