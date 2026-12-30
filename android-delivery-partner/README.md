# e MART Delivery Partner — Official Android APK Project

- **App Name:** `e MART Delivery Partner`
- **Package Name:** `com.emart.deliverypartner`
- **Architecture:** Self-contained standalone Capacitor 6 WebView bundle (`www/`) loaded locally over `https://localhost` — **no temporary preview URLs**.
- **Production Backend:** Direct HTTPS connection to the permanent e MART Firebase project (`gen-lang-client-0885046563`).

## Why Bundled Locally?
Loading a remote Google AI Studio preview URL (`ais-pre-*` / `ais-dev-*`) inside an Android APK causes `net::ERR_HTTP_RESPONSE_CODE_FAILURE` because preview URLs are temporary and return HTTP `404` outside the browser session. This project compiles `delivery-partner.html` into `android-delivery-partner/www/` with `base: './'` so the Delivery Partner UI launches immediately offline and communicates directly with Firebase over HTTPS, with branded loading, connection error, and retry screens built in.

## Directory Structure
- `capacitor.config.ts` — Capacitor 6 config serving the bundled `www/` app over `https://localhost` (no `server.url`)
- `package.json` — Standalone Android build dependencies (isolated from the main e MART website)
- `www/` — Generated at build time by `npm run build:delivery-apk` (standalone Delivery Partner bundle)
- `android/app/src/main/AndroidManifest.xml` — Permissions (`INTERNET`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `CAMERA`), Google Maps & Dial intents, `allowBackup="false"`, `usesCleartextTraffic="false"`
- `android/app/src/main/java/com/emart/deliverypartner/MainActivity.java` — Hardened WebView configuration (`domStorageEnabled`, `databaseEnabled`, `allowFileAccess=false`)
- `android/app/src/main/res/values/strings.xml` — App name & package strings
- `/.github/workflows/build-delivery-apk.yml` — Automated GitHub Actions builder (verifies zero preview URLs in bundle, builds debug + release APKs, signs release APK when keystore secrets are set, generates SHA-256 checksums)

## Optional Release Signing Secrets (GitHub Repo Settings → Secrets and variables → Actions)
To output a **signed release APK** (`e-mart-delivery-partner.apk`), add:
- `ANDROID_KEYSTORE_BASE64` — Base64-encoded `.jks` / `.keystore` file
- `ANDROID_KEYSTORE_PASSWORD` — Keystore password
- `ANDROID_KEY_ALIAS` — Signing key alias
- `ANDROID_KEY_PASSWORD` — Signing key password

Without these secrets, the workflow still builds `e-mart-delivery-partner.apk` (unsigned) and `e-mart-delivery-partner-debug.apk` (installable for testing) along with `SHA256SUMS.txt` and `e-mart-delivery-partner.apk.sha256`.

## How to Build the APK (Existing e MART GitHub Repo)
1. Push this repository to your existing **e MART** GitHub repository.
2. Open the repository on GitHub → **Actions** tab.
3. Select **Build e MART Delivery Partner APK** → click **Run workflow**.
4. Once the workflow succeeds, download the `e-mart-delivery-partner-apk` artifact and its `SHA256SUMS.txt`.
5. Install the APK on an Android device, verify it opens the Delivery Partner login and dashboard over mobile data/Wi-Fi, and then upload the verified `.apk` to a secure HTTPS host (e.g., GitHub Release or Firebase Storage).
6. Open **e MART Admin Panel → Delivery Management → Android APK Release**, mark **APK Build Verified & Ready**, enter the HTTPS link, version, file size, and SHA-256 checksum, then enable **Publish official APK download link to all approved Delivery Boys**.

## Local Build (Android Studio)
```bash
# From repo root
npm install
npm run build:delivery-apk

cd android-delivery-partner
npm install
npx cap add android
# Restore AndroidManifest.xml, MainActivity.java, and strings.xml if overwritten
npx cap sync android
cd android && ./gradlew assembleDebug
```
