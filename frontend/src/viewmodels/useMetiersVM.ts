import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Metier } from '../models/types';
import { missionService } from '../services/missionService';
import { useApp } from './AppViewModel';

export interface MetierProgress {
  stars: number;
  maxStars: number;
  done: number;   // étapes réussies
  total: number;  // étapes en tout
}

export function metierProgress(m: Metier): MetierProgress {
  const etapes = m.missions.flatMap((mi) => mi.etapes);
  return {
    stars: etapes.reduce((n, e) => n + e.stars, 0),
    maxStars: 3 * etapes.length,
    done: etapes.filter((e) => e.stars > 0).length,
    total: etapes.length,
  };
}

/** Métier « en cours » : commencé mais pas fini ; sinon le premier pas encore commencé ; sinon le premier. */
function currentMetier(metiers: Metier[]): string | null {
  const progress = metiers.map((m) => ({ key: m.key, p: metierProgress(m) }));
  return (
    progress.find(({ p }) => p.done > 0 && p.done < p.total)?.key ??
    progress.find(({ p }) => p.done === 0)?.key ??
    metiers[0]?.key ??
    null
  );
}

/**
 * Vue-modèle de la carte des métiers : missions, étapes, étoiles et déblocages du profil.
 * Sur téléphone, un seul métier est ouvert à la fois (`open`) : par défaut, celui en cours.
 */
export function useMetiersVM() {
  const { profileId } = useApp();
  const [metiers, setMetiers] = useState<Metier[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (profileId === null) return;
    setError(null);
    try {
      const list = await missionService.catalog(profileId);
      setMetiers(list);
      setOpen((o) => o ?? currentMetier(list));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [profileId]);

  useEffect(() => {
    void load();
  }, [load]);

  const progress = useMemo(
    () => Object.fromEntries((metiers ?? []).map((m) => [m.key, metierProgress(m)])) as Record<string, MetierProgress>,
    [metiers],
  );

  return {
    metiers, error, reload: load, progress,
    open, toggle: (key: string) => setOpen((o) => (o === key ? null : key)),
  };
}

export type MetiersVM = ReturnType<typeof useMetiersVM>;
