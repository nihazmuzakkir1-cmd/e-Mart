import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Production Capacitor 6 configuration for the e MART Shopping APK.
 *
 * IMPORTANT: Never configure a temporary Google AI Studio preview URL
 * (ais-pre-* or ais-dev-*). Those domains return HTTP 404 to Android WebView.
 *
 * By default this APK serves the exact compiled e MART website bundled inside
 * `www/` over secure `https://localhost`, connecting directly to the permanent
 * Firebase production backend (gen-lang-client-0885046563).
 *
 * If you later deploy e MART to your own permanent custom HTTPS domain, set
 * `EMART_PRODUCTION_URL=https://your-domain.com` at build time.
 */
const customProdUrl = (process.env.EMART_PRODUCTION_URL || '').trim();

if (customProdUrl) {
  if (!customProdUrl.startsWith('https://')) {
    throw new Error('EMART_PRODUCTION_URL must start with https://');
  }
  if (customProdUrl.includes('ais-pre-') || customProdUrl.includes('ais-dev-')) {
    throw new Error('Refusing to use temporary Google AI Studio preview URL inside production APK.');
  }
}

const config: CapacitorConfig = {
  appId: 'com.emart.shopping',
  appName: 'e MART',
  webDir: 'www',
  server: {
    ...(customProdUrl ? { url: customProdUrl } : {}),
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [
      '*.googleapis.com',
      '*.firebaseio.com',
      '*.googleusercontent.com',
      '*.gstatic.com',
      'fonts.googleapis.com',
      'fonts.gstatic.com',
    ],
  },
  android: {
    backgroundColor: '#F4F7FA',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    GoogleAuth: {
      scopes: ['profile', 'email'],
      serverClientId: '1025198316911-c5ltfeuo4dt8i1uh0qtumdlkghkhj2s5.apps.googleusercontent.com',
      clientId: '1025198316911-c5ltfeuo4dt8i1uh0qtumdlkghkhj2s5.apps.googleusercontent.com',
      forceCodeForRefreshToken: false,
    },
  },
};

export default config;
