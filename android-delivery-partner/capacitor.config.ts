import type { CapacitorConfig } from '@capacitor/cli';

const APP_BASE_URL = (
  process.env.EMART_BASE_URL ||
  'https://ais-pre-hktsc2rxgrb66mjkm3wm6s-312689396723.asia-east1.run.app'
).replace(/\/+$/, '');

let baseHost = 'ais-pre-hktsc2rxgrb66mjkm3wm6s-312689396723.asia-east1.run.app';
try {
  baseHost = new URL(APP_BASE_URL).hostname;
} catch {
  // keep default hosted domain
}

const config: CapacitorConfig = {
  appId: 'com.emart.deliverypartner',
  appName: 'e MART Delivery Partner',
  webDir: 'www',
  server: {
    url: `${APP_BASE_URL}/delivery-partner`,
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: [
      baseHost,
      '*.googleapis.com',
      '*.firebaseapp.com',
      '*.googleusercontent.com',
    ],
  },
  android: {
    backgroundColor: '#0B1F3A',
    allowMixedContent: false,
  },
};

export default config;
