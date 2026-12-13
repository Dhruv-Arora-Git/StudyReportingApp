# Study League — Collaborative Study Tracking & Competition Platform

A production-ready private study group tracking, accountability, gamification, and live leaderboard web application built with **React + TypeScript + Vite + Tailwind CSS** and **Supabase** (PostgreSQL, Auth, Row Level Security, Database RPCs, and Edge Functions).

---

## Core Architecture & Highlights

- **Timezone Discipline (`Asia/Kolkata`)**: All daily totals, streaks, Mon–Sun weekly windows, monthly Consistency King evaluations, and missed-report penalties operate in Indian Standard Time (`Asia/Kolkata`).
- **Server-Side Integrity**:
  - **SPARKS** rewards, recalculations on report edit/delete, streak milestones, missed-report penalties (`-20 SPARKS`), and all 18 achievement badges are computed atomically inside PostgreSQL `SECURITY DEFINER` triggers & functions.
  - **Historical Target Preservation**: `target_history` stores dated daily study targets so changing a target never alters past completion percentages or streaks.
  - **Strict Privacy & RLS**: `profiles.email` is never exposed to other students. Public profiles and leaderboards use gated RPCs/views restricted to approved, active cohort members.
- **Automated Daily Accountability**: A Supabase Edge Function (`daily-accountability`) triggered daily at `00:05 IST` (`18:35 UTC`) evaluates yesterday's missed reports server-side without relying on any student's browser.

---

## 1. Local Project Setup

### Prerequisites
- Node.js 20+ and npm 10+
- A free [Supabase](https://supabase.com) project
- A GitHub repository (for free GitHub Pages hosting and scheduled daily cron)

### Install & Run Locally

```bash
git clone <your-repo-url>
cd StudyReportingApp
npm install
cp .env.example .env
```

Edit `.env` with your Supabase project credentials (see Section 3 below), then run:

```bash
npm run dev
```

Run tests, lint, and production build checks:

```bash
npm test
npm run lint
npm run build
```

---

## 2. Supabase Project Setup & SQL Migrations

1. Create a new project in the [Supabase Dashboard](https://supabase.com/dashboard).
2. In **Authentication → Providers → Email**, ensure Email/Password sign-up is enabled.
3. In **Authentication → URL Configuration**:
   - Set **Site URL** to your GitHub Pages URL (e.g. `https://<username>.github.io/<repo-name>/`) or `http://localhost:5173/` for local development.
   - Add Redirect URLs for password reset:
     - `http://localhost:5173/reset-password`
     - `https://<username>.github.io/<repo-name>/reset-password`
4. Open **SQL Editor** in Supabase and run the four migration files **in exact order**:
   1. `supabase/migrations/001_schema.sql`
   2. `supabase/migrations/002_rls_and_auth.sql`
   3. `supabase/migrations/003_gamification_and_leaderboard.sql`
   4. `supabase/migrations/004_admin_rpcs.sql`
5. (Optional Realtime): In **Database → Publications → `supabase_realtime`**, enable realtime broadcasts for `study_reports`, `sick_days`, and `profiles` so open leaderboards update instantly when any student logs a session.

---

## 3. Environment Variables

Create `.env` locally (never commit `.env` to git; it is gitignored):

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
VITE_BASE_PATH=/StudyReportingApp/
```

- **Never** place `SUPABASE_SERVICE_ROLE_KEY` in frontend code or `VITE_*` variables.
- For local dev (`npm run dev`), `vite.config.ts` automatically uses `/` unless `VITE_BASE_PATH` is explicitly set. For GitHub Pages production builds, `.github/workflows/deploy.yml` sets `VITE_BASE_PATH=/<repository-name>/`.

---

## 4. Initial Admin Creation (Zero Hardcoded Credentials)

1. Start the app locally or open your deployed URL and register the administrator's account via `/register`.
   - If email confirmation is enabled in Supabase, confirm the email link first.
2. Open **Supabase Dashboard → SQL Editor** and run `supabase/scripts/bootstrap-admin.sql` after replacing the email address:

```sql
SELECT public.promote_initial_admin('your-admin-email@example.com');
```

`promote_initial_admin()` is revoked from `anon` and `authenticated` roles and **only succeeds when zero admins exist** in the database. Additional admins can be promoted later from the Admin Dashboard.

---

## 5. Adding & Approving Students

1. Share the app URL with your ~10 cohort members.
2. Each student registers at `/register` with:
   - Full name, email, password
   - Preparation category (`Full-time Preparation` or `Job + Preparation`)
   - Daily study target (supports decimals, e.g. `8.5`)
   - Target examination (e.g. `GATE`, `AAI ATC`, `SSC CGL`, `UPSC`)
3. New accounts start in **`PENDING`** status and cannot view the leaderboard or submit reports.
4. Sign in as Admin, open **Admin → Users & Approvals**, and click **Approve** (or **Reject**).

---

## 6. Automated Daily Missed-Report Evaluation (Server-Side)

Missed-report penalties (`-20 SPARKS` by default) and monthly `CONSISTENCY KING` awards run server-side at **00:05 IST**:

1. Install the Supabase CLI and deploy the Edge Function:
   ```bash
   supabase functions deploy daily-accountability --no-verify-jwt
   ```
2. Set the secret token on your Supabase project:
   ```bash
   supabase secrets set CRON_SECRET="replace-with-long-random-secret"
   ```
3. In your GitHub repository **Settings → Secrets and variables → Actions**, add:
   - `SUPABASE_ACCOUNTABILITY_URL`: `https://<project-ref>.supabase.co/functions/v1/daily-accountability`
   - `CRON_SECRET`: the exact same random secret set above.

The workflow `.github/workflows/daily-accountability.yml` runs automatically every night at `18:35 UTC` (`00:05 IST`) and can also be triggered manually via **Actions → Daily Missed-Report Accountability → Run workflow**.

---

## 7. GitHub Pages Deployment

1. Push this repository to GitHub (`main` branch).
2. In **Repository Settings → Pages**, set **Source** to **GitHub Actions**.
3. In **Repository Settings → Secrets and variables → Actions**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Push to `main` (or trigger **Actions → Deploy Study League to GitHub Pages**). The workflow runs tests, builds the Vite bundle with `public/404.html` SPA routing, and publishes to GitHub Pages.

---

## 8. Development Seed Data (Non-Production Only)

Development seed data is strictly separated in `supabase/scripts/seed-dev.sql`. **Do not run it in production.** After registering and approving 2–4 local test accounts, you can run `seed-dev.sql` in SQL Editor to populate 7 days of sample sessions for previewing charts, streaks, and badges.

---

## 9. Database Backups & CSV Exports

- **CSV Exports (In-App)**: Admins can export the **Leaderboard CSV** and **All Study Reports CSV** anytime from **Admin → Cohort Operations**.
- **PostgreSQL Backups**: Use Supabase Dashboard automated backups or `pg_dump` against your Supabase direct connection string for full relational backups (`profiles`, `study_reports`, `sick_days`, `sparks_transactions`, `target_history`, `user_achievements`, `admin_audit_logs`).
