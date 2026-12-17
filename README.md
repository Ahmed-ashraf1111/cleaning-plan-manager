# Cleaning Plan Manager

A cleaning verification system for hotels and facilities. Staff scan a QR code in each room to prove a cleaning happened, and admins track everything from a web dashboard.

The project has three parts:

| Folder      | What it is                  | Stack                             |
| ----------- | --------------------------- | --------------------------------- |
| `backend`   | REST API                    | Fastify, TypeScript, Supabase     |
| `mobile`    | Staff app (iOS and Android) | Expo, React Native, TypeScript    |
| `dashboard` | Admin web app               | React, Vite, TypeScript, Tailwind |

## Videos

- Walkthrough (English, 4-5 min): TODO_ADD_LINK
- Strength Showcase (2-3 min): TODO_ADD_LINK

## Features

**Mobile (staff)**

- Login, register and forgot password, JWT kept in SecureStore with auto logout
- Today's rooms with search, floor and status filters, pull to refresh, skeletons and empty state
- QR scan with expo-camera (a cleaning only counts after a scan), optional checklist, photo and confirmation screen
- Offline scan buffer: scans are stored locally with a UUID and timestamp, shown as "pending sync", and synced automatically without duplicates
- Bottom tabs: Rooms, Scan, History, Profile

**Dashboard (admin only)**

- Supabase Auth login
- KPIs: cleanings today, overdue, staff on duty
- Rooms and schedules: create and edit, generate and print QR codes, assign staff
- Proof trail: filter by room, staff and period, photo preview, export to PDF and CSV
- Responsive layout, skeletons, toasts, dark and light mode

**Backend**

- Supabase Auth, role based access (staff and admin), validation with zod
- Rate limiting, helmet, CORS
- Private storage bucket for photos, served with signed URLs
- Audit log with a verify endpoint
- Times use the Africa/Cairo timezone and the week starts on Saturday

## Getting started

Requirements: Node.js 24, npm, a Supabase project, and the Expo Go app for the mobile app.

Each folder has its own `.env.example`. Copy it to `.env` and fill in the values. Never commit `.env` files.

### 1. Backend

```
cd backend
npm install
copy .env.example .env
npm run seed
npm run dev
```

The API runs on http://localhost:3000. `npm run seed` is safe to run more than once. It creates the demo accounts, 10 rooms and sample data.

Optional end to end check (the server must be running):

```
node scripts/smoke-test.mjs
```

### 2. Dashboard

```
cd dashboard
npm install
copy .env.example .env
npm run dev
```

Open http://localhost:5173.

### 3. Mobile

```
cd mobile
npm install
copy .env.example .env
npx expo start
```

Set `EXPO_PUBLIC_API_URL` to the LAN IP of your computer, for example `http://192.168.x.x:3000`. The phone and the computer must be on the same network. Scan the Expo QR code with Expo Go.

## Demo accounts

| Role  | Email             | Password    |
| ----- | ----------------- | ----------- |
| Staff | staff@example.com | Staff@12345 |
| Admin | admin@example.com | Admin@12345 |

The dashboard accepts admin accounts only.

## Main API endpoints

- `POST /auth/login`, `POST /auth/register`, `POST /auth/forgot-password`, `GET /auth/me`
- `GET /rooms/my` (staff), `GET /rooms` and `POST /rooms` (admin)
- `POST /rooms/:id/schedules`, `PATCH /schedules/:id`
- `POST /scans`, `POST /scans/sync`, `POST /scans/:id/photo`
- `GET /scans/my`, `GET /scans` (admin)
- `GET /reports/kpis`, `GET /reports/overdue`, `GET /reports/proof?format=pdf|csv`
- `GET /audit/verify`

## Security notes

- Service role key is used only by the backend and is never sent to a client
- Mobile and dashboard use the publishable key only
- Admin routes are protected on the server, not only in the UI
- Photos are stored in a private bucket
