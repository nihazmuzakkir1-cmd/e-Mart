# e MART — Official Android Shopping APK Project

- **App Name:** `e MART`
- **Package Name:** `com.emart.shopping`
- **Separate from:** `android-delivery-partner/` (`com.emart.deliverypartner`)
- **Backend:** Existing e MART Firebase project (`gen-lang-client-0885046563`) — all Customer, Seller, and Admin features, database records, authentication, products, orders, and payments remain unchanged.

## Production URL & Bundle Strategy
Google AI Studio preview URLs (`ais-pre-*` / `ais-dev-*`) are temporary and return HTTP `404` inside Android WebView. By default, this project compiles the **exact existing e MART website** into `android-shopping/www/` and loads it locally over secure `https://localhost` with zero preview URLs.

If you later host e MART on your own permanent custom HTTPS domain (for example `https://emart.yourdomain.com`), pass it as `production_url` when running the GitHub Actions workflow (or `EMART_PRODUCTION_URL` locally). Temporary `ais-pre-*` / `ais-dev-*` and non-HTTPS URLs are rejected automatically.

## Features Included
- Exact existing e MART design and all Customer, Seller, and Admin views.
- Native Android back-button navigation (`OnBackPressedCallback` with double-tap exit toast).
- Native external app routing for `upi://` (GPay/PhonePe/Paytm checkout), `tel:`, `mailto:`, `geo:`, and `whatsapp://`.
- Mobile-responsive `viewport-fit=cover` and `#0B1F3A` theme-color injected into the APK copy without modifying root `index.html`.
- Hardened WebView (`allowFileAccess=false`, `usesCleartextTraffic=false`, `allowBackup=false`).

## Optional Signed Release APK Secrets
Configure these in **GitHub Repository → Settings → Secrets and variables → Actions** to automatically sign `e-mart-shopping.apk`:
- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Without keystore secrets, the workflow still outputs `e-mart-shopping.apk` (unsigned) and `e-mart-shopping-debug.apk` (installable for device testing), plus `SHA256SUMS.txt` and `e-mart-shopping.apk.sha256`.

## Build via GitHub Actions
1. Push to your existing **e MART** GitHub repository.
2. Go to **Actions → Build e MART Shopping APK → Run workflow**.
3. Leave `production_url` blank (bundled offline HTTPS mode) or enter your own permanent custom HTTPS domain.
4. Download the `e-mart-shopping-apk` artifact and verify on an Android device.

## Native Google Sign-In Setup Checklist (Required in Firebase Console)
The app uses native Capacitor Google Sign-In (`@codetrix-studio/capacitor-google-auth`) exchanged with Firebase Authentication via `GoogleAuthProvider.credential(idToken)` → `signInWithCredential`.

- **Android Package Name:** `com.emart.shopping`
- **Web OAuth Client ID (already configured in `strings.xml` and `capacitor.config.ts`):** `1025198316911-c5ltfeuo4dt8i1uh0qtumdlkghkhj2s5.apps.googleusercontent.com`
- **Firebase Project:** `gen-lang-client-0885046563`

Before Google Sign-In succeeds on an installed APK (otherwise Google Play Services returns error code `10` / `DEVELOPER_ERROR`):
1. Run the **Build e MART Shopping APK** GitHub Actions workflow and copy the **SHA-1** and **SHA-256** fingerprints printed under `Debug Signing Certificate Fingerprints` (for `e-mart-shopping-debug.apk`) and/or `Release Signing Certificate Fingerprints` (for your signed `e-mart-shopping.apk`).
2. Open **Firebase Console → Project Settings → Your apps → Add app → Android**.
3. Register package name `com.emart.shopping` and add both the **SHA-1** and **SHA-256** fingerprints. (Google Cloud Console will automatically create the matching Android OAuth 2.0 Client ID.)
4. Open **Firebase Console → Authentication → Sign-in method** and confirm **Google** is enabled with Web Client ID `1025198316911-c5ltfeuo4dt8i1uh0qtumdlkghkhj2s5.apps.googleusercontent.com` (and **Email/Password** remains enabled).
5. Optional: download `google-services.json` from Firebase Console and place it at `android-shopping/android/app/google-services.json` (the workflow preserves it if present, though the build succeeds without it).
6. Rebuild and install the APK, then test Google Sign-In, Email/Password login, Guest Shopping, logout, and session persistence on a physical Android device.

Note: Email/Password login, Guest Shopping, cart, wishlist, UPI/COD checkout, and order tracking work independently of Google Sign-In.

