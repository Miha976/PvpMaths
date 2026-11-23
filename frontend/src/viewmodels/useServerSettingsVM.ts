import { useState } from 'react';
import { profileService } from '../services/profileService';
import { getServerUrl, isNative, normalizeServerUrl, setServerUrl } from '../services/serverConfig';
import { useApp } from './AppViewModel';

export function useServerSettingsVM() {
  const { serverUrl, saveServerUrl } = useApp();
  const [draft, setDraft] = useState(serverUrl);
  const [status, setStatus] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [message, setMessage] = useState<string | null>(null);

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
      setMessage(`Aucun serveur PvpMaths à l'adresse ${url || '(vide)'}. Vérifie l'adresse affichée par le serveur et que les deux appareils sont sur le même Wi-Fi.`);
    }
  }

  return { draft, setDraft, status, message, testAndSave, isNative, current: serverUrl };
}
