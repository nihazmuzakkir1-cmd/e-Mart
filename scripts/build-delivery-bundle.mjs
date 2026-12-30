import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const firebaseConfigPath = path.join(root, 'firebase-applet-config.json');
const entryHtml = path.join(root, 'delivery-partner.html');
const outDir = path.join(root, 'android-delivery-partner', 'www');
const builtHtml = path.join(outDir, 'delivery-partner.html');
const targetHtml = path.join(outDir, 'index.html');

if (!fs.existsSync(firebaseConfigPath)) {
  throw new Error(
    'Missing firebase-applet-config.json at repository root. Commit the Firebase client config file so the standalone Delivery Partner APK can connect to the production Firebase backend.'
  );
}

if (!fs.existsSync(entryHtml)) {
  throw new Error('Missing delivery-partner.html at repository root.');
}

console.log('Building standalone e MART Delivery Partner bundle for Android APK...');
execSync('npx vite build --config vite.delivery.config.ts', { stdio: 'inherit' });

if (!fs.existsSync(builtHtml)) {
  throw new Error('Expected built file android-delivery-partner/www/delivery-partner.html was not found.');
}

fs.renameSync(builtHtml, targetHtml);

// Normalize absolute "/assets/..." paths to relative "./assets/..." so Capacitor loads them offline
const html = fs
  .readFileSync(targetHtml, 'utf8')
  .replaceAll('"/assets/', '"./assets/')
  .replaceAll("'/assets/", "'./assets/");
fs.writeFileSync(targetHtml, html, 'utf8');

const assetsDir = path.join(outDir, 'assets');
if (!fs.existsSync(assetsDir)) {
  throw new Error('Expected built assets directory android-delivery-partner/www/assets was not found.');
}

for (const file of fs.readdirSync(assetsDir)) {
  if (file.endsWith('.js') || file.endsWith('.css')) {
    const fullPath = path.join(assetsDir, file);
    const code = fs.readFileSync(fullPath, 'utf8');
    if (code.includes('ais-pre-') || code.includes('ais-dev-')) {
      throw new Error(`Security check failed: temporary preview URL found inside ${file}`);
    }
    if (file.endsWith('.js')) {
      const patched = code
        .replaceAll('"/assets/aistudio/', '"./assets/aistudio/')
        .replaceAll("'/assets/aistudio/", "'./assets/aistudio/")
        .replaceAll('`/assets/aistudio/', '`./assets/aistudio/');
      if (patched !== code) {
        fs.writeFileSync(fullPath, patched, 'utf8');
      }
    }
  }
}

console.log('Standalone Android APK web bundle ready at android-delivery-partner/www/index.html');
