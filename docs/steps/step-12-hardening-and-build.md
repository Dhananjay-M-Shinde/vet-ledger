# Step 12: Hardening, Acceptance Tests, and Production Build Prep

**Date:** 2026-12-13  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 9 & 10) & [docs/PROMPTS.md](../PROMPTS.md) (Step 12)

## 1. What Was Done

- **[__tests__/acceptance.test.ts](../../__tests__/acceptance.test.ts):** Implemented automated coverage for all 8 acceptance tests from `SPEC.md` Section 9 plus 3 sync hardening scenarios:
  - **AT1–AT7:** Offline 3 visits with partial payments, reconnect sync (`remainingCount === 0`), exact payoff & over-payment rejection, mobile-based owner reuse, visit fee edit recalculating pending everywhere, soft-delete removal & deletion sync, and uninstall/reinstall restore matching original `getReport` and `listPendingByOwner` totals.
  - **AT8:** Integer-paise precision across `0.1 + 0.2`, decimal fees, and 100 consecutive Rs 1.05 payments with zero float rounding drift.
  - **Hardening — 600 rows (500+ rows):** Created 200 owners + 200 visits + 200 payments offline, synced in 150-row batches (`owners` → `visits` → `payments`), restored with `pageSize: 120` into an empty SQLite database, and verified identical `getReport` and `listPendingByOwner` totals.
  - **Hardening — Long offline period:** Simulated 30 days offline with creates, payments, fee edits, soft-deleted payments, and soft-deleted visits across repeated failed sync attempts, then verified clean recovery and restore on reconnect.
  - **Hardening — Interrupted uploads:** Simulated failure on batch 2 of `visits` (after 150 owners and first 100 visits succeeded) and verified already-uploaded batches stayed synced while resume uploaded only the remaining 200 rows (`50` visits + `150` payments) with zero duplicates.
- **[eas.json](../../eas.json):** Configured `preview` with `"android": { "buildType": "apk" }` so you can test a standalone release-mode `.apk` directly on a phone, alongside `production` (`autoIncrement: true`, Google Play `.aab`).

## 2. Decisions & Logic Behind Them

- **Testing 500+ rows and mid-upload interrupts against real SQLite:** Running against `sql.js` with the real Drizzle `.sql` migration verifies SQLite parameter-limit chunking (`50` rows/chunk in `restoreBackupData`) and per-batch `markRowsSynced` progress under real foreign-key constraints.
- **EAS Environment Variables requirement:** `.env` is gitignored so secrets/keys are never committed, which also means EAS Build in the cloud will not bundle `.env` unless you register `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in EAS Environment Variables (`preview` and `production`).

## 3. Production Build Commands (EAS)

1. **Set Supabase env vars in EAS** (required once for `preview` and `production` cloud builds):
   ```powershell
   eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR_PROJECT_REF.supabase.co" --environment preview --visibility plaintext
   eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "YOUR_PUBLISHABLE_KEY" --environment preview --visibility plaintext

   eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR_PROJECT_REF.supabase.co" --environment production --visibility plaintext
   eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "YOUR_PUBLISHABLE_KEY" --environment production --visibility plaintext
   ```
2. **Build a standalone release `.apk` to test directly on your phones (`preview`):**
   ```powershell
   eas build --profile preview --platform android
   ```
3. **Build the Google Play `.aab` bundle (`production`):**
   ```powershell
   eas build --profile production --platform android
   ```

## 4. What To Do Next

When ready, move on to **Step 13** (Google Play internal testing release checklist: app signing, privacy policy, data safety form, and tester setup).
