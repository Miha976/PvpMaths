import { useCallback, useEffect, useRef, useState } from 'react';
import { discoverServers, discoveryAvailable, type FoundServer } from '../services/lanDiscovery';
import { profileService } from '../services/profileService';
import { getServerUrl, isNative, normalizeServerUrl, setServerUrl } from '../services/serverConfig';
import { useApp } from './AppViewModel';

export function useServerSettingsVM() {
  const { serverUrl, saveServerUrl, needsServer } = useApp();
  const [draft, setDraft] = useState(serverUrl);
  const [status, setStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [found, setFound] = useState<FoundServer[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const signalRef = useRef({ cancelled: false });

  async function testAndSave() {
    const url = normalizeServerUrl(draft);
    setStatus('testing');
    const previous = getServerUrl();
    setServerUrl(url);
    try {
      await profileService.health();
      await saveServerUrl(url);
      setDraft(url);
      setStatus('ok');
      setMessage('Connexion réussie, adresse enregistrée.');
    } catch {
      setServerUrl(previous);
      setStatus('error');
      setMessage(`Aucun serveur PvpMaths à l'adresse ${url || '(vide)'}. Vérifie l'adresse affichée par le serveur et que les deux appareils sont sur le même réseau.`);
    }
  }

  const choose = useCallback(
    async (server: FoundServer) => {
      signalRef.current.cancelled = true;
      await saveServerUrl(server.url);
      setDraft(server.url);
      setStatus('ok');
      setMessage(`Connecté à ${server.name}.`);
    },
    [saveServerUrl],
  );

  const search = useCallback(async () => {
    if (!discoveryAvailable) return;
    signalRef.current.cancelled = true;
    const signal = { cancelled: false };
    signalRef.current = signal;
    setFound([]);
    setSearching(true);
    const all = await discoverServers((s) => setFound((list) => [...list, s]), signal);
    if (signal.cancelled) return;
    setSearching(false);
    setSearched(true);
    // premier lancement avec un seul serveur trouvé : on s'y connecte sans rien demander
    if (needsServer && all.length === 1) await choose(all[0]);
  }, [needsServer, choose]);

  useEffect(() => {
    void search();
    return () => {
      signalRef.current.cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    draft, setDraft, status, message, testAndSave, isNative, current: serverUrl,
    discovery: discoveryAvailable, found, searching, searched, search, choose,
  };
}
