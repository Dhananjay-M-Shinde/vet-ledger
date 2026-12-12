# Step 14 — Device Contact Picker for Owner & Visit Mobile Numbers

## What Was Built
1. **Installed `expo-contacts` & Configured Permissions (`package.json`, `app.json`)**
   - Pinned `expo-contacts` compatible with Expo SDK 58 (`~58.0.12` from Expo's bundled native modules list).
   - Added Android `READ_CONTACTS` permission and the `expo-contacts` config plugin in `app.json`.

2. **Contact Normalization & Search Helpers (`lib/contacts.ts`)**
   - `extractValidContactEntries`: flattens phone numbers across device contacts, normalizes each through `normalizeMobile` (stripping `+91`, `91`, leading `0`, spaces, dashes), skips non-10-digit numbers, deduplicates by mobile, and sorts alphabetically.
   - `filterContactEntries`: filters by contact name (case-insensitive) or mobile digits.
   - `loadDeviceContacts`: requests runtime permission gracefully, caches loaded contacts in memory for the session, and supports retry/refresh.

3. **Searchable Picker Modal (`components/ContactPickerDialog.tsx`)**
   - Displays all valid phone contacts in a `FlatList` with live name/number filtering, initials avatars, formatted mobile numbers, loading state, and clear permission-denied fallback guidance.

4. **Form Integration (`components/OwnerForm.tsx`, `components/VisitForm.tsx`)**
   - Placed a full-width **+ Add from Contact List** button at the top of the owner section in both Owner Profile and Add/Edit Visit forms, keeping the mobile input full-width.
   - Selecting a contact auto-fills both **Owner Name** and the normalized 10-digit **Mobile Number** (both remain editable afterward). In Visit Form, if the chosen mobile matches an existing saved owner in SQLite, it also auto-links that owner's saved name and village.

## Note
- Because `expo-contacts` includes native Android permissions (`READ_CONTACTS`), a fresh APK build via GitHub Actions / EAS is required before testing on your phone.
