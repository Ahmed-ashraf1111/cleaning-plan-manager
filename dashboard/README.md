# Cleaning Plan Manager - Admin Dashboard

Admin web app for the Cleaning Plan Manager. Admins manage rooms and schedules, print QR codes, watch scans arrive live, and review the proof trail of every cleaning.

## Stack

React 19, Vite, TypeScript, Tailwind CSS 4, React Router, Supabase Auth and Realtime, lucide-react, qrcode.react.

## Setup

```
npm install
copy .env.example .env
npm run dev
```

Open http://localhost:5173. The backend must be running (see the backend folder).

The live activity feed needs the `scans` table to be part of the `supabase_realtime` publication in your Supabase project.

## Environment variables

| Variable                 | Description                                                      |
| ------------------------ | ---------------------------------------------------------------- |
| `VITE_API_URL`           | Base URL of the backend API, for example `http://localhost:3000` |
| `VITE_SUPABASE_URL`      | Your Supabase project URL                                        |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable key (starts with `sb_publishable_`)         |

Only the publishable key is used here. Never put the secret key in this app.

## Scripts

| Command           | What it does                        |
| ----------------- | ----------------------------------- |
| `npm run dev`     | Start the dev server                |
| `npm run build`   | Type check and build for production |
| `npm run preview` | Preview the production build        |
| `npm run lint`    | Run oxlint                          |

## Pages

- **Login**: Supabase Auth. Only admin accounts can sign in.
- **Dashboard**: KPIs (cleanings today, overdue, staff on duty, active rooms), overdue rooms, missed cleanings of the last 7 days, and a live activity feed.
- **Rooms and Schedules**: create and edit rooms, assign staff and time windows, enable or disable rooms, show and print the QR code, generate a new QR.
- **Proof Trail**: filter by room, staff and date range, photo preview, pagination, export to PDF and CSV.

## Live activity feed

New scans appear on their own, without a refresh. The dashboard subscribes to Supabase Realtime on the `scans` table, so a scan made on the phone shows up in the feed within a moment.

## Code structure

```
src/
  main.tsx          app entry, router and auth provider
  App.tsx           routes and route guards
  context/auth.tsx  auth state (signIn, signOut, admin check)
  lib/api.ts        fetch wrapper with typed errors
  lib/supabase.ts   Supabase client
  components/       Layout with sidebar and theme toggle, LiveFeed
  pages/            Login, Dashboard, Rooms, Proof
```

## Technical decisions

- The dashboard talks to the backend API for data, so all authorization rules live on the server. Realtime is used only to show that something new happened.
- Admin only access is checked at login and again by the backend on every request.
- Dark and light mode use Tailwind's class strategy and the choice is saved in localStorage.
- No UI library: the interface is plain Tailwind plus small CSS animations.
