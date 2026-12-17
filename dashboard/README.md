# Cleaning Plan Manager - Admin Dashboard

Admin web app for the Cleaning Plan Manager. Admins manage rooms and schedules, print QR codes, and review the proof trail of every cleaning.

## Stack

React 19, Vite, TypeScript, Tailwind CSS 4, React Router, Supabase Auth, lucide-react, qrcode.react.

## Setup

```
npm install
copy .env.example .env
npm run dev
```

Open http://localhost:5173. The backend must be running (see the backend folder).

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
- **Dashboard**: KPIs (cleanings today, overdue, staff on duty, active rooms), overdue rooms and missed cleanings of the last 7 days.
- **Rooms and Schedules**: create and edit rooms, assign staff and time windows, enable or disable rooms, show and print the QR code, generate a new QR.
- **Proof Trail**: filter by room, staff and date range, photo preview, pagination, export to PDF and CSV.

## Code structure

```
src/
  main.tsx          app entry, router and auth provider
  App.tsx           routes and route guards
  context/auth.tsx  auth state (signIn, signOut, admin check)
  lib/api.ts        fetch wrapper with typed errors
  lib/supabase.ts   Supabase client
  components/       Layout with sidebar and theme toggle
  pages/            Login, Dashboard, Rooms, Proof
```

## Technical decisions

- The dashboard talks to the backend API only, so all authorization rules live on the server.
- Admin only access is checked at login and again by the backend on every request.
- Dark and light mode use Tailwind's class strategy and the choice is saved in localStorage.
- No UI library: the interface is plain Tailwind plus small CSS animations.
