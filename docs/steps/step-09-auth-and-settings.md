# Step 9: Supabase Login, Settings Screen, and Home Sign-In Banner

**Date:** 2026-12-13  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 5, 6, 7) & [docs/PROMPTS.md](../PROMPTS.md) (Step 9)

## 1. What Was Done

- **Installed `@supabase/supabase-js` (`2.120.0`, pinned exact):** Pure-JS Supabase client. Session persistence uses the built-in `expo-sqlite/kv-store` (`Storage`), so no extra storage library or native rebuild was needed.
- **[db/queries.ts](../../db/queries.ts):** Added `hasLocalData()` returning `true` if any row (active or soft-deleted) exists in `owners`, `visits`, or `payments`.
- **[lib/supabase.ts](../../lib/supabase.ts):**
  - Lazily creates the Supabase client from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, returning `null` cleanly if env vars are absent so offline screens never crash.
  - Added `resolveLoginEmail(usernameOrEmail)` mapping `satyajeet` / `dhananjay` / `sagar` (or any valid username) to `<username>@vetledger.app`, plus `getDisplayUsername(email)` and `getBoundVetId` / `setBoundVetId`.
- **[lib/auth.tsx](../../lib/auth.tsx):** Added `AuthProvider` and `useAuth()` managing non-blocking Supabase session state, `AppState` auto-refresh, `signIn`, and `signOut`, plus an account-switch guard preventing signing into a different vet account on a phone that already has another vet's local SQLite rows.
- **[app/settings.tsx](../../app/settings.tsx):** Built the Settings screen with:
  - Quick-select username pills (`Satyajeet`, `Dhananjay`, `Sagar`) that pre-fill the username field only (no hardcoded passwords), `Username or Email` input, `Password` input with `Show`/`Hide` toggle, **Sign In** button, and **Sign Out** confirmation dialog.
  - Cloud Backup summary section (status + last backed up placeholder until Step 10).
  - App version from `expo-constants`.
- **[app/_layout.tsx](../../app/_layout.tsx) & [app/index.tsx](../../app/index.tsx):**
  - Wrapped navigation in `AuthProvider`, registered `settings`, and added a **Settings** button in Home's header.
  - Added the non-blocking **"Not signed in"** banner on Home (tapping opens `/settings`), or **"Signed in as ..."** when authenticated. All offline screens continue working normally while signed out.
- **Unit tests:** Added `hasLocalData` tests in [__tests__/queries.test.ts](../../__tests__/queries.test.ts) and [__tests__/supabase-auth.test.ts](../../__tests__/supabase-auth.test.ts).

## 2. Decisions & Logic Behind Them

- **Using `expo-sqlite/kv-store` for Supabase session storage:** `expo-sqlite` SDK 58 ships an `AsyncStorage`-compatible `SQLiteStorage` out of the box, avoiding adding `@react-native-async-storage/async-storage` or `expo-secure-store` and avoiding an EAS native rebuild.
- **Username-to-email mapping without hardcoded passwords:** Provisioned users (`satyajeet`, `dhananjay`, `sagar`) only tap their name or type their username and enter their password once; Supabase persists the session locally. No passwords are stored in the JS bundle or `.env`.
- **Single-vet local DB guard (`bound_vet_id`):** Because local SQLite does not store `vet_id`, `signIn` checks `bound_vet_id` so a second vet cannot accidentally sign in on a phone with existing local records from a different vet and push them under the wrong `vet_id`.
- **No native rebuild needed:** `@supabase/supabase-js` is pure JS.

## 3. What To Do Next

1. Make sure you have run the SQL from [docs/steps/step-08-supabase-setup.md](step-08-supabase-setup.md) in Supabase, created the 3 users (`satyajeet@vetledger.app`, `dhananjay@vetledger.app`, `sagar@vetledger.app`), populated `public.vets`, and set `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env`.
2. Restart Metro with `--clear` so `.env` changes are picked up:
   ```powershell
   npx expo start --dev-client --clear
   ```
3. On your phone, verify the app works offline while signed out, then open **Settings** and sign in with one of the 3 accounts.
4. When ready, move on to **Step 10** (automated cloud backup push in `lib/sync.ts` + Home backup status chip + **Back up now**).
