# e MART Delivery Partner — Official Android APK Project

- **App Name:** `e MART Delivery Partner`
- **Package Name:** `com.emart.deliverypartner`
- **Connected Backend Route:** `/delivery-partner` (existing e MART Firebase project)

## Directory Structure
- `capacitor.config.ts` — Capacitor 6 app & HTTPS security configuration
- `package.json` — Standalone Android build dependencies (isolated from main website)
- `www/index.html` — Branded offline fallback screen
- `android/app/src/main/AndroidManifest.xml` — Permissions (`INTERNET`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `CAMERA`), Google Maps & Dial intents, `allowBackup="false"`, `usesCleartextTraffic="false"`
- `android/app/src/main/java/com/emart/deliverypartner/MainActivity.java` — Android entry activity
- `android/app/src/main/res/values/strings.xml` — App name & package strings
- `/.github/workflows/build-delivery-apk.yml` — Automated GitHub Actions APK compiler + SHA-256 generator

## How to Build the APK (Existing e MART GitHub Repo)
1. Sync/push this workspace to your existing **e MART** GitHub repository.
2. Open the repository on GitHub → **Actions** tab.
3. Select **Build e MART Delivery Partner APK** → click **Run workflow** (confirm your hosted HTTPS URL).
4. Once green, download the `e-mart-delivery-partner-apk` artifact (`app-debug.apk` + `app-debug.apk.sha256`).
5. Upload the verified `.apk` to a secure HTTPS host (e.g. GitHub Release or Firebase Storage).
6. Open **e MART Admin Panel → Delivery Management → Android APK Release**, set status to **APK Build Verified & Ready**, paste the HTTPS link, version, file size, and SHA-256 checksum, then enable **Publish official APK download link to all approved Delivery Boys**.

## Local Build (Android Studio)
```bash
cd android-delivery-partner
npm install
npx cap add android
# Restore AndroidManifest.xml, MainActivity.java, and strings.xml if overwritten
npx cap sync android
cd android && ./gradlew assembleDebug
```
