import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const firebaseConfigPath = path.join(root, 'firebase-applet-config.json');
const entryHtml = path.join(root, 'index.html');
const outDir = path.join(root, 'android-shopping', 'www');
const targetHtml = path.join(outDir, 'index.html');

if (!fs.existsSync(firebaseConfigPath)) {
  throw new Error(
    'Missing firebase-applet-config.json at repository root. Commit the Firebase client config file so the e MART Shopping APK connects to the existing production Firebase backend.'
  );
}

if (!fs.existsSync(entryHtml)) {
  throw new Error('Missing index.html at repository root.');
}

console.log('Building standalone e MART Shopping bundle for Android APK...');
execSync('npx vite build --config vite.shopping.config.ts', { stdio: 'inherit' });

if (!fs.existsSync(targetHtml)) {
  throw new Error('Expected built file android-shopping/www/index.html was not found.');
}

// Enhance mobile viewport safely in the APK copy ONLY (root index.html stays untouched)
let html = fs.readFileSync(targetHtml, 'utf8');
if (!html.includes('viewport-fit=cover')) {
  html = html.replace(
    'content="width=device-width, initial-scale=1.0"',
    'content="width=device-width, initial-scale=1.0, viewport-fit=cover"'
  );
}
if (!html.includes('name="theme-color"')) {
  html = html.replace('</head>', '  <meta name="theme-color" content="#0B1F3A" />\n  </head>');
}
html = html
  .replaceAll('"/assets/', '"./assets/')
  .replaceAll("'/assets/", "'./assets/")
  .replaceAll('"/src/assets/', '"./src/assets/')
  .replaceAll("'/src/assets/", "'./src/assets/");
fs.writeFileSync(targetHtml, html, 'utf8');

const assetsDir = path.join(outDir, 'assets');
if (!fs.existsSync(assetsDir)) {
  throw new Error('Expected built assets directory android-shopping/www/assets was not found.');
}

function scanAndPatch(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanAndPatch(fullPath);
      continue;
    }
    if (entry.name.endsWith('.js') || entry.name.endsWith('.css')) {
      const code = fs.readFileSync(fullPath, 'utf8');
      if (code.includes('ais-pre-') || code.includes('ais-dev-')) {
        throw new Error(`Security check failed: temporary preview URL found inside ${entry.name}`);
      }
      if (entry.name.endsWith('.js')) {
        const patched = code
          .replaceAll('"/assets/aistudio/', '"./assets/aistudio/')
          .replaceAll("'/assets/aistudio/", "'./assets/aistudio/")
          .replaceAll('`/assets/aistudio/', '`./assets/aistudio/')
          .replaceAll('"/src/assets/', '"./src/assets/')
          .replaceAll("'/src/assets/", "'./src/assets/")
          .replaceAll('`/src/assets/', '`./src/assets/');
        if (patched !== code) {
          fs.writeFileSync(fullPath, patched, 'utf8');
        }
      }
    }
  }
}

scanAndPatch(assetsDir);

console.log('Standalone e MART Shopping Android APK web bundle ready at android-shopping/www/index.html');
