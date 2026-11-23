import { useEffect, useMemo, useState } from 'react';
import type { Mistake } from '../models/types';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';

export function useProgressVM() {
  const { profile, profileId, refreshProfile } = useApp();
  const [mistakes, setMistakes] = useState<Mistake[]>([]);

  useEffect(() => {
    void refreshProfile();
    if (profileId !== null) profileService.mistakes(profileId).then(setMistakes).catch(() => setMistakes([]));
  }, [profileId, refreshProfile]);

  // 14 derniers jours, y compris les jours sans activité
  const days = useMemo(() => {
    const byDay = new Map((profile?.history ?? []).map((h) => [h.day, h]));
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (13 - i));
      const key = d.toISOString().slice(0, 10);
      const h = byDay.get(key);
      return {
        key,
        label: d.toLocaleDateString('fr-FR', { weekday: 'narrow' }),
        full: d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }),
        answered: h?.answered ?? 0,
        correct: h?.correct ?? 0,
      };
    });
  }, [profile?.history]);

  const maxDay = Math.max(10, ...days.map((d) => d.answered));
  const accuracy = profile && profile.total_answered ? Math.round((100 * profile.total_correct) / profile.total_answered) : null;

  return { profile, mistakes, days, maxDay, accuracy };
}
