# Step 7: Reports and Search Screens

**Date:** 2026-12-12  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 4, 7, 8) & [docs/PROMPTS.md](../PROMPTS.md) (Step 7)

## 1. What Was Done

- **[lib/dates.ts](../../lib/dates.ts):** Added `startOfWeekIST`, `startOfMonthIST`, and `getReportPresetRange('today' | 'week' | 'month')` using fixed UTC+05:30 IST dates.
- **[db/queries.ts](../../db/queries.ts):** Added `listVisitsInRange(from, to)` reusing `queryVisitSummaries` to return non-deleted visits in an inclusive `YYYY-MM-DD` date range ordered newest first.
- **[components/VisitSummaryCard.tsx](../../components/VisitSummaryCard.tsx):** Extracted a reusable high-contrast visit summary card used by both Reports and Search.
- **[app/reports.tsx](../../app/reports.tsx):** Built the Reports screen:
  - Range picker with `Today`, `This week`, `This month`, and `Custom` (`From` / `To` `YYYY-MM-DD` inputs + validation + `Apply Range`).
  - Summary numbers: **Billed**, **Collected**, and **Pending (overall)** across all active visits, plus visit count.
  - Scrollable list of visits in the selected range tapping through to Visit Detail (`/visit/[id]`), refreshing on focus.
- **[app/search.tsx](../../app/search.tsx):** Built the Search screen:
  - Single search box with `Clear` button filtering across owner name, mobile, village, visit location, and disease via `searchVisits`.
  - Results rendered as tappable `VisitSummaryCard` rows opening Visit Detail, refreshing on focus.
- **[app/index.tsx](../../app/index.tsx) & [app/_layout.tsx](../../app/_layout.tsx):** Registered `reports` and `search` routes and wired the **Reports** and **Search** quick links on Home.
- **Unit tests:** Added IST week/month range tests in [__tests__/money-and-dates.test.ts](../../__tests__/money-and-dates.test.ts) and `listVisitsInRange` vs `getReport` cross-verification in [__tests__/queries.test.ts](../../__tests__/queries.test.ts).

## 2. Decisions & Logic Behind Them

- **Monday-based `This week` in IST:** `startOfWeekIST` anchors the week on Monday (UTC+05:30) through today, verified across early-Monday UTC boundary and Sunday edge cases.
- **Reusing `VisitSummaryCard` and `queryVisitSummaries`:** Both Reports and Search display the same visit metrics (`totalFee`, `paid`, `pending`, owner, disease, place) from one SQLite CTE helper and one card component, avoiding duplicated query or UI logic.
- **Validating custom ranges on Apply:** Typing partial dates into `From`/`To` inputs does not trigger invalid SQL queries; `Apply Range` validates `YYYY-MM-DD` syntax and `from <= to` first.
- **No native rebuild needed:** All changes are pure JS/TS.

## 3. What We Achieve From It

- All local offline Phase 1 screens from `SPEC.md` Section 7 are now live and reachable in 1 tap from Home: **+ Add Visit**, **Pending**, **Owner Ledger**, **Visit Detail** (+ Edit/Delete/Add Payment), **Reports**, and **Search**.

## 4. What To Do Next

1. Reload the app (`npx expo start --dev-client` or press `r` in Metro) and test **Reports** (`Today`, `This week`, `This month`, `Custom`) and **Search** (by owner name, mobile, village, and disease).
2. When ready, move on to **Step 8** (Supabase setup: project creation, Google Auth provider, SQL tables + RLS policies from `SPEC.md` Section 5, and `.env` configuration).
