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

The Supabase browser and server clients are prepared, but authentication flows
and database policies have not been implemented yet.

## Production build

Run `npm run typecheck` and `npm run build` from the repository root. In
Vercel, set the project root directory to `.` and configure the two public
Supabase environment variables for the appropriate deployment environments.
