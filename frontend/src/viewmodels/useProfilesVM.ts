import { useCallback, useEffect, useState } from 'react';
import type { ProfileSummary } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';

const FALLBACK_AVATARS = ['🦊', '🐼', '🐯', '🐸', '🐙', '🦁', '🐢', '🦄', '🐬', '🦉', '🐝', '🚀'];

export function useProfilesVM() {
  const { selectProfile, serverUrl } = useApp();
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [avatars, setAvatars] = useState<string[]>(FALLBACK_AVATARS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pseudo, setPseudo] = useState('');
  const [avatar, setAvatar] = useState(FALLBACK_AVATARS[0]);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, av] = await Promise.all([profileService.list(), profileService.avatars()]);
      setProfiles(list);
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
      await selectProfile(p.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCreating(false);
    }
  }, [pseudo, avatar, selectProfile]);

  return {
    profiles, avatars, loading, error, pseudo, avatar, creating,
    canCreate: pseudo.trim().length >= 2 && !creating,
    setPseudo, setAvatar, create, reload: load,
    choose: (id: number) => selectProfile(id),
  };
}
