# Ledgerly V1 — Architecture & Setup Guide

**Tagline:** Your money. Your data. Your control.

## Tech Stack
- **React Native + Expo SDK 58** (React 19.3, RN 0.88, TypeScript 6 strict mode)
- **Expo Router** (file-based navigation with all 26 screens under `src/app/`)
- **Expo SQLite** (account-isolated local database per UID, 14 tables, versioned migrations, exclusive atomic transactions)
- **Expo SecureStore & Expo Local Authentication** (session persistence and biometric lock)
- **Expo Crypto (native AES-256-GCM)** (encrypted manual backup & restore with portable recovery password)
- **Zustand** (lightweight UI state), **Zod v4** (validation), **date-fns** (period calculations), **react-native-svg** (interactive charts)
- **Expo Print / FileSystem / Sharing** (local CSV & PDF financial statements)
- **Jest + ts-jest** (automated unit tests for accounting, formatting, gamification, and validation)

## Running Locally
```bash
cd Ledgerly
npm install
npm run typecheck
npm test
npx expo start
```

> Note: Native modules such as `expo-sqlite`, `expo-local-authentication`, `expo-crypto` AES-GCM, and notifications work best on an **Android Emulator / Expo development build** (`npx expo run:android`).

## Screen Map (26 Screens)
| # | Screen | Route |
|---|--------|-------|
| 01 | Splash & initialization | `src/app/index.tsx` |
| 02 | Welcome & authentication | `src/app/(auth)/welcome.tsx` |
| 03 | Personal onboarding | `src/app/(onboarding)/profile.tsx` |
| 04 | Initial account setup | `src/app/(onboarding)/accounts.tsx` |
| 05 | Home dashboard | `src/app/(tabs)/home.tsx` |
| 06 | Monthly ledger | `src/app/(tabs)/ledger.tsx` |
| 07 | Add transaction composer | `src/app/transaction/add.tsx` |
| 08 | Transaction details & editing | `src/app/transaction/[id].tsx` |
| 09 | Category management | `src/app/categories/index.tsx` |
| 10 | Accounts overview | `src/app/accounts/index.tsx` |
| 11 | Account details | `src/app/accounts/[id].tsx` |
| 12 | Add / edit account | `src/app/accounts/edit.tsx` |
| 13 | Monthly analytics | `src/app/(tabs)/insights.tsx` |
| 14 | Annual analytics | `src/app/analytics/annual.tsx` |
| 15 | Category insights | `src/app/analytics/category/[id].tsx` |
| 16 | Budgets overview | `src/app/budgets/index.tsx` |
| 17 | Create / edit budget | `src/app/budgets/edit.tsx` |
| 18 | Ledgerly Journey | `src/app/(tabs)/journey.tsx` |
| 19 | Mission details | `src/app/journey/mission/[id].tsx` |
| 20 | Achievement gallery | `src/app/journey/achievements.tsx` |
| 21 | Financial Wrapped recap | `src/app/journey/wrapped.tsx` |
| 22 | Settings | `src/app/settings/index.tsx` |
| 23 | Security & privacy | `src/app/settings/security.tsx` |
| 24 | Backup & restore | `src/app/settings/backup.tsx` |
| 25 | Reports & export | `src/app/settings/export.tsx` |
| 26 | Profile & account management | `src/app/settings/profile.tsx` |

## Wiring External Credentials Later
Ledgerly works fully offline out of the box with isolated local profiles and real AES-256-GCM encrypted file backup/restore. No fake Google auth or simulated Drive uploads exist.

To enable live Google Sign-In & optional Google Drive backup (`drive.appdata` scope only):
1. Create a Firebase project and enable Google Sign-In in Firebase Authentication.
2. Add your Android/iOS OAuth client IDs and `google-services.json` (in a custom dev build using `@react-native-google-signin/google-signin` and `@react-native-firebase/auth`).
3. Set environment variables (e.g. in `.env`):
   ```env
   EXPO_PUBLIC_FIREBASE_API_KEY=...
   EXPO_PUBLIC_FIREBASE_PROJECT_ID=...
   EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=...
   EXPO_PUBLIC_GOOGLE_DRIVE_CLIENT_ID=...
   ```
4. Request scope strictly limited to `https://www.googleapis.com/auth/drive.appdata` inside `src/services/google-drive/driveBackupService.ts`.
5. For SQLCipher at-rest database file encryption, enable `useSQLCipher: true` on the `expo-sqlite` config plugin in a custom native dev build (`app.json`) and generate/store the DB key in `expo-secure-store`.
