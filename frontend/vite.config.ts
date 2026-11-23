import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En dev, Vite redirige l'API et Socket.IO vers le serveur Flask local.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
  css: { preprocessorOptions: { scss: { api: 'modern-compiler' } } },
});
