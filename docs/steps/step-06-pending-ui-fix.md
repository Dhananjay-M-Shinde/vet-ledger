# Step 6 UI Fix: Pending Screen Layout

**Date:** 2026-12-12  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 7 & 8)

## 1. What Was Fixed

- **[app/pending.tsx](../../app/pending.tsx):**
  - Changed the `Total Pending` summary banner from a constrained horizontal row (where long subtitle text could push the rupee amount off the right edge) to a vertical summary card matching Home.
  - Removed `flexDirection: 'row'` and `overflow: 'hidden'` directly from React Native Paper's `<Surface>` (which wraps an internal animated shadow container on Android and can misalign row children).
  - Re-structured each owner card into a clean two-row layout:
    - Top row: Owner name (`flex: 1`) + bold warning-colored pending amount (`formatINR`).
    - Bottom row: Village, visit count with dues, and mobile (`flex: 1`) + `48dp` **Call** button.

## 2. Verification

- `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
- `npm test` (`jest`): 3 test suites passed, 26 tests passed.
- No native rebuild required.
