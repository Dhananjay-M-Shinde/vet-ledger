# Step 12e — Faster Android APK Build Setup

## What Changed
1. **`package.json` & `package-lock.json`**
   - Removed unused `eas-cli` from `dependencies` so neither GitHub Actions nor EAS cloud builders download or install hundreds of CLI packages during `npm ci`.
2. **`.easignore`**
   - Added an EAS-specific ignore file excluding `__tests__/`, `docs/`, `scripts/`, `supabase/`, `.github/`, `.vscode/`, and `*.md` (plus `node_modules/`, `.expo/`, `.env*`, `/android`, `/ios`, and build artifacts) to keep the uploaded archive minimal.
3. **`eas.json`**
   - Enabled Expo's built-in Android Gradle task output cache (`"env": { "EAS_GRADLE_CACHE": "1" }`) across `development`, `preview`, and `production` profiles (replaces manual `~/.gradle/*` `cache.paths`, since EAS already runs a Maven cache server and `EAS_GRADLE_CACHE` caches Gradle task outputs keyed automatically by lockfile hash).
4. **`.github/workflows/build-android-apk.yml`**
   - Added `paths-ignore` on `push` (`docs/**`, `**/*.md`, `supabase/**`, `scripts/**`) so documentation, SQL, or script-only commits do not trigger an Android build.
   - Updated `npm ci` to use `--prefer-offline --no-audit --no-fund`.
   - Switched CI to `eas build --local --output="./vet-ledger-<profile>.apk"` using preinstalled Android SDK (`yes | sdkmanager --licenses`), JDK 17, `ORG_GRADLE_PROJECT_reactNativeArchitectures="armeabi-v7a,arm64-v8a"`, `actions/cache@v4` (`~/.gradle/caches`, `~/.gradle/wrapper`, `~/.android/build-cache`), and resilient parallel `GRADLE_OPTS`, uploading only the `.apk` directly as `VetLedger-Android-APK` (14-day retention).

## Why EAS Builds Still Take ~15–20 Minutes When Native Code Compiles
- On the Expo Free plan, EAS Android builds run on a medium Linux worker and compile React Native's native C++/NDK/Hermes layers alongside native modules (`expo-sqlite`, `react-native-screens`, `react-native-gesture-handler`, etc.) from scratch when native layers aren't prebuilt.
- With Gradle caching in `eas.json` and removing `eas-cli` from app dependencies, repeat builds avoid re-downloading Maven/Gradle jars and CLI packages, trimming several minutes off both GitHub Actions and EAS setup.
- For future JS/UI-only updates (no new native libraries or `app.json` native config changes), **EAS Update (`eas update`)** ships changes in under a minute without rebuilding an APK at all.
