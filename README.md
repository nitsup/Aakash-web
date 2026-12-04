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
enabled in the Supabase dashboard. Supabase client-side CAPTCHA protection must
also be enabled with Cloudflare Turnstile before the auth forms can be used.

## Authentication configuration

Set these variables in `.env.local` for local development and in the matching
Vercel environments. `NEXT_PUBLIC_SITE_URL` is a public, non-secret canonical
origin (for example, `http://localhost:3000` locally and the HTTPS production
origin in production). `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is the Cloudflare
public site key. Do not put the Turnstile secret or a Supabase service-role key
in the app.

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
verification. `/auth/callback` also supports PKCE code exchange. Google OAuth,
phone OTP, MFA, profiles, and database policies are not enabled or implemented
in this phase. No application database tables are created.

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
