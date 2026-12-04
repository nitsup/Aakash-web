# Aakash Dixit Web

This repository contains one Next.js App Router application at its root.

## Local development

1. Use Node.js 20.9 or newer.
2. Install dependencies with `npm ci`.
3. Copy `.env.example` to `.env.local` and set the Supabase project URL and
   publishable key locally. Do not put service-role keys in browser code or
   commit local environment files.
4. Run `npm run dev` from the repository root, then open
   `http://localhost:3000`.

Email/password authentication uses Supabase Auth. Email confirmation must be
enabled in the Supabase dashboard. Supabase Auth CAPTCHA protection must also
be enabled with Cloudflare Turnstile before email authentication can be used.

## Authentication configuration

Set the public variables in `.env.local` for local development and in the
matching Vercel environments. `NEXT_PUBLIC_SITE_URL` is a public, non-secret
canonical origin (for example, `http://localhost:3000` locally and the HTTPS
production origin in production). `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is the
Cloudflare public site key. Keep all other values below server-only; do not put
the Turnstile secret or a Supabase service-role key in browser code.

The server-side email/password actions require:

- `TURNSTILE_SECRET_KEY`: Cloudflare Turnstile secret used by the server to
  verify password-update challenges. Supabase Auth separately verifies login,
  signup, and recovery CAPTCHA tokens when its dashboard CAPTCHA setting is
  enabled.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`: a Redis database's
  REST endpoint and token, required for distributed rate limiting.
- `AUTH_RATE_LIMIT_HMAC_KEY`: a random server-only secret of at least 32 bytes
  used to derive pseudonymous rate-limit identifiers. Use a distinct key for
  each deployment environment.

The app does not provision an Upstash database. Upstash currently lists a free
tier with 500K commands per month and pay-as-you-go pricing of $0.20 per 100K
commands; usage beyond free limits may incur charges. Check current pricing and
set a provider budget before enabling a paid plan. Limiter failures block these
server actions rather than falling back to process-local counters.

In Supabase Auth:

1. Enable email/password sign-up and require email confirmation.
2. Enable CAPTCHA protection and configure the Turnstile secret key.
3. Set the Site URL to the canonical site origin. Add the exact local,
   production, and controlled preview origins to the redirect allowlist.
4. Configure the confirmation email template link as:
   `<a href="{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=email">Confirm email</a>`
   and the password recovery template link as:
   `<a href="{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=recovery">Reset password</a>`.
5. Set the minimum password length to at least 12 characters.
6. Configure a production SMTP provider and sender domain; Supabase's default
   email sender has restrictive delivery limits.

The app implements email confirmation and recovery using server-side token-hash
verification. `/auth/callback` exchanges PKCE authorization codes for Google
sign-in.

### Server-side auth controls

Email/password login, signup, password recovery, and password update are
submitted through server actions. The server validates and normalizes email
addresses, enforces input sizes, derives the authenticated user from the
Supabase session for password updates, and uses the existing publishable
Supabase key and cookie session. Passwords are never stored by the application.
The installed Supabase Auth SDK does not accept a CAPTCHA token on
`updateUser`; that flow verifies Turnstile directly on the server. Login,
signup, and recovery CAPTCHA tokens are sent to Supabase Auth for its server-side
verification.

The distributed limiter uses atomic Redis Lua `EVAL` scripts. Login permits up
to five failed attempts per normalized-email-hash/trusted-IP pair in 15 minutes,
then applies a 20-minute pair cooldown. A separate IP bucket limits password
spraying to 30 failures in 15 minutes, followed by a 20-minute cooldown.
Signup, recovery, and authenticated password-update requests have separate
subject/IP limits. Google initiation uses a same-origin server preflight with
Turnstile verification and an IP limit before the existing browser-side PKCE
flow begins. Redis keys contain HMAC-derived identifiers, not raw email
addresses, passwords, user IDs, or IP addresses.

**Important limitation:** Supabase Auth's public endpoint remains directly
accessible. Requests made directly to Supabase bypass this application's
custom Redis counters and password-update CAPTCHA check. The Google preflight
protects requests through this app but cannot restrict direct Supabase OAuth
authorization requests. Supabase's native
Auth limits and dashboard CAPTCHA are additional provider-side controls, but
they do not implement the application's exact five-failure account/IP cooldown.
This project does not claim that the custom cooldown is globally enforced.
Vercel client-IP extraction assumes requests reach Vercel directly; ensure a
trusted proxy or alternate ingress is not bypassing that boundary.

Configure these controls in Vercel and Supabase before enabling production
authentication. In Supabase Auth, enable CAPTCHA with Cloudflare Turnstile,
require email confirmation, and review native Auth rate limits. In Vercel, add
the server-only Redis and Turnstile secrets for each environment. No Redis
service is created by the application.

### Google sign-in

1. Create a Google Cloud web OAuth client. Configure the app's exact origins
   under authorized JavaScript origins, and add the callback URI shown by the
   Supabase Google provider settings under authorized redirect URIs.
2. Enable Google in Supabase Auth and enter the Google client ID and secret in
   the Supabase dashboard. Keep the client secret out of this application and
   its browser environment.
3. Use only the `openid`, `email`, and `profile` scopes required for sign-in.
4. Keep the app's canonical origin and `/auth/callback` destinations in the
   Supabase Site URL and redirect allowlist. The app always returns successful
   Google authentication to `/account`.

Supabase Auth automatically links identities with matching email addresses.
The app does not implement manual account linking or merge application data.
Test matching verified emails and unconfirmed-email cases in an isolated
Supabase project before enabling this provider for production; the behavior is
provider-managed and is not asserted as secure without that testing.

MFA, profiles, and database policies are not enabled or implemented in this
phase. No application database tables are created.

### Private SQL workspace

`private-sql/` is intentionally ignored by Git. Keep future profile,
widget-layout, and RLS snippets there for manual review and pasting into the
Supabase SQL Editor. Do not treat these snippets as migrations.

## Tests

Run unit tests with `npm test`. Browser tests use `npm run test:e2e`; a verified
test account and a dedicated Supabase test project with Turnstile configured
are required for provider-backed flows. Set `PLAYWRIGHT_AUTH_EMAIL` and
`PLAYWRIGHT_AUTH_PASSWORD` only in the local test environment. Do not use
production credentials for browser tests.

## Production build

Run `npm run typecheck` and `npm run build` from the repository root. In
Vercel, set the project root directory to `.` and configure the two public
Supabase environment variables for the appropriate deployment environments.
