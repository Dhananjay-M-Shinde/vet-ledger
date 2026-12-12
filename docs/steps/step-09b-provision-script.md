# Step 9b: Vet Account Provisioning Script

**Date:** 2026-12-13  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Section 5) & [docs/steps/step-08-supabase-setup.md](step-08-supabase-setup.md)

## 1. What Was Done

- **[supabase/schema.sql](../../supabase/schema.sql):** Extracted the exact Supabase Postgres DDL (`vets`, `owners`, `visits`, `payments`, indexes, and RLS policies) into a standalone `.sql` file.
- **[scripts/provision-vets.mjs](../../scripts/provision-vets.mjs):** Created a Node script using `@supabase/supabase-js` Admin API (`supabase.auth.admin`) to:
  1. Load `EXPO_PUBLIC_SUPABASE_URL` (from `.env` / `.env.local`) and `SUPABASE_SECRET_KEY` (from PowerShell env or `.env.admin`).
  2. Verify `public.vets` exists before proceeding.
  3. Create the 3 provisioned Auth users (`satyajeet@vetledger.app`, `dhananjay@vetledger.app`, `sagar@vetledger.app`) with `email_confirm: true` (prompting interactively for passwords, or reading `SATYAJEET_PASSWORD` / `DHANANJAY_PASSWORD` / `SAGAR_PASSWORD` from env; supports `--reset-passwords` to update existing passwords).
  4. Upsert `{ id, username, full_name }` into `public.vets` and print the resulting table.
- **[package.json](../../package.json):** Added `"provision-vets": "node scripts/provision-vets.mjs"`.
- **[.gitignore](../../.gitignore):** Added `.env.admin` so admin secret keys are never committed and never prefixed with `EXPO_PUBLIC_`.

## 2. Decisions & Logic Behind Them

- **Why `supabase/schema.sql` is still pasted once in SQL Editor:** `@supabase/supabase-js` Data/Auth REST APIs cannot execute DDL (`CREATE TABLE` / `CREATE POLICY`) directly, whereas once the tables exist, `scripts/provision-vets.mjs` automates creating/confirming all 3 Auth accounts and populating `public.vets` from the project terminal.
- **Why `SUPABASE_SECRET_KEY` uses `.env.admin` or PowerShell `$env:`:** Keeping `SUPABASE_SECRET_KEY` out of `EXPO_PUBLIC_*` and out of Expo's `.env` bundle ensures the secret key is never shipped inside the mobile APK.
- **No passwords stored in code:** Passwords are entered at the prompt when running the script (or passed via temporary environment variables) and never committed to git.

## 3. How To Run

1. If not done yet, paste [supabase/schema.sql](../../supabase/schema.sql) into **Supabase Dashboard → SQL Editor → New query** and run it once.
2. In PowerShell inside `c:\Users\admin\OneDrive\Desktop\vet-ledger`:
   ```powershell
   $env:SUPABASE_SECRET_KEY = "sb_secret_YOUR_KEY_HERE"
   npm run provision-vets
   ```
   *(Enter passwords for Satyajeet, Dhananjay, and Sagar when prompted. Clear `$env:SUPABASE_SECRET_KEY` or close the terminal afterward.)*
