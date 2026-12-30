import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const configDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'copy-unbundled-src-assets-shopping',
      apply: 'build',
      closeBundle(error?: Error): void {
        if (error) {
          return;
        }
        const outDir = path.resolve(configDir, 'android-shopping/www');
        const srcAssets = path.resolve(configDir, 'src/assets');
        const targetAssets = path.resolve(outDir, 'src/assets');
        if (fs.existsSync(outDir) && fs.existsSync(srcAssets)) {
          fs.cpSync(srcAssets, targetAssets, { recursive: true, force: true });
        }
      },
    },
  ],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(configDir, '.'),
    },
  },
  build: {
    outDir: 'android-shopping/www',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(configDir, 'index.html'),
    },
  },
});
