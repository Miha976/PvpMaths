import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const ici = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: [
      // la lecture à voix haute du jeu embarque un moteur vocal entier : l'aperçu s'en passe
      { find: /^.*\/services\/speech$/, replacement: ici('./src/jeu/voix.ts') },
      { find: '@jeu', replacement: ici('../../frontend/src') },
    ],
    // les composants du jeu utilisent la copie de React de l'outil
    dedupe: ['react', 'react-dom'],
  },
  server: {
    port: 5180,
    fs: { allow: [ici('../..')] },
    proxy: { '/api': 'http://127.0.0.1:5010' },
  },
  css: { preprocessorOptions: { scss: { api: 'modern-compiler' } } },
});
