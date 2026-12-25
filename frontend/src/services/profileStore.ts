import { getServerUrl, isNative } from './serverConfig';
import { storage } from './storage';

/**
 * Profils enregistrés SUR CET APPAREIL.
 * En ligne, le serveur ne liste jamais les profils : chaque appareil garde les siens,
 * avec le jeton secret qui prouve qu'il en est propriétaire.
 */
export interface LocalProfile {
  id: number;
  token: string | null; // null : profil choisi sur un serveur de la maison (pas de jeton)
  pseudo: string;
  avatar: string;
}

const KEY = 'localProfiles';

export const profileStore = {
  async list(): Promise<LocalProfile[]> {
    try {
      return JSON.parse((await storage.get(KEY)) ?? '[]') as LocalProfile[];
    } catch {
      return [];
    }
  },
  async upsert(p: LocalProfile): Promise<LocalProfile[]> {
    const all = await this.list();
    const existing = all.find((x) => x.id === p.id);
    const next = [...all.filter((x) => x.id !== p.id), { ...p, token: p.token ?? existing?.token ?? null }].sort((a, b) => a.pseudo.localeCompare(b.pseudo));
    await storage.set(KEY, JSON.stringify(next));
    return next;
  },
  async remove(id: number): Promise<LocalProfile[]> {
    const next = (await this.list()).filter((x) => x.id !== id);
    await storage.set(KEY, JSON.stringify(next));
    return next;
  },
};

/** Code de profil à recopier sur un autre appareil : « 42-K7PQ-M3XZ-9ABC ». */
export function formatProfileCode(id: number, token: string): string {
  return `${id}-${token.match(/.{1,4}/g)!.join('-')}`;
}

export function parseProfileCode(code: string): { id: number; token: string } | null {
  const m = code.trim().toUpperCase().replace(/\s+/g, '').match(/^(\d+)-?([A-Z0-9-]{12,16})$/);
  if (!m) return null;
  const token = m[2].replace(/-/g, '');
  return token.length === 12 ? { id: Number(m[1]), token } : null;
}

/**
 * Lien qui ajoute le profil sur un autre appareil (QR code ou partage) : `…/#/rejoindre?code=42-K7PQ-M3XZ-9ABC`.
 * Le code est après le `#` : le navigateur ne l'envoie jamais au serveur, il n'apparaît pas dans ses journaux.
 * Dans l'app Android, le lien pointe vers le serveur, qui sert aussi la version web.
 */
export function profileLink(id: number, token: string): string {
  const base = (isNative && getServerUrl()) || `${window.location.origin}${window.location.pathname}`.replace(/\/+$/, '');
  return `${base}/#/rejoindre?code=${formatProfileCode(id, token)}`;
}
