import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'fr.pvpmaths.app',
  appName: 'PvpMaths',
  webDir: 'dist',
  server: {
    // L'app est servie en http://localhost : elle peut ainsi joindre le serveur
    // de la maison en http://192.168.x.x:5000 sans blocage "mixed content".
    androidScheme: 'http',
    cleartext: true,
  },
  android: { allowMixedContent: true },
};

export default config;
