import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

/**
 * Le moteur des voix Piper (ONNX Runtime + phonémiseur espeak-ng), servi dans `piper/` tel que livré
 * par ses paquets : en développement il est lu dans node_modules, à la construction il est copié.
 */
const PIPER_RUNTIME: Record<string, string> = {
  'ort.wasm-core.min.js': 'onnxruntime-web/dist/ort.wasm-core.min.js',
  'ort-wasm-simd.wasm': 'onnxruntime-web/dist/ort-wasm-simd.wasm',
  'piper_phonemize.js': '@diffusionstudio/piper-wasm/build/piper_phonemize.js',
  'piper_phonemize.wasm': '@diffusionstudio/piper-wasm/build/piper_phonemize.wasm',
  'piper_phonemize.data': '@diffusionstudio/piper-wasm/build/piper_phonemize.data',
};
const nodeModule = (p: string) => fileURLToPath(new URL(`./node_modules/${p}`, import.meta.url));
const TYPES: Record<string, string> = { js: 'text/javascript', wasm: 'application/wasm', data: 'application/octet-stream' };

function piperRuntime(): Plugin {
  return {
    name: 'pvpmaths-piper-runtime',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url?.match(/\/piper\/([^?]+)/);
        const src = m && PIPER_RUNTIME[m[1]];
        if (!src) return next();
        res.setHeader('Content-Type', TYPES[m![1].split('.').pop()!]);
        res.end(readFileSync(nodeModule(src)));
      });
    },
    generateBundle() {
      for (const [name, src] of Object.entries(PIPER_RUNTIME)) {
        this.emitFile({ type: 'asset', fileName: `piper/${name}`, source: readFileSync(nodeModule(src)) });
      }
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    piperRuntime(),
    // PWA : installable sur l'écran d'accueil, interface mise en cache pour s'ouvrir instantanément
    // (même quand le serveur gratuit est encore en train de se réveiller).
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'AnliQuiz',
        short_name: 'AnliQuiz',
        description: 'Mayotte et les maths en jouant : géographie, lieux, histoire et calcul, seul ou à plusieurs.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        // un lien de l'appli (une invitation à un duel) s'ouvre dans l'appli installée quand le système le permet
        handle_links: 'preferred',
        launch_handler: { client_mode: ['navigate-existing', 'auto'] },
        orientation: 'any',
        background_color: '#E9F7F6',
        theme_color: '#12A3A8',
        categories: ['education', 'games', 'kids'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // le moteur des voix Piper (≈ 29 Mo) n'est rangé dans le cache que si on télécharge une voix
        globIgnores: ['piper/**'],
        navigateFallback: 'index.html',
        // l'API et le temps réel ne passent jamais par le cache
        navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//],
        cleanupOutdatedCaches: true,
        // le moteur de jeu (Phaser, chargé seulement sur la carte du monde) dépasse la limite par défaut de 2 Mo
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  base: './',
  // seul le morceau du jeu (Phaser) est gros, et il n'est chargé qu'en ouvrant la carte du monde
  build: { chunkSizeWarningLimit: 2000 },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
  css: { preprocessorOptions: { scss: { api: 'modern-compiler' } } },
});
