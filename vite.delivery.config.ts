import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const configDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(configDir, '.'),
    },
  },
  build: {
    outDir: 'android-delivery-partner/www',
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(configDir, 'delivery-partner.html'),
    },
  },
});
