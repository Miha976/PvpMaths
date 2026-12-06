import { useEffect, useState } from 'react';
import type { CrewSlot, CrewSlotFound } from '../models/types';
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
  /** Les îles trouvées (habitant à bord ou à recruter) ; les autres ne sont que comptées. */
  const found = slots?.filter((s): s is CrewSlotFound => s.ile.trouvee) ?? [];
  const toFind = slots?.filter((s) => !s.ile.trouvee && s.ile.unlocked).length ?? 0;
  const inFog = slots?.filter((s) => !s.ile.unlocked).length ?? 0;
  return { slots, aboard, found, toFind, inFog, error };
}
