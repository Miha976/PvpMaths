import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Profile } from '../models/types';
import { findFirstServer, probe } from '../services/lanDiscovery';
import { profileService } from '../services/profileService';
import { isNative, normalizeServerUrl, setServerUrl } from '../services/serverConfig';
import { storage } from '../services/storage';

/**
 * Vue-modèle racine : profil actif sur cet appareil + adresse du serveur.
 * Les écrans y accèdent via useApp() et ne parlent jamais directement au stockage.
 */
/** État du lien avec le serveur (Android uniquement : sur le web, le serveur sert la page). */
export type Connection = 'unknown' | 'ok' | 'searching' | 'lost';

interface AppVM {
  ready: boolean;
  connection: Connection;
  rediscover: () => Promise<void>;
  serverUrl: string;
  needsServer: boolean;
  profileId: number | null;
  profile: Profile | null;
  profileError: string | null;
  selectProfile: (id: number | null) => Promise<void>;
  refreshProfile: () => Promise<void>;
  saveServerUrl: (url: string) => Promise<void>;
}

const Ctx = createContext<AppVM | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [serverUrl, setUrl] = useState('');
  const [profileId, setProfileId] = useState<number | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [connection, setConnection] = useState<Connection>('unknown');

  useEffect(() => {
    (async () => {
      const [url, pid] = await Promise.all([storage.get('serverUrl'), storage.get('profileId')]);
      if (url) {
        setUrl(url);
        setServerUrl(url);
      }
      if (pid) setProfileId(Number(pid));
      setReady(true);
    })();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (profileId === null) {
      setProfile(null);
      return;
    }
    try {
      setProfile(await profileService.get(profileId));
      setProfileError(null);
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 404) {
        setProfileId(null);
        await storage.set('profileId', null);
      }
      setProfileError(err.message);
    }
  }, [profileId]);

  useEffect(() => {
    if (ready) void refreshProfile();
  }, [ready, refreshProfile, serverUrl]);

  const selectProfile = useCallback(async (id: number | null) => {
    await storage.set('profileId', id === null ? null : String(id));
    setProfile(null);
    setProfileId(id);
  }, []);

  const saveServerUrl = useCallback(async (raw: string) => {
    const url = normalizeServerUrl(raw);
    await storage.set('serverUrl', url || null);
    setServerUrl(url);
    setUrl(url);
    if (url) setConnection('ok');
  }, []);

  /**
   * L'adresse enregistrée ne répond plus (IP changée en partage de connexion, box redémarrée…) :
   * on cherche le serveur sur le réseau et on bascule tout seul s'il est trouvé.
   */
  const rediscover = useCallback(async () => {
    setConnection('searching');
    const found = await findFirstServer();
    if (found) {
      await saveServerUrl(found.url);
      setConnection('ok');
    } else {
      setConnection('lost');
    }
  }, [saveServerUrl]);

  useEffect(() => {
    if (!ready || !isNative || !serverUrl || connection !== 'unknown') return;
    (async () => {
      if (await probe(serverUrl, 2500)) setConnection('ok');
      else await rediscover();
    })();
  }, [ready, serverUrl, connection, rediscover]);

  const value = useMemo<AppVM>(
    () => ({
      ready, connection, rediscover, serverUrl, needsServer: isNative && !serverUrl, profileId, profile, profileError,
      selectProfile, refreshProfile, saveServerUrl,
    }),
    [ready, connection, rediscover, serverUrl, profileId, profile, profileError, selectProfile, refreshProfile, saveServerUrl],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppVM {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp doit être utilisé dans <AppProvider>');
  return ctx;
}
