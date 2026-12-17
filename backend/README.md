# Cleaning Plan Manager - Backend API

REST API for the Cleaning Plan Manager. It handles authentication, rooms and schedules, QR scans (including offline sync), photo uploads, reports and exports.

## Stack

Fastify 5, TypeScript, Supabase (Postgres, Auth, Storage), zod, pdfkit, @fastify/jwt, helmet, rate limit and CORS.

## Setup

```
npm install
copy .env.example .env
npm run seed
npm run dev
```

The API runs on http://localhost:3000.

The server listens on all network interfaces, so the mobile app can reach it from the same Wi-Fi. On Windows, allow inbound TCP on port 3000 if the phone cannot connect (run in an Administrator command prompt):

netsh advfirewall firewall add rule name="Cleaning backend 3000" dir=in action=allow protocol=TCP localport=3000 profile=any

## Environment variables

| Variable                   | Description                                                     |
| -------------------------- | --------------------------------------------------------------- |
| `PORT`                     | Server port, default 3000                                       |
| `SUPABASE_URL`             | Your Supabase project URL                                       |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key                                        |
| `SUPABASE_SECRET_KEY`      | Supabase secret (service role) key. Server only, never share it |

The variables are validated with zod at startup, and the server exits with a clear message if one is missing.

## Scripts

| Command                       | What it does                                                               |
| ----------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`                 | Start with auto reload (tsx watch)                                         |
| `npm run build`               | Compile TypeScript to `dist`                                               |
| `npm start`                   | Run the compiled server                                                    |
| `npm run seed`                | Create demo accounts, 10 rooms and sample data. Safe to run more than once |
| `node scripts/smoke-test.mjs` | End to end check of the API (server must be running)                       |

## Endpoints

Errors always use the shape `{ statusCode, error, message }`.

| Method | Path                    | Access | Description                                    |
| ------ | ----------------------- | ------ | ---------------------------------------------- |
| POST   | `/auth/register`        | public | Create a staff account                         |
| POST   | `/auth/login`           | public | Returns access token, refresh token and expiry |
| POST   | `/auth/forgot-password` | public | Send a reset email                             |
| GET    | `/auth/me`              | user   | Current user                                   |
| GET    | `/rooms/my`             | staff  | Today's rooms with status                      |
| GET    | `/rooms`                | admin  | All rooms with QR token and schedules          |
| POST   | `/rooms`                | admin  | Create a room                                  |
| PATCH  | `/rooms/:id`            | admin  | Edit, disable or regenerate QR                 |
| POST   | `/rooms/:id/schedules`  | admin  | Add a schedule                                 |
| PATCH  | `/schedules/:id`        | admin  | Edit a schedule                                |
| POST   | `/scans`                | user   | Record a scan                                  |
| POST   | `/scans/sync`           | user   | Sync a batch of offline scans                  |
| POST   | `/scans/:id/photo`      | user   | Upload a photo (under 5 MB)                    |
| GET    | `/scans/my`             | user   | Own scan history, paginated                    |
| GET    | `/scans`                | admin  | All scans with filters and pagination          |
| GET    | `/staff`                | admin  | Staff list                                     |
| GET    | `/reports/kpis`         | admin  | Dashboard KPIs                                 |
| GET    | `/reports/overdue`      | admin  | Overdue and missed cleanings                   |
| GET    | `/reports/proof`        | admin  | Export proof trail as PDF or CSV               |
| GET    | `/audit/verify`         | admin  | Verify the audit log chain                     |

## Code structure

```
src/
  server.ts          app setup, plugins, route registration
  seed.ts            demo data
  lib/
    config.ts        env validation
    supabase.ts      Supabase clients
    errors.ts        error helpers
    schedule.ts      time window and timezone logic
    audit.ts         audit log
  plugins/auth.ts    JWT auth, requireAuth and requireAdmin
  routes/            auth, rooms, scans, reports, dashboard
```

## Technical decisions

- Idempotent scans: every scan has a client generated UUID, so a retried sync never creates a duplicate.
- Authorization is enforced on the server with `requireAdmin`, not only in the UI.
- The secret key stays on the server. Clients only use the publishable key.
- Photos go to a private storage bucket and are returned as signed URLs.
- Audit log entries are chained with a hash so tampering can be detected.
- Schedules use the Africa/Cairo timezone and the week starts on Saturday.
- Offline scans keep their original scan time (`scanned_at`) and also store when they were synced (`synced_at`), and both appear in the PDF and CSV exports.
- Exports are limited to 1000 rows per request.
