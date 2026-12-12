# Step 5: Home Dashboard, Visit Detail, Edit Visit & Add Payment

**Date:** 2026-12-12  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 3, 7, 8, 9) & [docs/PROMPTS.md](../PROMPTS.md) (Step 5)

## 1. What Was Done

- **[db/queries.ts](../../db/queries.ts):**
  - Extracted shared `queryVisitSummaries` helper (using the `visit_paid` CTE) and `findOrCreateActiveOwner` transaction helper.
  - Added `listRecentVisits(limit)` so Home displays recent non-deleted visits with computed `paid` and `pending`.
  - Added `updateVisit(input)` to update visit details and `total_fee` in a transaction, rejecting reductions below already-received active payments and updating `updated_at`.
- **[lib/visitSchema.ts](../../lib/visitSchema.ts):** Added `createVisitFormSchema(minTotalFeePaise)` so Edit Visit enforces `totalFee >= alreadyPaid`.
- **[components/VisitForm.tsx](../../components/VisitForm.tsx):** Extended `VisitForm` to support `mode="edit"` (pre-fills existing visit fields, keeps `totalFee` editable, shows read-only `Already received`, computes live `Remaining`, and saves via `updateVisit`).
- **[components/AddPaymentDialog.tsx](../../components/AddPaymentDialog.tsx):** Built a React Native Paper `Dialog` to record later payments against a visit with `Today`/`Yesterday` date pills, numeric keypad amount input, `"Pay full"` quick-fill button, optional note, strict `0 < amount <= pending` validation, and `addPayment` persistence.
- **[app/visit/[id].tsx](../../app/visit/[id].tsx):** Built the Visit Detail screen showing Total / Received / Remaining summary, full visit details, payments list with **+ Add payment** button and per-payment **Remove** confirmation dialog (`softDeletePayment`), **Edit Visit** navigation, and **Delete Visit** confirmation dialog (`softDeleteVisit`).
- **[app/visit/edit/[id].tsx](../../app/visit/edit/[id].tsx):** Built the Edit Visit route rendering `<VisitForm mode="edit" />`.
- **[app/index.tsx](../../app/index.tsx):** Replaced the placeholder Home screen with the live Home dashboard:
  - Total Pending (All Owners) card in warning amber or calm green.
  - Today's summary card (`Visits`, `Billed`, `Collected`) using IST `todayIST()`.
  - Prominent **+ Add Visit** button and **Pending / Reports / Search** quick links (with Step 6/7 notices until those screens are built).
  - **Recent Visits** list linking directly to `/visit/[id]`.
  - `useFocusEffect` refresh so totals update immediately after adding, editing, paying, or deleting visits.
- **[app/_layout.tsx](../../app/_layout.tsx):** Registered `visit/[id]` and `visit/edit/[id]` routes in the root `Stack`.
- **Unit tests:** Added tests for `updateVisit`, `listRecentVisits`, and `createVisitFormSchema` in [__tests__/queries.test.ts](../../__tests__/queries.test.ts) and [__tests__/visit-schema.test.ts](../../__tests__/visit-schema.test.ts).

## 2. Decisions & Logic Behind Them

- **Showing Recent Visits on Home in Step 5:** Pending (Step 6) and Search (Step 7) are not built yet, so listing recent visits on Home makes Visit Detail, Add Payment, Edit Visit, and Soft Delete immediately reachable and testable on the phone.
- **`useFocusEffect` for instant updates:** Because SQLite is synchronous and local, reloading Home and Visit Detail on focus via `useFocusEffect` guarantees pending balances, today's collected/billed totals, and payment lists update immediately without network lag or stale state.
- **Preventing `totalFee < alreadyPaid` in Edit mode:** Allowing a visit's fee to drop below its already-recorded payments would produce negative pending balances. Enforcing `totalFee >= alreadyPaid` in both Zod (`createVisitFormSchema`) and `updateVisit` keeps pending invariant `>= 0`.
- **No native rebuild needed:** All changes use existing installed libraries (`expo-router`, `react-native-paper`, `expo-sqlite`, `drizzle-orm`).

## 3. What We Achieve From It

- Full offline visit lifecycle on the phone: create visits, view live total pending & today's summary on Home, open any visit, record partial or full later payments, remove an incorrect payment, edit visit fees/details (with automatic pending recalculation), and soft-delete visits with confirmation.

## 4. What To Do Next

1. Reload the app (`npx expo start --dev-client` or press `r` in Metro) and test:
   - Adding visits with partial payments and verifying Home's Total Pending and Today's Billed/Collected update immediately.
   - Tapping a visit -> **+ Add payment** -> paying part or full remaining (and verifying a larger payment is blocked).
   - Editing a visit's fee and checking that pending recalculates everywhere.
   - Deleting a visit and confirming it disappears from pending and today's totals.
2. When ready, move on to **Step 6** (**Pending** list grouped by owner with phone Call button + **Owner Ledger**).
