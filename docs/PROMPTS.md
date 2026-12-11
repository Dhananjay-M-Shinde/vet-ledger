# Vibe-Coding Prompt Pack - Vet Visit Ledger

Use these in order. Give your AI tool SPEC.md as context for every prompt. Finish and manually test each step before moving to the next.

## Step 0: Rules for the AI (put these in your project rules file)
"Follow SPEC.md exactly. Use TypeScript strict mode. Store all money as integer paise. Compute pending, never store it. Use UUIDs for ids and soft deletes. Local SQLite is the source of truth; never block UI on the network. Pin Expo SDK versions and do not add libraries I did not ask for. Keep each change small and explain what files you changed."

## Step 1: Project setup
"Create a new Expo project with TypeScript and Expo Router. Add expo-sqlite, drizzle-orm, drizzle-kit, react-native-paper, react-hook-form, zod, and expo-dev-client. Set up the folder structure: app/ (screens), db/ (schema, migrations, queries), lib/ (money, dates, sync), components/. Show me the commands to run a development build on my Android phone with EAS."

## Step 2: Database layer
"Implement the Drizzle SQLite schema for owners, visits and payments exactly as in SPEC.md section 4, with migrations that run on app start. Write typed query functions: createVisit (creating owner if mobile is new, and a payment row if received > 0, all in one transaction), addPayment (reject if amount exceeds pending), getVisitWithTotals, listPendingByOwner, getReport(range), searchVisits. Write unit tests for the money rules."

## Step 3: Money and date helpers
"Create lib/money.ts with rupeesToPaise, paiseToRupees and formatINR (Indian grouping, e.g. Rs 1,25,000), and lib/dates.ts for YYYY-MM-DD in IST. Add tests including edge cases like 0.1 + 0.2 and large amounts."

## Step 4: Add Visit screen
"Build the Add Visit screen per SPEC.md section 7 using React Hook Form + Zod and React Native Paper. Include owner autocomplete (fills mobile and village), live Remaining field, numeric keypads, and the validation rules. Save through createVisit."

## Step 5: Home, Visit Detail, Add Payment
"Build the Home screen (pending card, today's summary, Add Visit button) and the Visit Detail screen with payments list and an Add payment dialog. Make sure totals update immediately after saving."

## Step 6: Pending list and Owner Ledger
"Build the Pending screen grouped by owner with a Call button using Linking to open the dialer, and the Owner Ledger screen. Sort by highest pending first."

## Step 7: Reports and Search
"Build the Reports screen (Today, This week, This month, Custom range) showing Billed, Collected, Pending and the list of visits, and the Search screen from SPEC.md. Verify the report numbers against the unit tests."

## Step 8: Supabase setup (you do this part manually)
"Give me step-by-step instructions to create a Supabase project, enable Google auth, create the three tables and RLS policies from SPEC.md section 5, and add the Supabase URL and anon key to the Expo app through environment variables."

## Step 9: Google login
"Add Google Sign-In through Supabase Auth in the Expo development build. Add a Settings screen with sign in/out, and a banner on Home when not signed in. The app must still work fully while signed out."

## Step 10: Backup (push)
"Implement lib/sync push exactly as in SPEC.md section 6: find rows where synced_at is null or updated_at > synced_at, upsert in the order owners, visits, payments, only overwrite if updated_at is newer, set synced_at on success, retry with backoff. Trigger on app start, foreground, after save, and network regain. Add the backup status chip on Home and 'Back up now' in Settings."

## Step 11: Restore (pull)
"Implement restore: after first login, if the local database is empty, download all of the vet's rows (including soft-deleted) and insert them locally with a progress screen. Never overwrite a non-empty local database."

## Step 12: Hardening and tests
"Run through the acceptance tests in SPEC.md section 9 and fix any failures. Add a test for sync with 500+ rows, a long offline period, and interrupted uploads. Then prepare a production build with EAS."

## Step 13: Release
"Give me a checklist for a Google Play internal testing release: app signing, privacy policy (we store names and phone numbers), data safety form, and tester setup."

## Tips
- Commit after every step so you can roll back AI mistakes.
- If the AI changes the schema, make it write a migration and update SPEC.md.
- Test on a real phone in airplane mode from Step 4 onward.
