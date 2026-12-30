import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Self-contained production Capacitor config for e MART Delivery Partner.
 *
 * IMPORTANT: Do NOT set `server.url` to a temporary Google AI Studio preview URL
 * (ais-pre-* or ais-dev-*). Those preview domains return HTTP 404 to Android WebView.
 * Instead, this APK bundles the compiled standalone Delivery Partner React app
 * inside `www/` and connects directly to the permanent Firebase production backend.
 */
const config: CapacitorConfig = {
  appId: 'com.emart.deliverypartner',
  appName: 'e MART Delivery Partner',
  webDir: 'www',
  server: {
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [
      '*.googleapis.com',
      '*.firebaseapp.com',
      '*.firebaseio.com',
      '*.googleusercontent.com',
      '*.gstatic.com',
    ],
  },
  android: {
    backgroundColor: '#0B1F3A',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
