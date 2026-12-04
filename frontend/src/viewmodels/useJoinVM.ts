import { useCallback, useEffect, useState } from 'react';
import type { Profile } from '../models/types';
import { profileService } from '../services/profileService';
import { parseProfileCode } from '../services/profileStore';
import { useApp } from './AppViewModel';

/**
 * Lien ou QR code d'un profil (`/#/rejoindre?code=…`) : on vérifie le code auprès du serveur,
 * on montre à qui il appartient, puis l'enfant confirme pour l'ajouter sur cet appareil.
 */
export function useJoinVM(code: string | null) {
  const { selectProfile, profileId } = useApp();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const parsed = code ? parseProfileCode(code) : null;

  useEffect(() => {
    if (!parsed) {
      setError('Ce lien ne contient pas de code de profil valable.');
      return;
    }
    let cancelled = false;
    profileService.claim(parsed.id, parsed.token)
      .then((p) => !cancelled && setProfile(p))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
    // le code ne change pas pendant la vie de l'écran
  }, [code]);

  const join = useCallback(async () => {
    if (!parsed || !profile) return;
    setJoining(true);
    await selectProfile({ id: profile.id, token: parsed.token, pseudo: profile.pseudo, avatar: profile.avatar });
  }, [parsed, profile, selectProfile]);

  return { profile, error, joining, join, alreadyActive: profile !== null && profile.id === profileId };
}
