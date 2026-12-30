# e MART Delivery Partner — Official Android APK Build Guide

**Package ID:** `com.emart.deliverypartner`  
**App Name:** `e MART Delivery Partner`  
**Dedicated App Route:** `/delivery-partner`

This standalone Android project connects securely to the existing e MART Firebase backend and Firestore role-based security rules. Only **approved Delivery Boys** with an Admin-issued **Delivery Boy ID (`EMD-XXXX`)** and password can sign in.

## Option 1: Build APK Automatically with GitHub Actions (Recommended)
1. Push this repository to GitHub.
2. Open the **Actions** tab → select **Build e MART Delivery Partner APK** → click **Run workflow**.
3. Wait ~4 minutes for the build to complete and download the generated `.apk` artifact.
4. Upload the official `.apk` file to a secure HTTPS host (e.g. GitHub Release or Firebase Storage).
5. In **e MART Admin Panel → Delivery Management → Android APK Release**:
   - Set **Build Status** to `APK Build Verified & Ready`
   - Paste the HTTPS APK download URL, version, file size, and SHA-256 checksum
   - Check **Publish official APK download link to all approved Delivery Boys** and save.

## Option 2: Build APK Locally with Android Studio
Prerequisites: Node.js 20+, JDK 17+, Android Studio (with Android SDK 34).

```bash
cd android-delivery-partner
npm install
npx cap sync android
cd android
./gradlew assembleDebug    # Debug APK for testing
# OR configure signingConfigs in app/build.gradle and run:
./gradlew assembleRelease  # Signed Release APK
```

Output path:
- Debug: `android-delivery-partner/android/app/build/outputs/apk/debug/app-debug.apk`
- Release: `android-delivery-partner/android/app/build/outputs/apk/release/app-release.apk`

## Security Notes
- `allowBackup="false"` and `usesCleartextTraffic="false"` enforce encrypted HTTPS-only transport.
- No Admin credentials, secret keys, or Seller tools are included in this APK package.
- Permissions are verified strictly by backend Firestore security rules on every operation.
