# Take SCENTSABAD live for free

The existing application can be deployed without rewriting it: **Next.js on Google Cloud Run**, **Neon PostgreSQL**, and **Resend transactional email**. This is the recommended free production path for the current native-Argon2 authentication stack.

## Current free allowances

Verify current provider limits before launch because plans can change:

- **Cloud Run** includes a monthly free usage tier, including **2 million requests** and free CPU/memory allowances in supported regions. A billing account is required, but there is no charge while usage remains within the free allowances. Idle instances can scale to zero.
- **Neon Free** includes **100 CU-hours per project/month**, **1 GB PostgreSQL storage per project**, and **5 GB egress/month**. Compute scales to zero when idle.
- **Resend Free** includes **3,000 emails/month, capped at 100/day**, and up to three verified domains. Production sends require a verified sender/domain. The `onboarding@resend.dev` test sender is restricted to Resend's test recipients and is not a general customer-delivery solution.

**No custom domain is required:** Cloud Run provides an HTTPS `*.run.app` URL at no extra cost. Buying a branded domain is optional and is normally the only unavoidable small annual expense if you want one.

## 1. Prepare the repository

Do not commit `.env`, `.env.local`, provider keys, database credentials, bootstrap tokens, or verification links. `.env.example` contains only placeholders.

```bash
npm ci
npm test
npm run build
```

The app already includes:

- `serverExternalPackages: ["argon2"]` for the native production Node runtime;
- `npm run start` for Next.js;
- `npm run db:migrate` for Drizzle migrations;
- committed, reviewable SQL migrations in `drizzle/`;
- small production PostgreSQL pools suitable for Cloud Run concurrency;
- production HTTPS/cookie and security-header support;
- no default administrator password.

## 2. Create the free production database

1. Create a free **Neon** project and database.
2. Copy its pooled PostgreSQL connection string into a password manager. Do not paste it into source code, GitHub, screenshots, or chat.
3. Run the committed migrations **in order** against the new database. The simplest method is to open the SQL files in this repository and execute them in the Neon SQL editor:
   1. `drizzle/0000_auth_security_accounts.sql`
   2. `drizzle/0001_email_verification_codes.sql`
4. Alternatively, configure `DATABASE_URL` only in your **local private shell** and run:

```bash
npm run db:migrate
```

Do not run `drizzle-kit push --force` against production data. Preserve `public/images/` when deploying; product photos bundled there are included automatically. Uploaded images are persisted in PostgreSQL, not on an ephemeral host filesystem.

### Optional: move the existing catalog

If you want the current local products and store copy rather than a fresh seed, export only data—not owner credentials or session secrets:

```bash
pg_dump --data-only --table=products --table=store_settings --table=product_reviews \
  postgresql://postgres:postgres@127.0.0.1:5432/app_db > catalog-data.sql
```

Import `catalog-data.sql` through the Neon SQL editor or `psql`. Keep the dump private and do not commit it. IDs are retained so product/review references remain intact. Migrate the schema before importing.

## 3. Configure Google Cloud for a free deployment

1. Create a Google Cloud project in `us-central1` (or another supported region).
2. Enable billing. Billing is required, but Cloud Run only charges for usage beyond the free tier. Set a budget alert for safety.
3. Enable **Cloud Run**, **Cloud Build**, and **Secret Manager**.
4. Install/sign in to the Google Cloud CLI and run:

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
```

Create independent random secrets using `openssl rand -hex 32`. Use Secret Manager rather than putting them in shell commands committed to Git or displayed in the browser:

```bash
printf '%s' "$(openssl rand -hex 32)" | gcloud secrets create csrf-secret --data-file=-
printf '%s' "$(openssl rand -hex 32)" | gcloud secrets create mfa-encryption-key --data-file=-
printf '%s' "$(openssl rand -hex 32)" | gcloud secrets create auth-token-pepper --data-file=-
printf '%s' "$(openssl rand -hex 32)" | gcloud secrets create owner-bootstrap-token --data-file=-
printf '%s' "YOUR_RESEND_SEND_ONLY_KEY" | gcloud secrets create resend-api-key --data-file=-
printf '%s' "YOUR_NEON_POOLED_DATABASE_URL" | gcloud secrets create database-url --data-file=-
```

For an existing secret, use `gcloud secrets versions add SECRET_NAME --data-file=-` instead of recreating it. Never put secrets in `NEXT_PUBLIC_*` variables or `.env` committed to Git.

## 4. Deploy Next.js to Cloud Run

```bash
gcloud run deploy scentsabad \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --port 3000 \
  --memory 1Gi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 2 \
  --concurrency 40
