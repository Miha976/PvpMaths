import { Preferences } from '@capacitor/preferences';

/** Stockage clé/valeur persistant (SharedPreferences sur Android, localStorage sur le web). */
export const storage = {
  async get(key: string): Promise<string | null> {
    return (await Preferences.get({ key })).value;
  },
  async set(key: string, value: string | null): Promise<void> {
    if (value === null) await Preferences.remove({ key });
    else await Preferences.set({ key, value });
  },
};
