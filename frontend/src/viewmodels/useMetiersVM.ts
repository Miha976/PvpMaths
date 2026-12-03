import { useCallback, useEffect, useState } from 'react';
import type { Metier } from '../models/types';
import { missionService } from '../services/missionService';
import { useApp } from './AppViewModel';

/** Vue-modèle de la carte des métiers : missions, étapes, étoiles et déblocages du profil. */
export function useMetiersVM() {
  const { profileId } = useApp();
  const [metiers, setMetiers] = useState<Metier[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (profileId === null) return;
    setError(null);
    try {
      setMetiers(await missionService.catalog(profileId));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [profileId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { metiers, error, reload: load };
}

export type MetiersVM = ReturnType<typeof useMetiersVM>;
