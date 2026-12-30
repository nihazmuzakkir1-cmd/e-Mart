import type { CapacitorConfig } from '@capacitor/cli';

const APP_BASE_URL =
  process.env.EMART_BASE_URL ||
  'https://ais-pre-hktsc2rxgrb66mjkm3wm6s-312689396723.asia-east1.run.app';

const config: CapacitorConfig = {
  appId: 'com.emart.deliverypartner',
  appName: 'e MART Delivery Partner',
  webDir: 'www',
  server: {
    url: `${APP_BASE_URL.replace(/\/+$/, '')}/delivery-partner`,
    cleartext: false,
    androidScheme: 'https',
    allowNavigation: [
      new URL(APP_BASE_URL).hostname,
      'identitytoolkit.googleapis.com',
      'securetoken.googleapis.com',
      'firestore.googleapis.com',
    ],
  },
  android: {
    backgroundColor: '#0B1F3A',
    allowMixedContent: false,
  },
};

export default config;
