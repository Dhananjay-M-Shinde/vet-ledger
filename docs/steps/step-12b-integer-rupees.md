# Step 12b: Store Money as Whole Integer Rupees (Instead of Paise)

**Date:** 2026-12-13  
**Spec Reference:** [AGENTS.md](../../AGENTS.md) & [docs/SPEC.md](../SPEC.md) (Sections 3, 4, 5, 9)

## 1. What Was Changed

- **[AGENTS.md](../../AGENTS.md) & [docs/SPEC.md](../SPEC.md):** Updated the money rule from integer paise (`Rs 1 = 100 paise`) to **whole integer rupees** (e.g., `Rs 4,000` is stored as `4000`, no floats or decimals).
- **[lib/money.ts](../../lib/money.ts):** Replaced `rupeesToPaise` / `paiseToRupees` with `parseRupees(input)` (parses whole integer rupees, strips commas, rejects decimal/float inputs) and updated `formatINR(rupees)` to format whole integer rupees with Indian digit grouping (`4000` → `Rs 4,000`).
- **[lib/visitSchema.ts](../../lib/visitSchema.ts):** Updated `tryParseRupees`, `computeRemainingRupees`, `visitFormSchema`, and `createVisitFormSchema` to validate whole integer rupees (rejecting decimal inputs).
- **[components/VisitForm.tsx](../../components/VisitForm.tsx) & [components/AddPaymentDialog.tsx](../../components/AddPaymentDialog.tsx):** Changed money inputs from `decimal-pad` to `number-pad` and updated prop/variable names (`alreadyPaidRupees`, `remainingRupees`, `pendingRupees`).
- **[app/visit/edit/[id].tsx](../../app/visit/edit/[id].tsx), [app/visit/[id].tsx](../../app/visit/%5Bid%5D.tsx), [app/owner/[id].tsx](../../app/owner/%5Bid%5D.tsx):** Updated props and edit pre-fill (`String(data.visit.total_fee)` directly, no `/ 100`).
- **[db/queries.ts](../../db/queries.ts):** Updated error label text (`in paise` → `in rupees`). Database column types (`integer` in SQLite, `bigint` in Supabase) remain unchanged, so no schema migration is required.
- **Unit tests:** Updated [__tests__/money-and-dates.test.ts](../../__tests__/money-and-dates.test.ts), [__tests__/visit-schema.test.ts](../../__tests__/visit-schema.test.ts), [__tests__/queries.test.ts](../../__tests__/queries.test.ts), [__tests__/sync.test.ts](../../__tests__/sync.test.ts), and [__tests__/acceptance.test.ts](../../__tests__/acceptance.test.ts) to verify whole-rupee storage (`4000` stored as `4000`), rejection of fractional floats/decimals, and exact sync/restore totals.

## 2. Decisions & Notes

- **Integer storage preserved:** Keeping whole integer rupees preserves exact integer arithmetic (zero float drift) and requires zero SQLite or Supabase column-type changes.
- **Existing test data:** Per your preference, existing test records created earlier (in paise, e.g., `400000`) were left untouched so you can clear test data manually.
- **No native rebuild needed:** All changes are pure JS/TS.
