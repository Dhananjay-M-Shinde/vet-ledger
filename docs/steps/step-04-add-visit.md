# Step 4: Add Visit Screen

**Date:** 2026-12-12  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 7 & 8) & [docs/PROMPTS.md](../PROMPTS.md) (Step 4)  
*(Note: Step 3 `lib/money.ts` and `lib/dates.ts` was completed during Step 2.)*

## 1. What Was Done

- **[db/queries.ts](../../db/queries.ts):** Added `searchOwners(query, limit)` to query active (`deleted = 0`) owners by name or mobile digits for owner autocomplete.
- **[lib/zodResolver.ts](../../lib/zodResolver.ts):** Implemented a lightweight Zod v4 resolver for `react-hook-form` so we did not have to add `@hookform/resolvers`.
- **[lib/visitSchema.ts](../../lib/visitSchema.ts):** Defined `visitFormSchema` (required `ownerName`, 10-digit normalized `mobile`, `disease`, `totalFee`, valid `YYYY-MM-DD` `visitDate`, `animalCount >= 1`, `received <= totalFee` in integer paise) plus `tryParseRupeesToPaise` and `computeRemainingPaise`.
- **[components/VisitForm.tsx](../../components/VisitForm.tsx):** Built the Add Visit form using React Hook Form + Zod and React Native Paper:
  - Fields in `SPEC.md` order: Date (defaults to `todayIST()`), Owner (with inline autocomplete dropdown matching name or mobile and filling `ownerName`, `mobile`, and `village`), Mobile (`phone-pad`), Village / Location, Animal type (free text + 48dp quick-suggestion Chips for `Cow`, `Buffalo`, `Goat`), Animal count (`number-pad`, default `1`), Disease, Treatment / notes, Total fee (`decimal-pad`), Received now (`decimal-pad`), and **Remaining** (live, read-only, formatted with `formatINR` in warning amber when `> 0`, calm green when `0`, error red if `received > totalFee`).
  - Saves atomically via `createVisit(...)`.
- **[app/add-visit.tsx](../../app/add-visit.tsx):** Route `/add-visit` rendering `<VisitForm />` and returning to Home (`/`) with confirmation params on save.
- **[app/_layout.tsx](../../app/_layout.tsx):** Registered the `add-visit` screen in the Expo Router `Stack`.
- **[app/index.tsx](../../app/index.tsx):** Added a `+ Add Visit` primary button and a post-save confirmation `Snackbar` with an **"Add another"** action button.
- **Unit tests:**
  - Added `searchOwners` test to [__tests__/queries.test.ts](../../__tests__/queries.test.ts).
  - Created [__tests__/visit-schema.test.ts](../../__tests__/visit-schema.test.ts) testing form schema rules, integer-paise live remaining math, and `zodResolver`.

## 2. Decisions & Logic Behind Them

- **Custom `zodResolver` instead of `@hookform/resolvers`:** `react-hook-form`'s `Resolver` interface is a small pure function returning `{ values, errors }`. Writing a 35-line adapter for `zod` v4 avoids adding an unrequested npm dependency while keeping strict TypeScript safety.
- **No `@expo/vector-icons` string icon props:** React Native Paper renders `□` and warns if string icon names are used when no icon font package is installed. Using clean text labels (`+ Add Visit`, `Save Visit`) avoids unrequested dependencies and console warnings.
- **Inline autocomplete list + `keyboardShouldPersistTaps="handled"`:** Rendering autocomplete suggestions directly below the Owner input inside a `ScrollView` with `keyboardShouldPersistTaps="handled"` ensures tapping an existing farmer works on the first tap on Android without needing a second tap after dismissing the keyboard.
- **Integer paise validation in Zod:** `visitFormSchema` and `computeRemainingPaise` parse rupee strings to integer paise via `rupeesToPaise` before comparing `received <= totalFee`, avoiding float drift.
- **No native rebuild needed:** All changes in Step 4 are pure TypeScript/React Native JS code using existing installed modules (`react-hook-form`, `zod`, `react-native-paper`, `expo-router`, `expo-sqlite`, `expo-crypto`).

## 3. What We Achieve From It

- Dr. Satyajeet can open **+ Add Visit** from Home, pick an existing owner (auto-filling mobile and village) or enter a new farmer, type fees with numeric keypads, see the live **Remaining** balance in `Rs` with Indian grouping, save offline into SQLite in one transaction, and immediately see a confirmation on Home with an **Add another** option.

## 4. What To Do Next

1. On your PC, run `npx expo start --dev-client` (no EAS rebuild needed) and test adding a couple of visits on your phone—including selecting an existing owner from autocomplete, checking live Remaining, and testing **Add another** (ideally in airplane mode per `docs/PROMPTS.md`).
2. Proceed to **Step 5**: full **Home** dashboard (total pending card, today's summary, quick links) and **Visit Detail** screen (edit visit, payments list, Add payment dialog, soft delete).
