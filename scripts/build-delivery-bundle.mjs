import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'android-delivery-partner', 'www');
const builtHtml = path.join(outDir, 'delivery-partner.html');
const targetHtml = path.join(outDir, 'index.html');

console.log('Building standalone e MART Delivery Partner bundle for Android APK...');
execSync('npx vite build --config vite.delivery.config.ts', { stdio: 'inherit' });

if (!fs.existsSync(builtHtml)) {
  throw new Error('Expected built file android-delivery-partner/www/delivery-partner.html was not found.');
}

fs.renameSync(builtHtml, targetHtml);

// Normalize absolute "/assets/..." logo paths to relative "./assets/..." so Capacitor loads them offline
const html = fs.readFileSync(targetHtml, 'utf8').replaceAll('"/assets/', '"./assets/');
fs.writeFileSync(targetHtml, html, 'utf8');

const assetsDir = path.join(outDir, 'assets');
if (fs.existsSync(assetsDir)) {
  for (const file of fs.readdirSync(assetsDir)) {
    if (file.endsWith('.js')) {
      const fullPath = path.join(assetsDir, file);
      const code = fs.readFileSync(fullPath, 'utf8');
      if (code.includes('ais-pre-') || code.includes('ais-dev-')) {
        throw new Error(`Security check failed: temporary preview URL found inside ${file}`);
      }
      const patched = code.replaceAll('"/assets/aistudio/', '"./assets/aistudio/');
      if (patched !== code) {
        fs.writeFileSync(fullPath, patched, 'utf8');
      }
    }
  }
}

console.log('Standalone Android APK web bundle ready at android-delivery-partner/www/index.html');
