import { useEffect, useState } from 'react';
import type { DailyStatus } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';

/** État du défi du jour pour le joueur courant (rechargé à chaque affichage de l'accueil). */
export function useDailyVM() {
  const { profileId } = useApp();
  const [status, setStatus] = useState<DailyStatus | null>(null);
  useEffect(() => {
    if (profileId === null) return;
    let alive = true;
    profileService.daily(profileId).then((s) => alive && setStatus(s)).catch(() => alive && setStatus(null));
    return () => {
      alive = false;
    };
  }, [profileId]);
  return status;
}
