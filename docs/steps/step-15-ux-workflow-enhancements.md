# Step 15 — Faster Data Entry, Calendar Pickers, Lump-Sum Collection & Reminders

## What Was Built
1. **Quick Disease & Village Chips (`db/queries.ts`, `components/VisitForm.tsx`)**
   - Added `listRecentDiseases` and `listRecentVillages` querying active SQLite rows most-recent-first with case-insensitive deduplication.
   - `VisitForm` renders 1-tap chips for common diseases (`Mastitis`, `Fever`, `Milk Fever`, `Bloat`, `AI / Checkup`, `FMD`) merged with recent SQLite diseases, plus 1-tap recent village chips under Village/Location.

2. **Easier Date Selection (`lib/dates.ts`, `components/DateStepperField.tsx`, `components/VisitForm.tsx`, `app/reports.tsx`)**
   - Added `shiftDateString` and `buildCalendarMonthCells` in `lib/dates.ts`.
   - Built `DateStepperField` with `-1d` / `+1d` stepper buttons, a tap-to-open lightweight in-app month calendar modal (no extra native libraries), and `Today` / `Yesterday` quick pills.
   - Replaced manual `YYYY-MM-DD` typing in `VisitForm` and `Reports` (Custom `From` / `To`) with `DateStepperField`.

3. **Lump-Sum Owner Payment Collection (`db/queries.ts`, `components/CollectOwnerPaymentDialog.tsx`, `app/owner/[id].tsx`)**
   - Added `collectOwnerPayment` in `db/queries.ts`: validates positive whole-rupee amount `<= totalPending` and allocates payments FIFO across the owner's oldest unpaid visits inside a single atomic SQLite transaction (so per-visit pending, total pending, and cloud sync all remain exact).
   - Wired **Collect Payment** button + `CollectOwnerPaymentDialog` into Owner Profile whenever `totalPending > 0`.

4. **One-Tap WhatsApp / Share Due Reminder (`lib/reminders.ts`, `app/owner/[id].tsx`, `app/pending.tsx`)**
   - Added `buildDueReminderMessage` and `sendDueReminder` (opens pre-filled `https://wa.me/91...` or falls back to Android `Share.share` if WhatsApp isn't available).
   - Added **Remind** buttons on both Owner Profile and Pending screens.

5. **Direct Call Button on Visit Detail (`app/visit/[id].tsx`)**
   - Added a **Call** button right beside the owner's mobile number on Visit Detail using `openPhoneDialer`.
