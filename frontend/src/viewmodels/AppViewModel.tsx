import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Profile } from '../models/types';
import { onSlowServer, setProfileToken } from '../services/apiClient';
import { findFirstServer, probe } from '../services/lanDiscovery';
import { profileService } from '../services/profileService';
import { profileStore, type LocalProfile } from '../services/profileStore';
import { defaultNativeServer, isNative, normalizeServerUrl, setServerUrl } from '../services/serverConfig';
import { storage } from '../services/storage';

/** État du lien avec le serveur de la maison (Android uniquement). */
export type Connection = 'unknown' | 'ok' | 'searching' | 'lost';

/**
 * Vue-modèle racine : serveur utilisé, mode (en ligne / maison), profils de cet appareil
 * et profil actif. Les écrans y accèdent via useApp() et ne parlent jamais au stockage.
 */
interface AppVM {
  ready: boolean;
  connection: Connection;
  rediscover: () => Promise<void>;
  serverUrl: string;
  needsServer: boolean;
  /** true : serveur en ligne (profils privés, jeux avec n'importe qui) ; false : serveur de la maison */
  publicMode: boolean;
  serverWaking: boolean;
  localProfiles: LocalProfile[];
  profileId: number | null;
  profileToken: string | null;
  profile: Profile | null;
  profileError: string | null;
  selectProfile: (p: LocalProfile | null) => Promise<void>;
  forgetProfile: (id: number) => Promise<void>;
  refreshProfile: () => Promise<void>;
  saveServerUrl: (url: string) => Promise<void>;
}

const Ctx = createContext<AppVM | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [serverUrl, setUrl] = useState('');
  const [publicMode, setPublicMode] = useState(false);
  const [serverWaking, setServerWaking] = useState(false);
  const [localProfiles, setLocalProfiles] = useState<LocalProfile[]>([]);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [profileToken, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [connection, setConnection] = useState<Connection>('unknown');

  useEffect(() => onSlowServer(setServerWaking), []);

  useEffect(() => {
    (async () => {
      const [saved, pid, profiles] = await Promise.all([
        storage.get('serverUrl'), storage.get('profileId'), profileStore.list(),
      ]);
      const url = saved ?? (isNative ? defaultNativeServer : '');
      setUrl(url);
      setServerUrl(url);
      setLocalProfiles(profiles);
      const active = profiles.find((p) => String(p.id) === pid);
      if (active) {
        setProfileId(active.id);
        setToken(active.token);
        setProfileToken(active.token);
      } else if (pid) {
        setProfileId(Number(pid)); // profil choisi sur un serveur de la maison (v1)
      }
      setReady(true);
    })();
  }, []);

  // mode du serveur ; la requête réveille aussi un hébergement gratuit endormi
  useEffect(() => {
    if (!ready || (isNative && !serverUrl)) return;
    profileService.serverInfo().then((i) => setPublicMode(!!i.public)).catch(() => undefined);
  }, [ready, serverUrl]);

  const forgetProfile = useCallback(async (id: number) => {
    setLocalProfiles(await profileStore.remove(id));
    if (id === profileId) {
      await storage.set('profileId', null);
      setProfileToken(null);
      setToken(null);
      setProfile(null);
      setProfileId(null);
    }
  }, [profileId]);

  const refreshProfile = useCallback(async () => {
    if (profileId === null) {
      setProfile(null);
      return;
    }
    try {
      const p = await profileService.get(profileId);
      setProfile(p);
      setProfileError(null);
      setLocalProfiles(await profileStore.upsert({ id: p.id, token: profileToken, pseudo: p.pseudo, avatar: p.avatar }));
    } catch (e) {
      const err = e as Error & { status?: number };
      // profil supprimé, ou appareil qui n'a plus le bon code : on l'oublie sur cet appareil
      if (err.status === 404 || err.status === 403) await forgetProfile(profileId);
      setProfileError(err.message);
    }
  }, [profileId, profileToken, forgetProfile]);

  useEffect(() => {
    if (ready) void refreshProfile();
  }, [ready, refreshProfile, serverUrl]);

  const selectProfile = useCallback(async (p: LocalProfile | null) => {
    await storage.set('profileId', p === null ? null : String(p.id));
    if (p) setLocalProfiles(await profileStore.upsert(p));
    setProfileToken(p?.token ?? null);
    setToken(p?.token ?? null);
    setProfile(null);
    setProfileId(p?.id ?? null);
  }, []);

  const saveServerUrl = useCallback(async (raw: string) => {
    const url = normalizeServerUrl(raw);
    await storage.set('serverUrl', url || null);
    setServerUrl(url);
    setUrl(url);
    if (url) setConnection('ok');
  }, []);

  /**
   * Serveur de la maison dont l'adresse ne répond plus (IP changée en partage de connexion…) :
   * on le cherche sur le réseau local et on bascule tout seul s'il est trouvé.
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
    // un serveur en ligne (https) peut dormir jusqu'à une minute : pas de recherche locale pour lui
    if (serverUrl.startsWith('https://')) {
      setConnection('ok');
      return;
    }
    (async () => {
      if (await probe(serverUrl, 2500)) setConnection('ok');
      else await rediscover();
    })();
  }, [ready, serverUrl, connection, rediscover]);

  const value = useMemo<AppVM>(
    () => ({
      ready, connection, rediscover, serverUrl, needsServer: isNative && !serverUrl, publicMode, serverWaking,
      localProfiles, profileId, profileToken, profile, profileError,
      selectProfile, forgetProfile, refreshProfile, saveServerUrl,
    }),
    [ready, connection, rediscover, serverUrl, publicMode, serverWaking, localProfiles, profileId, profileToken,
      profile, profileError, selectProfile, forgetProfile, refreshProfile, saveServerUrl],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppVM {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp doit être utilisé dans <AppProvider>');
  return ctx;
}
