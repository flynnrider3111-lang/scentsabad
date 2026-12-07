# SCENTSABAD Authentication & Security Operations

SCENTSABAD uses server-side PostgreSQL sessions, Drizzle parameterized queries, Argon2id password hashes, synchronizer CSRF tokens, same-origin checks, owner MFA, rate limiting, and an edge response-header policy. No web application can honestly be promised to be unhackable. This document distinguishes implemented controls from deployment responsibilities and provider-dependent features.

## Authentication architecture

- **Store owner:** separate, private `owner_users` identity; public customer registration cannot create or promote an owner. `/owner` is `noindex` and is intentionally not linked from the shopping experience. Its presence is not an authorization boundary: every privileged API verifies the owner session, role, active/verified state, CSRF proof, and required MFA on the server.
- **Customers:** self-register only into the `customer` RBAC role. Registration requires verified email before login. OAuth identities are linked by Google `sub`, never merely by an email match.
- **Passwords:** asynchronous Argon2id PHC strings with per-hash random salts. Existing scrypt hashes are verified only for opportunistic rehash after successful verification; the previously exposed default-demo owner is explicitly retired, never silently migrated as a valid password.
- **Sessions:** random 256-bit server-side opaque tokens; only SHA-256 token hashes are stored. Cookies are `HttpOnly`, `SameSite=Strict`, `Secure` on HTTPS, device/User-Agent bound, idle limited, and absolutely expire. Password recovery/change revokes active sessions. Customer/owner CSRF cookies are separate.
- **CSRF:** state-changing browser endpoints require same-origin / `Sec-Fetch-Site` enforcement and a session-derived HMAC-SHA256 `X-CSRF-Token`; comparisons are constant-time.
- **MFA:** TOTP (30-second period, six digits, SHA-1 for authenticator interoperability, past-only 30-second clock tolerance, one-time step replay prevention) is mandatory for owners and optional for customers. TOTP secrets are AES-256-GCM encrypted at rest. Recovery codes are random, one-use, and SHA-256 hashed.
- **Audit & signals:** security events record classification, severity, result, IP only when authenticated by the configured trusted edge, bounded User-Agent, method and path. Passwords, codes, cookies, reset links and token hashes are never recorded.

## First-owner provisioning — required before production

There is deliberately **no default administrator password**. Do not reintroduce one. Configure these secrets through your hosting provider's encrypted environment-variable settings, not the browser or source code:

1. Create a unique 32+-byte `OWNER_BOOTSTRAP_TOKEN` (e.g. `openssl rand -hex 32`).
2. Configure `MFA_ENCRYPTION_KEY` as 32 random bytes encoded as 64 hexadecimal characters (`openssl rand -hex 32`).
3. Configure independent 32+-byte `APP_SECRET` and `CSRF_SECRET` values. Do not reuse the bootstrap, encryption, OAuth, database, or email secrets.
4. Open the unlinked `/owner` route and use **Secure initial owner setup** with the bootstrap token and a unique password. The flow is single-use, first-owner-only, Argon2id protected, and requires TOTP enrollment before privileged dashboard APIs unlock.
5. Remove/rotate the bootstrap token immediately after provisioning. The database prevents another bootstrap while any active verified owner exists. Emergency reprovisioning requires a controlled database maintenance window, setting the owner inactive, a freshly rotated bootstrap secret, and appropriate database backup.
6. Existing development/demo installations with `owner_users.password_hash` in legacy scrypt format are automatically disabled and their sessions revoked. They cannot sign in using the old public demo credential.

Do not enable a public production site until secure owner provisioning and MFA are complete.

## Email verification and account recovery

Email verification and password-reset routes are implemented using Resend's transactional-email API. Configure:

- `SITE_URL` — the exact canonical HTTPS site origin;
- `RESEND_API_KEY` — a send-only key;
- `AUTH_EMAIL_FROM` — a sender from a domain verified in Resend;
- optional `AUTH_SUPPORT_EMAIL` for security notifications.

Without these values, email-dependent actions fail closed and do not activate an unverified account. Verification emails include a **six-digit code** (10-minute expiry) and a backup link (30-minute expiry). Numeric codes are HMAC-hashed; link tokens are SHA-256 hashed in PostgreSQL. Links and codes are single-use and never appear in logs. The production mailer calls Resend's HTTPS `POST /emails` endpoint with a send-only key, verified sender, idempotency key, timeout, no redirects, and provider delivery ID. Provider failures are reported rather than simulated. Reset requests return a generic response to limit address enumeration. Password changes send a notification when the provider is configured.

