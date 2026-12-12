# Step 4 UI Polish: High-Contrast Light Theme, Safe Areas, and Form UX

**Date:** 2026-12-12  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 7 & 8)

## 1. What Was Done

- **[lib/theme.ts](../../lib/theme.ts):** Created an explicit `appTheme` extending `MD3LightTheme` and shared `COLORS` tokens (`#0F766E` teal primary, `#F1F5F9` background, `#FFFFFF` cards, `#0F172A` text, high-contrast warning/success/error surfaces).
- **[lib/dates.ts](../../lib/dates.ts):** Added `offsetISTDateString(daysOffset, baseMs)` to power quick date pills (`Today`, `Yesterday`).
- **[app/_layout.tsx](../../app/_layout.tsx):** Wrapped the app in `SafeAreaProvider`, passed `theme={appTheme}` to `PaperProvider`, added `<StatusBar style="light" />`, and styled the Stack header (`#0F766E` background, white title/back button).
- **[app/index.tsx](../../app/index.tsx):** Wrapped Home in a clean card layout and positioned the post-save `Snackbar` above `useSafeAreaInsets().bottom`.
- **[components/VisitForm.tsx](../../components/VisitForm.tsx):** Rebuilt the form layout for field readability and one-handed Android use:
  - Split inputs into 4 clear cards: **Visit Date**, **Owner & Location**, **Animal & Diagnosis**, and **Fees & Payment**.
  - Added 1-tap `Today` / `Yesterday` date pills, `-` / `+` (`52dp`) animal count stepper, and a `Full paid` quick-fill button next to `Received now`.
  - Replaced React Native Paper `Chip` with custom `48dp` `Pressable` pills (`Cow`, `Buffalo`, `Goat`), eliminating the broken `□` fallback checkmark icon.
  - Added an inline `"Clear"` action when an existing owner is selected from autocomplete.
  - Added `useSafeAreaInsets().bottom` scroll padding so the bottom `Save Visit` button is never clipped behind Android's navigation bar.
- **[__tests__/money-and-dates.test.ts](../../__tests__/money-and-dates.test.ts):** Added a unit test for `offsetISTDateString`.

## 2. Logic & Decisions Behind Them

- **Why the previous UI looked broken on Android:**
  1. `PaperProvider` had no `theme` prop, so phones with system Dark Mode enabled rendered `MD3DarkTheme` input text/labels inside light `#F8FAFC` screens, causing poor/broken contrast. Pinning `MD3LightTheme` fixes this across all devices (and matches `SPEC.md` Section 8's sunlight-readability requirement).
  2. `<Chip selected>` in React Native Paper automatically renders a `MaterialCommunityIcons` `"check"` icon, which falls back to `□` when no vector-icon package is installed. Custom `Pressable` pills render crisply with `48dp` touch targets and zero icon-font warnings.
  3. Android edge-to-edge mode draws behind the bottom navigation bar; adding `useSafeAreaInsets()` bottom padding prevents `Save Visit` and the `Snackbar` from sitting underneath system navigation controls.
- **No native rebuild needed:** All changes are pure JS/TS.

## 3. What We Achieve From It

- Crisp, sunlight-readable high-contrast cards on both light and dark-mode Android phones, no broken `□` icons, safe-area clearance above the Android navigation bar, and faster field entry with 1-tap date pills, animal stepper, and `Full paid` fill.

## 4. What To Do Next

1. Reload the app in Expo (`npx expo start --dev-client` or press `r` in Metro) and verify the Add Visit and Home UI on your phone.
2. When satisfied, move on to **Step 5** (full Home dashboard + Visit Detail + Add Payment dialog).
