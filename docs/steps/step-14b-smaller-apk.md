# Step 14b — Smaller Android APK Size

## What Changed
1. **`package.json` & `package-lock.json`**
   - Added pinned `"expo-build-properties": "58.0.12"` (build-time Expo config plugin; adds 0 KB to runtime JS).
2. **`app.json`**
   - Configured `expo-build-properties` for Android release builds:
     - `enableMinifyInReleaseBuilds: true` — enables R8 bytecode shrinking/obfuscation.
     - `enableShrinkResourcesInReleaseBuilds: true` — strips unused Android resources.
     - `useLegacyPackaging: true` — compresses native `.so` libraries inside the APK.
     - `enableBundleCompression: true` — compresses the Hermes/JS bundle inside the APK.
     - `buildArchs: ["armeabi-v7a", "arm64-v8a"]` — excludes `x86` and `x86_64` emulator binaries while keeping compatibility with physical 32-bit and 64-bit Android phones (and reduces EAS native compile work).
