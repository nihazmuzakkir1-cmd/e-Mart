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
The app uses a dedicated native Google Sign-In plugin (`EmartGoogleAuthPlugin.java`, backed by Google Play Services `GoogleSignInClient.requestIdToken`) exchanged with Firebase Authentication via `GoogleAuthProvider.credential(idToken)` → `signInWithCredential` (with automatic fallback to `@codetrix-studio/capacitor-google-auth` on older APKs). It skips legacy `AccountManager.getAuthToken()` / `tokeninfo` calls and never logs OAuth tokens.

- **Android Package Name:** `com.emart.shopping`
- **Google Services File (required Gradle path):** `android-shopping/android/app/google-services.json` (do **not** place it under `src/main/`)
- **Web OAuth Client ID (matches `google-services.json`, `strings.xml`, `capacitor.config.ts`, and `firebase-applet-config.json`):** `1025198316911-c5ltfeuo4dt8i1uh0qtumdlkghkhj2s5.apps.googleusercontent.com`
- **Firebase Project:** `gen-lang-client-0885046563`

Important notes before Google Sign-In succeeds on an installed APK:
1. GitHub Actions generates a **new random `debug.keystore` on every fresh runner VM** unless you configure a fixed keystore secret. If a rebuilt debug APK's SHA-1 does not match the `certificate_hash` registered in Firebase Console, Google Play Services returns error code **`10` (`DEVELOPER_ERROR`)**.
   - **Recommended (permanent):** Configure `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` in GitHub Secrets, and register that release keystore's **SHA-1** and **SHA-256** in Firebase Console → Project Settings → `com.emart.shopping`.
   - **Optional (fixed debug APK):** Base64-encode a persistent `debug.keystore` into the GitHub Secret `ANDROID_DEBUG_KEYSTORE_BASE64` so every debug APK keeps the exact same SHA-1.
2. In **Firebase Console → Authentication → Sign-in method**, confirm **Google** is enabled using Web Client ID `1025198316911-c5ltfeuo4dt8i1uh0qtumdlkghkhj2s5.apps.googleusercontent.com` (and **Email/Password** remains enabled).
3. After updating fingerprints in Firebase Console, re-download `google-services.json` to `android-shopping/android/app/google-services.json`, push to GitHub, run **Build e MART Shopping APK**, and verify the workflow log prints **`SHA-1 MATCH`**.
4. Test Google Sign-In, Email/Password login, Guest Shopping, logout, and session persistence on a physical Android device.

Note: Email/Password login, Guest Shopping, cart, wishlist, UPI/COD checkout, and order tracking work independently of Google Sign-In.


