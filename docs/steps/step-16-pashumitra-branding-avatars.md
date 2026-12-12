# Step 16 — PashuMitra Branding, App Icon & Person/Livestock Avatars

## What Was Built
1. **App Rename & Adaptive Icon (`app.json`, `app/_layout.tsx`, `assets/images/`)**
   - Renamed app display title to **PashuMitra** in `app.json` and the Home stack header in `app/_layout.tsx` (preserving `android.package: "com.vetledger.app"` and `extra.eas.projectId` so existing builds/keystores upgrade cleanly).
   - Created a custom deep-teal (`#0D756C`) **PashuMitra** app icon featuring a minimalist Indian cow silhouette, warm amber veterinary cross, and mint leaf emblem across:
     - `assets/images/icon.png` (1024×1024)
     - `assets/images/android-icon-foreground.png` (1024×1024 transparent cutout)
     - `assets/images/android-icon-background.png` (`#0D756C`)
     - `assets/images/android-icon-monochrome.png` (1024×1024)
     - `assets/images/splash-icon.png` (512×512)
     - `assets/images/favicon.png` (64×64)

2. **Compact Livestock & Person Avatars (`assets/images/avatars/`, `components/Avatars.tsx`, `lib/ownerDisplay.ts`)**
   - Created 192×192 circular transparent-corner PNG avatars (`cow.png`, `buffalo.png`, `goat.png`, `owner.png`, `vet.png`, ~30–43 KB each).
   - Added `PersonAvatar` and `AnimalAvatar` components plus `resolveAnimalAvatarKind` (maps English and common Marathi/Hindi livestock names like `Cow`, `Buffalo`/`Mhais`, `Goat`/`Sheli`).
   - Integrated avatars across:
     - **Home (`app/index.tsx`):** Vet doctor avatar in account banner + livestock avatars on Recent Visits.
     - **Cow Owners (`app/owners.tsx`), Pending Dues (`app/pending.tsx`), Contact Picker (`components/ContactPickerDialog.tsx`):** Owner avatars on every farmer row.
     - **Owner Profile (`app/owner/[id].tsx`):** Large 64dp farmer avatar in header, cow badge on Total Livestock tile, and livestock avatars on visit history cards.
     - **Visit Detail (`app/visit/[id].tsx`), Search/Reports (`components/VisitSummaryCard.tsx`), Visit Form (`components/VisitForm.tsx`), Settings (`app/settings.tsx`):** Owner, vet doctor, and animal avatars.
