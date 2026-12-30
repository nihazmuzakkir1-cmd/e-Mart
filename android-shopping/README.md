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

## Note on Authentication in Android WebView
- Email/Password login, guest checkout, cart, wishlist, UPI/COD checkout, and order tracking work directly against Firebase production.
- For **Google Sign-In**, ensure `localhost` (or your custom domain) is listed in **Firebase Console → Authentication → Settings → Authorized domains**. Note that Google blocks OAuth popups inside some embedded Android WebViews (`disallowed_useragent`); if needed, a native Capacitor Google Auth plugin can be added later.
