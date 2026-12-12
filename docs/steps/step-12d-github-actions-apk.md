# Step 12d: GitHub Actions Automatic Android APK Build

**Date:** 2026-12-13  
**Files Added:** [.github/workflows/build-android-apk.yml](../../.github/workflows/build-android-apk.yml)

## 1. What Was Done

- Created [.github/workflows/build-android-apk.yml](../../.github/workflows/build-android-apk.yml):
  - Triggers automatically on pushes to `main` or `master`, and manually via **Actions → Build Android APK → Run workflow** (choosing `preview` for a standalone `.apk` or `development` for a dev-client `.apk`).
  - Installs Node 22 and dependencies (`npm ci`), runs `npm run typecheck` and `npm test` first so broken builds fail early, authenticates to Expo using `secrets.EXPO_TOKEN`, and runs `eas build --platform android --profile preview --non-interactive`.
- Uses the `preview` profile in [eas.json](../../eas.json) (`"android": { "buildType": "apk" }`), which builds a standalone release `.apk` ready to install on Android phones without Metro.

## 2. How to Add `EXPO_TOKEN` in GitHub

1. **Create an Expo Access Token:**
   - Sign in at [expo.dev](https://expo.dev).
   - Open your account/organization **Settings → Access Tokens** (direct link: https://expo.dev/accounts/dhananjayaidevs-team/settings/access-tokens or personal settings).
   - Click **Create Token**, name it `github-actions-vet-ledger`, and copy the token immediately.
2. **Add `EXPO_TOKEN` to GitHub Repository Secrets:**
   - Open your GitHub repository → **Settings → Secrets and variables → Actions**.
   - Click **New repository secret**.
   - **Name:** `EXPO_TOKEN`
   - **Secret:** paste your Expo Access Token and click **Add secret**.
3. **Add Supabase Environment Variables in Expo EAS (required for cloud builds):**
   Since `.env` is gitignored, run these once from your PC so the `.apk` built in the cloud includes Supabase URL and key:
   ```powershell
   eas env:create --name EXPO_PUBLIC_SUPABASE_URL --value "https://YOUR_PROJECT_REF.supabase.co" --environment preview --visibility plaintext
   eas env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "YOUR_PUBLISHABLE_KEY" --environment preview --visibility plaintext
   ```
4. **Download the built `.apk`:**
   - Push to `main` (or click **Actions → Build Android APK → Run workflow** in GitHub).
   - Once the workflow finishes, click the EAS build link printed in the GitHub Actions log (or open **Builds** in your Expo dashboard) to download and install the `.apk` on your phone.
