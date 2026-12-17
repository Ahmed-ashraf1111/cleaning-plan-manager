# Cleaning Plan Manager - Mobile App

Staff app for the Cleaning Plan Manager. Staff see today's rooms, scan the room QR code to prove a cleaning, and everything keeps working offline.

## Stack

Expo SDK 58, React Native, TypeScript, expo-router, expo-camera, expo-secure-store, expo-notifications, expo-linear-gradient, AsyncStorage, NetInfo.

## Setup

```
npm install
copy .env.example .env
npx expo start
```

Set `EXPO_PUBLIC_API_URL` in `.env` to the LAN IP of your computer, for example `http://192.168.x.x:3000`. The phone and the computer must be on the same Wi-Fi. Open Expo Go and scan the QR code from the terminal. The backend must be running.

### Connection problems on Windows

If the app shows "Offline or server unreachable" while the phone has internet, the Windows firewall may be blocking port 3000. Run this in an Administrator command prompt:

```
netsh advfirewall firewall add rule name="Cleaning backend 3000" dir=in action=allow protocol=TCP localport=3000 profile=any
```

To check the connection, open `http://<your-computer-ip>:3000` in the phone browser. A "Route GET:/ not found" message means the server is reachable.

## Environment variables

| Variable              | Description                                           |
| --------------------- | ----------------------------------------------------- |
| `EXPO_PUBLIC_API_URL` | Base URL of the backend API, reachable from the phone |

## Features

- Login, register and forgot password
- JWT stored in SecureStore, with auto logout when the token expires
- Rooms tab: today's rooms with name, floor, time window and status (due, done, overdue), search, floor and status filters, pull to refresh, skeletons, empty and error states, cached for offline use
- Scan tab: camera QR scan, optional checklist, photo upload, confirmation screen
- Offline scan buffer: every scan gets a UUID and a timestamp and is saved locally. Pending scans show a "pending sync" badge and sync automatically when the app starts or the connection returns, without duplicates (the backend ignores a repeated scan id). The original scan time is kept
- Local notification when a room is overdue (see below)
- History tab: past cleanings with pagination
- Profile tab and logout (with a confirmation)
- UI designed to match the admin dashboard, with a glowing login card and status badges. Light and dark mode follow the phone setting

## Overdue notification

The overdue alert is a local notification created by the app itself when the rooms list loads and a room is overdue. Each room is announced once per day.

Known limits:

- It is not a remote push notification. Remote push needs a development build instead of Expo Go, so it was left out on purpose.
- The alert only appears while the app is running and loads the rooms list. It does not wake the phone when the app is closed.

## Code structure

```
src/
  app/
    _layout.tsx         root layout, auth redirect and auto sync
    login.tsx, register.tsx, forgot-password.tsx
    (tabs)/             rooms, scan, history, profile
  components/
    ui.tsx              shared UI pieces
    GlowCard.tsx        animated glowing card for the login screen
  context/auth.tsx      auth state and token handling
  lib/api.ts            API client with timeout
  lib/queue.ts          offline scan queue and sync
  lib/notify.ts         local overdue notification
  lib/theme.ts          colors for light and dark mode
  lib/types.ts          shared types
```

## Technical decisions

- Offline first: scans are written to local storage before any network call, so nothing is lost without internet.
- Idempotent sync: each scan has a client generated UUID, so retrying a sync can never create a duplicate.
- Tokens live in SecureStore, not AsyncStorage.
- Rooms are cached locally so the list still opens in airplane mode.
- Local notifications instead of remote push, because remote push does not work in Expo Go.

## Demo account

staff@example.com / Staff@12345
