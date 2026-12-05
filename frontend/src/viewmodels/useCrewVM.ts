import { useEffect, useState } from 'react';
import type { CrewSlot } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';

/** L'équipage : une place par île ; on recrute le membre de l'île en réussissant toutes ses étapes. */
export function useCrewVM() {
  const { profileId } = useApp();
  const [slots, setSlots] = useState<CrewSlot[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profileId == null) return;
    profileService.crew(profileId).then(setSlots).catch(() => setError('Impossible de voir l’équipage (pas de connexion).'));
  }, [profileId]);

  const aboard = slots?.filter((s) => s.recruited) ?? [];
  return { slots, aboard, error };
}