For actual inbox delivery, configure `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `SITE_URL`, and an independent `AUTH_TOKEN_PEPPER` (or `CSRF_SECRET`) in the deployment's encrypted environment settings. The sender must be an approved Resend test address or a verified domain. `RESEND_API_BASE_URL` is an internal integration-test override only and must not be set in production.

**Sandbox preview only:** in the E2B sandbox, if no Resend provider is configured, registration displays a clearly labelled preview verification code and explicitly states that no external email was sent. This allows testing the full create-account → verify-code → sign-in flow. It never claims to verify real email ownership. Set `AUTH_EMAIL_PREVIEW_MODE=false` to disable it. It is automatically disabled when Resend is configured, and must never be enabled on a production deployment.

Never forward a verification/reset URL, API key, backup code, TOTP provisioning QR, or password in support tickets.

## Google OpenID Connect (optional)

Create a Google Cloud **Web application** OAuth client and configure:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI` exactly equal to `${SITE_URL}/api/auth/google/callback`

The server performs Authorization Code flow, PKCE S256, random state and nonce validation, Google library signature/audience/issuer/expiration verification, explicit nonce and `email_verified` checks, and links only to the provider's immutable `sub`. Existing-password accounts are never linked based only on matching email. Google sign-in is unavailable until valid credentials exist; no demo credential is embedded.

Request only the OIDC `openid email profile` scopes. The app never asks for or stores a Google/Gmail password and does not persist Google access or refresh tokens.

## Deployment, reverse proxies, HTTPS and network identity

- Use HTTPS only. Set `COOKIE_SECURE=true`, configure HTTPS termination, trusted host routing, production database TLS, database credentials with least privilege, encrypted backups, point-in-time recovery, and restricted database/network access.
- Prefer a separate production PostgreSQL account, not the local `postgres` superuser. Set connection-pool limits appropriate for your host.
- Do **not** trust arbitrary `X-Forwarded-For` / `X-Real-IP`. By default events use IP `unknown`. To attribute IPs, the reverse proxy must delete client-supplied `x-sa-client-ip` and `x-sa-client-ip-signature`, add the real client address, and HMAC-SHA256 sign `client-ip:v1:<IP>` with `TRUSTED_PROXY_SECRET`. Then set `TRUSTED_PROXY_SECRET` at both edge and server. If the hosting platform cannot do this, leave it unset and retain `unknown`; do not treat IP as physical identity or accurate location.
- The WAF matcher, CSP, HSTS, referrer/cross-origin policy and allowed origins are defence in depth, not a substitute for upstream DDoS protection, TLS, hardened platform secrets, or monitoring.

## Database schema / migrations

Drizzle schema is in `src/db/schema.ts`. Before deploying a schema change, back up PostgreSQL, review the generated SQL, and deploy in order:

```sh
npx drizzle-kit generate --name auth_security
npx drizzle-kit migrate
```

The generated `drizzle/` SQL migrations should be reviewed and committed. Do not use `drizzle-kit push --force` on production data. For initial development provisioning only, the sandbox bootstrap uses the local database.

Operational retention guidance: retain security/login and admin audit metadata for the shortest interval compatible with legal, fraud-response and business needs (default policy recommendation: 90 days), securely delete expired one-time tokens and database-backed rate-limit buckets, and avoid logging raw IPs if operationally unnecessary. Restrict audit/security-event reads to authorized owners and protect backups equivalently to production database storage.

## Configuration reference

See `.env.example` for every supported variable. Variables are server-only; never prefix a secret `NEXT_PUBLIC_`. Rotate any secret accidentally committed or pasted into a ticket immediately. The local `.env` is not a production deployment configuration.

## Features requiring operational setup

- Verified email / password recovery / password-change notification: Resend API key, verified sender domain, correct SITE_URL, and a monitored support inbox.
- Google sign-in: configured Google Web OAuth client/consent screen and exact production callback.
- Trusted IP attribution: trusted reverse-proxy HMAC header integration.
- TOTP: provision the master encryption key and complete initial owner bootstrap.

Set up provider domain DNS (SPF, DKIM, DMARC) and verify inbox delivery before enabling account enrollment publicly. Configure backup alerts, migration rollback, secret rotation, dependency monitoring, abuse alert review, and a staffed incident response path.

## Security test suite

Run focused automated tests using `npm test`; live preproduction tests should additionally cover origin spoofing, CSRF replay, user enumeration, token reuse/expiry, race-condition registration, duplicate email linking, recovery-code reuse, MFA TOTP replay, session fixation/revocation, rate-limit races across instances, account-role escalation, XSS, SSRF, CSV formula injection, upload polyglots, and transactional-email failure modes. Only perform intrusive tests on systems you own and have authorization to test.