```

Cloud Run/Buildpacks detects the Next.js app, runs the production build, and starts it with `next start`. The public URL ends in `.run.app` and includes HTTPS automatically.

## 5. Configure runtime settings

In **Cloud Run → scentsabad → Edit & deploy new revision → Variables & secrets**, set:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Secret Manager `database-url:latest` |
| `CSRF_SECRET` | Secret Manager `csrf-secret:latest` |
| `MFA_ENCRYPTION_KEY` | Secret Manager `mfa-encryption-key:latest` |
| `AUTH_TOKEN_PEPPER` | Secret Manager `auth-token-pepper:latest` |
| `RESEND_API_KEY` | Secret Manager `resend-api-key:latest` |
| `OWNER_BOOTSTRAP_TOKEN` | Secret Manager `owner-bootstrap-token:latest` (first owner only) |
| `SITE_URL` | Exact public `https://....run.app` origin, without a trailing slash |
| `AUTH_EMAIL_FROM` | `SCENTSABAD <accounts@your-verified-domain>` |
| `AUTH_SUPPORT_EMAIL` | Your monitored security inbox (optional) |
| `COOKIE_SECURE` | `true` |
| `AUTH_EMAIL_PREVIEW_MODE` | `false` |
| `NODE_ENV` | `production` |

Optional Google OAuth:

```text
GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=https://YOUR-CLOUD-RUN-HOST/api/auth/google/callback
```

Add that exact callback URI to the Google Cloud OAuth Web client. If you are not using Google sign-in, leave those three variables unset.

Do **not** configure `TRUSTED_PROXY_SECRET` unless your proxy strips incoming forwarding headers and supplies the app's HMAC-signed client-IP header. Without that integration, IP fields safely remain `unknown`; per-account throttling still works.

## 6. Complete owner and email setup

1. Open `https://YOUR-CLOUD-RUN-HOST/owner`.
2. Choose **Secure initial owner setup** and provide your one-time `OWNER_BOOTSTRAP_TOKEN`, administrator email, and a new private password.
3. Scan the authenticator QR code and enable required owner MFA. Save recovery codes offline.
4. Remove `OWNER_BOOTSTRAP_TOKEN` from the running revision immediately after provisioning. Keep owner email/password private and never create another public default credential.
5. Verify your sender domain in Resend, set `AUTH_EMAIL_FROM`, and test registration with a real inbox you control. Production customer verification cannot rely on the sandbox's displayed preview code.

## 7. Verify the live service

Check:

- `https://YOUR-CLOUD-RUN-HOST/api/health` returns `{ "ok": true }`.
- The storefront and product detail pages load.
- Product/category filters and the shopping bag work.
- Registration sends a real verification code and backup link.
- The code verifies once, password sign-in succeeds, and reuse is rejected.
- `/account` displays orders and signed-in sessions.
- `/owner` requires owner login and MFA; unauthenticated admin APIs return 401.
- Cross-origin POSTs are rejected, production cookies are `Secure`/`HttpOnly`/`SameSite=Strict`, and the preview code mode is off.

## Free demo alternative

**Vercel Hobby + Neon + Resend** is the fastest alternative if you prefer a Git-based UI:

1. Import the GitHub repository into Vercel.
2. Add the same environment variables in Project Settings → Environment Variables.
3. Deploy the production branch and set `SITE_URL` to the generated `*.vercel.app` origin.
4. Run the same Neon migrations and first-owner MFA setup.

Vercel's free Hobby resources are intended for personal projects and demos, with monthly usage limits and fair-use rules. For a commercial production store, the Cloud Run free quota or an appropriate paid plan is safer and more suitable. Never depend on a free host's filesystem for permanent data.

Live production note: this store actually runs on Vercel (project
`scentsabad-kunw`, https://scentsabad-kunw.vercel.app), not Cloud Run.
Merges to `main` auto-deploy. The Hobby plan allows 100 deployments per
day — if that cap is hit, new deployments are refused for 24 hours, so do
not redeploy repeatedly.

## 8. Enable the shop assistant

The storefront has a chat assistant that answers customer questions from
the live database — the same published products, store settings and active
promo codes the storefront shows. Anything changed in the owner portal
(prices, descriptions, promos) reaches the assistant automatically. If the
database read fails, it falls back to the catalog built into the code so it
still answers.

1. Get a free API key from Groq (no credit card): https://console.groq.com — sign in, open API Keys, create a key.
2. In Vercel → scentsabad-kunw → Settings → Environment Variables, add `GROQ_API_KEY` with your key, environment Production, and save it before deploying.
3. Deploy (a merge to `main` auto-deploys, or use Redeploy). The chat button appears on the storefront once the key is set; without it the button stays hidden.

Groq's free plan allows 30 requests a minute and 1,000 a day for this model — plenty for a small shop.

The assistant is rate-limited to 10 messages per minute per visitor, answers
only from store data (it never invents products or prices), replies in the
customer's language, and never touches order data — order questions are
directed to the Track Order page or concierge@scentsabad.com.

## Remaining operational responsibilities

Free tiers do not remove production responsibilities: enable database backups/point-in-time recovery, restrict DB roles, monitor billing and email quotas, set DDoS/rate-limit controls at the edge, review audit alerts, rotate secrets after any leak, and test recovery before taking real orders. No application is completely unhackable.
