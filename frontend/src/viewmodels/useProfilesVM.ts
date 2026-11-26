import { useCallback, useEffect, useState } from 'react';
import { profileService } from '../services/profileService';
import { parseProfileCode, type LocalProfile } from '../services/profileStore';
import { useApp } from './AppViewModel';

const FALLBACK_AVATARS = ['🦊', '🐼', '🐯', '🐸', '🐙', '🦁', '🐢', '🦄', '🐬', '🦉', '🐝', '🚀'];

/**
 * Écran « Qui joue ? ».
 * - En ligne : uniquement les profils enregistrés sur cet appareil (+ import par code de profil).
 * - À la maison : en plus, tous les profils du serveur familial.
 */
export function useProfilesVM() {
  const { selectProfile, serverUrl, publicMode, localProfiles } = useApp();
  const [serverProfiles, setServerProfiles] = useState<LocalProfile[]>([]);
  const [avatars, setAvatars] = useState<string[]>(FALLBACK_AVATARS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pseudo, setPseudo] = useState('');
  const [avatar, setAvatar] = useState(FALLBACK_AVATARS[0]);
  const [creating, setCreating] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, av] = await Promise.all([profileService.list(), profileService.avatars()]);
      setServerProfiles(list.map((p) => ({ id: p.id, token: null, pseudo: p.pseudo, avatar: p.avatar })));
      setAvatars(av);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, serverUrl]);

  const create = useCallback(async () => {
    setCreating(true);
    try {
      const p = await profileService.create(pseudo, avatar);
      setPseudo('');
      await selectProfile({ id: p.id, token: p.token, pseudo: p.pseudo, avatar: p.avatar });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreating(false);
    }
  }, [pseudo, avatar, selectProfile]);

  const importProfile = useCallback(async () => {
    const parsed = parseProfileCode(importCode);
    if (!parsed) {
      setError('Ce code ne ressemble pas à un code de profil (exemple : 42-K7PQ-M3XZ-9ABC).');
      return;
    }
    setImporting(true);
    try {
      const p = await profileService.claim(parsed.id, parsed.token);
      setImportCode('');
      await selectProfile({ id: p.id, token: parsed.token, pseudo: p.pseudo, avatar: p.avatar });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setImporting(false);
    }
  }, [importCode, selectProfile]);

  // profils de l'appareil d'abord, puis (à la maison) ceux du serveur qui n'y sont pas déjà
  const known = new Set(localProfiles.map((p) => p.id));
  const profiles = publicMode ? localProfiles : [...localProfiles, ...serverProfiles.filter((p) => !known.has(p.id))];

  return {
    profiles, avatars, loading, error, pseudo, avatar, creating, publicMode,
    canCreate: pseudo.trim().length >= 2 && !creating,
    setPseudo, setAvatar, create, reload: load,
    importCode, setImportCode, importing, importProfile,
    choose: (p: LocalProfile) => selectProfile(p),
  };
}
