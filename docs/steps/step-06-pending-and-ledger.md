# Step 6: Pending List and Owner Ledger

**Date:** 2026-12-12  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 4, 7, 8) & [docs/PROMPTS.md](../PROMPTS.md) (Step 6)

## 1. What Was Done

- **[db/queries.ts](../../db/queries.ts):** Added `getOwnerLedger(ownerId)` reusing `queryVisitSummaries` to return an active owner's details, all non-deleted visits (newest first) with per-visit `totalFee` / `paid` / `pending`, and aggregate `totalBilled`, `totalPaid`, and `totalPending`.
- **[lib/phone.ts](../../lib/phone.ts):** Added `openPhoneDialer(mobile)` using React Native `Linking.openURL('tel:...')` with safe handling if the dialer cannot open.
- **[app/pending.tsx](../../app/pending.tsx):** Built the Pending Dues screen:
  - Uses `listPendingByOwner()` (already sorted highest pending first, excluding settled owners) and refreshes on focus via `useFocusEffect`.
  - Shows a summary banner with total pending across all owners.
  - Lists each owner card with name, village, number of visits with dues, bold warning-colored pending amount, and a `48dp+` **Call** button (`openPhoneDialer`).
  - Tapping an owner row opens `/owner/[id]`.
- **[app/owner/[id].tsx](../../app/owner/[id].tsx):** Built the Owner Ledger screen:
  - Shows owner name, mobile, village, **Call** button, **Total Pending** banner, and `Total Billed` / `Total Paid` summary boxes.
  - Lists all visits for that owner with Total, Paid, and Pending, tapping through to Visit Detail (`/visit/[id]`).
  - Includes a `48dp` **+ Add payment** shortcut on any visit with `pending > 0`, opening [AddPaymentDialog](../../components/AddPaymentDialog.tsx) and refreshing the ledger immediately after saving.
- **[app/index.tsx](../../app/index.tsx) & [app/_layout.tsx](../../app/_layout.tsx):** Registered `pending` and `owner/[id]` in the root Stack and wired both the **Pending** quick link and the **Total Pending** card on Home to open `/pending`.
- **Unit tests:** Added `getOwnerLedger` tests in [__tests__/queries.test.ts](../../__tests__/queries.test.ts).

## 2. Decisions & Logic Behind Them

- **Reusing `queryVisitSummaries` and `AddPaymentDialog`:** `getOwnerLedger` reuses the same CTE-backed visit summary helper as `listRecentVisits` and `searchVisits`, and Owner Ledger reuses `AddPaymentDialog` so payment validation (`0 < amount <= pending`) stays identical everywhere.
- **No extra permissions for `tel:` dialer:** `Linking.openURL('tel:...')` opens Android's phone dialer (`ACTION_DIAL`) with the number pre-filled rather than placing an immediate call (`CALL_PHONE`), so no runtime phone-call permission or native rebuild is required.
- **1-tap Pending access from Home:** Making both the **Pending** quick link and the **Total Pending** summary card navigate to `/pending` keeps every screen within 1–2 taps from Home per `SPEC.md` Section 8.
- **No native rebuild needed:** All changes are pure JS/TS.

## 3. What We Achieve From It

- Dr. Satyajeet can tap **Pending** (or the Total Pending card) from Home to see every farmer with unpaid dues sorted highest-first, call any farmer in one tap, or tap into a farmer's **Owner Ledger** to view all their visits and record a payment directly via the **+ Add payment** shortcut.

## 4. What To Do Next

1. Reload the app (`npx expo start --dev-client` or press `r` in Metro) and test:
   - Opening **Pending** from Home and confirming owners are sorted highest dues first (and settled owners do not appear).
   - Tapping **Call** on a row to verify the Android dialer opens with that owner's 10-digit number.
   - Tapping an owner to open **Owner Ledger**, using **+ Add payment** on a visit, and verifying the visit, owner ledger, Pending list, and Home totals update immediately.
2. When ready, move on to **Step 7** (**Reports** with Today / This week / This month / Custom range + **Search**).
