import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    // PWA : installable sur l'écran d'accueil, interface mise en cache pour s'ouvrir instantanément
    // (même quand le serveur gratuit est encore en train de se réveiller).
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'PvpMaths',
        short_name: 'PvpMaths',
        description: 'Maths de CM2 en jouant : entraînement adaptatif, défi chrono et duels.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#F5F8FD',
        theme_color: '#2F6BFF',
        categories: ['education', 'games', 'kids'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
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
