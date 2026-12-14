# Step 17 — UI Polish, Marathi Weekdays, Color Theme Refinement & Visit History Pagination

## What Was Built
1. **Removed `-1d` / `+1d` Date Steppers & Added Marathi Weekdays (`lib/dates.ts`, `components/DateStepperField.tsx`, `components/VisitSummaryCard.tsx`, `app/index.tsx`, `app/owner/[id].tsx`, `app/visit/[id].tsx`)**
   - Added `getMarathiWeekday` (`रविवार` .. `शनिवार`) and `formatDateWithMarathiDay` (e.g. `2026-12-14 • सोमवार`).
   - Removed the `-1d` / `+1d` stepper buttons by default (`showSteppers = false`) in `DateStepperField`, showing a full-width calendar button with the Marathi weekday badge pill (`सोमवार`).
   - Displayed Marathi weekdays cleanly beside visit/today dates across Home, Owner Profile, Visit Detail, Search, and Reports.

2. **Compact 2-Column Visit Details Card (`app/visit/[id].tsx`)**
   - Arranged **Visit Details** into a compact owner strip (`PersonAvatar`, formatted mobile, Call, Owner Profile ›) followed by a 2×2 grid (**Visit Date**, **Village**, **Animal**, **Disease**) and optional **Treatment / Notes** box below.

3. **Owner Profile Visit History Pagination (`app/owner/[id].tsx`)**
   - Shows the 5 most recent visits initially with a **Show More Visits (N older)** button loading 10 more per tap and a **Show Recent 5 Only** collapse toggle.

4. **Replaced Harsh Yellow Theme (`lib/theme.ts`)**
   - Updated `warningBg`, `warningBorder`, and `warningText` from pale yellow (`#FEF3C7`) to a softer high-contrast warm coral-terracotta palette (`#FFF4ED` / `#EA580C` / `#9A3412`) across all pending dues, sync banners, and reminder buttons.

5. **Cross-App UX Enhancements**
   - **Home (`app/index.tsx`):** Added `All` / `Unpaid` quick filter pills on Recent Visits.
   - **Add Payment Dialog (`components/AddPaymentDialog.tsx`):** Switched manual `YYYY-MM-DD` payment date input to `DateStepperField` with calendar & Marathi weekday.
   - **Pending Dues (`app/pending.tsx`):** Formatted mobile numbers cleanly (`98765 43210`).
   - **Settings (`app/settings.tsx`):** Updated About card to show **PashuMitra**.
