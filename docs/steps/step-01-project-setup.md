# Step 1: Project Setup

**Date:** 2026-12-12  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 2, 10) & [docs/PROMPTS.md](../PROMPTS.md) (Step 1)

## 1. Implementation Done

1. **Expo SDK 58 Project Initialization (without overwriting existing docs)**
   - Generated the Expo default TypeScript template in a temporary scratch directory and copied only the needed base files into the repository root so [AGENTS.md](../../AGENTS.md) and `docs/` stayed intact.
   - Created/updated root configuration files:
     - [package.json](../../package.json)
     - [package-lock.json](../../package-lock.json)
     - [app.json](../../app.json)
     - [tsconfig.json](../../tsconfig.json)
     - [.gitignore](../../.gitignore)
     - [.vscode/extensions.json](../../.vscode/extensions.json) and [.vscode/settings.json](../../.vscode/settings.json)
     - `assets/` (app icon, adaptive Android icons, splash icon, favicon)

2. **Installed and Pinned Dependencies**
   - Installed all requested libraries compatible with Expo SDK `58.1.2`:
     - `expo-sqlite` (`58.0.18`)
     - `expo-dev-client` (`58.0.22`)
     - `drizzle-orm` (`0.45.4`)
     - `drizzle-kit` (`0.31.11`, devDependency)
     - `react-native-paper` (`5.15.5`)
     - `react-hook-form` (`7.93.0`)
     - `zod` (`4.6.7`)
   - Pinned every dependency and devDependency in [package.json](../../package.json) to exact versions (removed `~` and `^`).

3. **Folder Structure & Placeholder Screens**
   - `app/`:
     - [app/_layout.tsx](../../app/_layout.tsx) — Root Expo Router `Stack` wrapped in React Native Paper's `PaperProvider`.
     - [app/index.tsx](../../app/index.tsx) — Placeholder Home screen displaying `"Vet Ledger"`.
   - `db/`:
     - [db/schema.ts](../../db/schema.ts) — Stub for Drizzle SQLite tables (`owners`, `visits`, `payments`).
     - [db/migrations/.gitkeep](../../db/migrations/.gitkeep) — Directory for SQLite migrations.
     - [db/queries.ts](../../db/queries.ts) — Stub for typed local database query functions.
   - `lib/`:
     - [lib/money.ts](../../lib/money.ts) — Stub for integer paise math and INR formatting.
     - [lib/dates.ts](../../lib/dates.ts) — Stub for local IST `YYYY-MM-DD` and epoch ms helpers.
     - [lib/sync.ts](../../lib/sync.ts) — Stub for Supabase one-way backup and restore sync.
   - `components/`:
     - [components/.gitkeep](../../components/.gitkeep) — Directory for reusable UI components.

4. **Verification**
   - Ran `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
   - Ran `npx expo install --check`: reported `Dependencies are up to date`.
   - Ran `npx expo config --type introspect`: resolved `sdkVersion: '58.0.0'` with no warnings or errors.

## 2. Logic & Decisions Behind It

- **Temporary-directory bootstrap:** Running `create-expo-app` directly in the workspace would fail or risk overwriting [AGENTS.md](../../AGENTS.md) and `docs/`. Generating in a scratch folder and copying selectively kept project rules and specs intact.
- **Root `app/` instead of `src/app/`:** Expo SDK 58's default template uses `src/app/`, whereas our target architecture places `app/`, `db/`, `lib/`, and `components/` directly at the project root for shallow, predictable paths. `tsconfig.json` maps `@/*` to `./*` to match.
- **Keeping `react-dom` `19.3.0`:** Even though this is an Android-first app, `expo-router` pulls in `@radix-ui` subpackages whose peer dependency requires `react-dom` matching `react` (`19.3.0`). Keeping `react-dom` pinned to `19.3.0` prevents `npm ERESOLVE` conflicts while keeping the dependency tree minimal.
- **Strict version pinning:** Removing `~` and `^` from [package.json](../../package.json) satisfies `AGENTS.md` and `SPEC.md` Section 10 so minor/patch upgrades cannot silently introduce native or JS mismatches between builds.
- **`app.json` Android configuration:** Added `android.package: "com.vetledger.app"` (required by EAS Build to compile an Android `.apk`) and removed `userInterfaceStyle` so `expo config` does not ask for `expo-system-ui` (an unrequested package).
- **Minimal `PaperProvider` + `"Vet Ledger"` placeholder:** Proves Expo Router navigation and React Native Paper theming mount without errors before any database or feature code is written.

## 3. What We Achieve From It

- **Verified, reproducible foundation:** TypeScript strict mode, Expo Router, and all core Phase 1 libraries (`expo-sqlite`, `drizzle-orm`, `react-native-paper`, `react-hook-form`, `zod`, `expo-dev-client`) are wired together and verified against Expo SDK 58.
- **Clear separation of concerns:** Screens (`app/`), persistence (`db/`), pure domain/sync logic (`lib/`), and shared UI (`components/`) are separated from day one, keeping SQLite local-first logic decoupled from UI components.
- **Ready for Android development builds:** With `expo-dev-client` and `android.package` configured, the project is ready to build an installable Android development `.apk` via EAS Build and run the placeholder app on a physical phone.
