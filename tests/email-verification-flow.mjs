import "dotenv/config";
import http from "node:http";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import pg from "pg";

const appPort = 3400 + Math.floor(Math.random() * 400);
const appOrigin = `http://127.0.0.1:${appPort}`;
const delivered = [];
const testEmail = `email-verification-${Date.now()}@example.test`;
const testEmailSecond = `email-verification-second-${Date.now()}@example.test`;
const testPassword = "Verification!Passphrase42";
const appEnv = {
  ...process.env,
  NODE_ENV: "production",
  SITE_URL: "https://preview.example.test",
  RESEND_API_BASE_URL: "",
  AUTH_EMAIL_MOCK_TRANSPORT: "true",
  RESEND_API_KEY: "local-integration-test-key",
  AUTH_EMAIL_FROM: "SCENTSABAD <accounts@example.test>",
  CSRF_SECRET: randomBytes(32).toString("hex"),
  AUTH_TOKEN_PEPPER: randomBytes(32).toString("hex"),
  MFA_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
  COOKIE_SECURE: "false",
};

const mock = http.createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/emails") {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "Not found" }));
    return;
  }
  let body = "";
  req.on("data", (chunk) => { body += chunk; });
  req.on("end", () => {
    try {
      const parsed = JSON.parse(body);
      delivered.push({ body: parsed, headers: req.headers });
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: `test-provider-${delivered.length}` }));
    } catch {
      res.writeHead(400);
      res.end(JSON.stringify({ message: "Invalid JSON" }));
    }
  });
});

await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
const address = mock.address();
if (!address || typeof address === "string") throw new Error("Mock email server did not bind");
appEnv.RESEND_API_BASE_URL = `http://127.0.0.1:${address.port}`;

const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(appPort)], {
  cwd: process.cwd(),
  env: appEnv,
  stdio: ["ignore", "pipe", "pipe"],
});
child.stdout.on("data", () => {});
child.stderr.on("data", () => {});

async function waitForServer() {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${appOrigin}/api/health`);
      if (r.ok) return;
    } catch { /* application is still starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Application did not become healthy within 45 seconds");
}

async function api(path, body, cookie = "") {
  const response = await fetch(`${appOrigin}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: appOrigin,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  });
  return { response, data: await response.json() };
}

function cookieHeader(setCookie) {
  return (setCookie || "").split(";")[0];
}

function extractCode(message) {
  const match = message.body.text.match(/verification code is (\d{6})/i);
  assert.ok(match, "Plaintext email should contain the six-digit code");
  return match[1];
}

function extractToken(message) {
  const url = new URL(message.body.text.match(/https:\/\/[^\s]+/)[0].replace(/[.,;:)]+$/, ""));
  return { url, token: url.searchParams.get("token") };
}

try {
  await waitForServer();
  await fetch(`${appOrigin}/`);

  // 1. Register: a pending user is created and the provider gets a real request.
  const registered = await api("/api/account/register", {
    displayName: "Verification Tester",
    email: testEmail,
    password: testPassword,
  });
  assert.equal(registered.response.status, 202);
  assert.equal(registered.data.verificationRequired, true);
  assert.equal(delivered.length, 1);
  const firstEmail = delivered[0];
  assert.deepEqual(firstEmail.body.to, [testEmail]);
  assert.match(firstEmail.body.subject, /verification code/i);
  assert.ok(firstEmail.headers["idempotency-key"]);
  assert.ok(firstEmail.headers.authorization.startsWith("Bearer "));
  assert.match(firstEmail.body.html, /SCENTSABAD/);
  assert.match(firstEmail.body.html, /VERIFICATION CODE/);
  const firstCode = extractCode(firstEmail);
  const firstLink = extractToken(firstEmail);
  assert.equal(firstLink.url.pathname, "/account/verify");
  assert.equal(firstLink.url.origin, "https://preview.example.test");
  assert.ok(firstLink.token && firstLink.token.length >= 32);

  // 2. Correct credentials on an unverified account direct the customer to verification.
  const pendingLogin = await api("/api/account/login", { email: testEmail, password: testPassword });
  assert.equal(pendingLogin.response.status, 403);
  assert.equal(pendingLogin.data.requiresVerification, true);

  // 3. Wrong code cannot activate the account and consumes one of five attempts.
  const wrongCode = await api("/api/account/verify-email", { email: testEmail, code: firstCode === "000000" ? "111111" : "000000" });
  assert.equal(wrongCode.response.status, 400);

  // 4. Correct code activates the account exactly once and creates an HttpOnly session cookie.
  const verified = await api("/api/account/verify-email", { email: testEmail, code: firstCode });
  assert.equal(verified.response.status, 200);
  assert.equal(verified.data.verified, true);
  const setCookie = verified.response.headers.get("set-cookie") || "";
  assert.match(setCookie, /sa_user_session=/i);
  assert.match(setCookie, /HttpOnly/i);
  const sessionCookie = cookieHeader(setCookie);
  const account = await fetch(`${appOrigin}/api/account/session`, { headers: { Cookie: sessionCookie } });
  const accountData = await account.json();
  assert.equal(accountData.authenticated, true);
  assert.equal(accountData.user.email, testEmail);

  // 5. The same code cannot be reused.
  const reused = await api("/api/account/verify-email", { email: testEmail, code: firstCode });
  assert.equal(reused.response.status, 400);

  // 6. Password login now works and rotates a new session.
  const login = await api("/api/account/login", { email: testEmail, password: testPassword });
  assert.equal(login.response.status, 200);
  assert.equal(login.data.authenticated, true);
  assert.match(login.response.headers.get("set-cookie") || "", /sa_user_session=/i);

  // 7. The emailed backup URL now resolves to the real account verification page.
  const landing = await fetch(`${appOrigin}/account/verify?token=${encodeURIComponent(firstLink.token)}`, { redirect: "manual" });
  assert.ok([303, 307].includes(landing.status));
  assert.match(landing.headers.get("location") || "", /\/account\?mode=verify&token=/);

  // 8. An already verified account gets a generic resend response without another email.
  const deliveredBeforeResend = delivered.length;
  const resend = await api("/api/account/resend-verification", { email: testEmail });
  assert.equal(resend.response.status, 202);
  assert.equal(delivered.length, deliveredBeforeResend);

  // 9. A second account demonstrates code expiry and the separate backup-link flow.
  const second = await api("/api/account/register", { displayName: "Second Verification Tester", email: testEmailSecond, password: testPassword });
  assert.equal(second.response.status, 202);
  const secondEmail = delivered[delivered.length - 1];
  const secondCode = extractCode(secondEmail);
  const secondLink = extractToken(secondEmail);
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  await pool.query("UPDATE email_verification_tokens SET created_at = now() - interval '11 minutes' WHERE user_id = (SELECT id FROM users WHERE email = $1)", [testEmailSecond]);
  const expired = await api("/api/account/verify-email", { email: testEmailSecond, code: secondCode });
  assert.equal(expired.response.status, 400);

  const linked = await api("/api/account/verify-email", { token: secondLink.token });
  assert.equal(linked.response.status, 200);
  assert.equal(linked.data.verified, true);
  await pool.end();

  console.log("PASS: registration → Resend delivery → 6-digit verification → single-use code → verified session → password login");
  console.log("PASS: wrong-code rejection, code expiry, resend behavior, backup verification-link route and consumption");
} finally {
  child.kill("SIGTERM");
  await new Promise((resolve) => mock.close(resolve));
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const emails = [testEmail, testEmailSecond];
  await pool.query("DELETE FROM security_events WHERE email = ANY($1)", [emails]).catch(() => {});
  await pool.query("DELETE FROM email_notifications WHERE recipient_hash = ANY($1)", [emails.map(requireHash)]).catch(() => {});
  await pool.query("DELETE FROM rate_limit_entries WHERE bucket_key LIKE ANY($1)", [[`%${testEmail}%`, `%${testEmailSecond}%`]]).catch(() => {});
  await pool.query("DELETE FROM users WHERE email = ANY($1)", [emails]).catch(() => {});
  await pool.end();
}

function requireHash(value) {
  return createHash("sha256").update(value).digest("hex");
}
