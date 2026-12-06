import { useCallback, useEffect, useState } from 'react';
import type { ChallengeList, FriendStats, FriendsState } from '../models/types';
import { localDay } from '../services/localDay';
import { profileService } from '../services/profileService';
import { useApp } from './AppViewModel';

/** « aujourd'hui », « hier », « il y a 3 jours »… à partir d'un jour AAAA-MM-JJ. */
export function lastPlayed(day: string | null): string {
  if (!day) return 'n’a pas encore joué';
  const days = Math.round((Date.parse(localDay()) - Date.parse(day)) / 86_400_000);
  if (days <= 0) return 'a joué aujourd’hui';
  if (days === 1) return 'a joué hier';
  return `a joué il y a ${days} jours`;
}

/** Mes amis : mon code, ajouter un ami avec son code, les demandes à accepter. */
export function useFriendsVM() {
  const { profileId } = useApp();
  const [state, setState] = useState<FriendsState | null>(null);
  const [challenges, setChallenges] = useState<ChallengeList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // la liste se met à jour toute seule : une demande acceptée de l'autre côté apparaît sans recharger
  useEffect(() => {
    if (profileId === null) return;
    const load = () => Promise.all([
      profileService.friends(profileId).then(setState),
      profileService.challenges(profileId).then(setChallenges),
    ]).catch((e: Error) => setError(e.message));
    void load();
    const timer = window.setInterval(() => document.visibilityState === 'visible' && void load(), 20_000);
    const onShow = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [profileId]);

  const run = useCallback(async (action: () => Promise<FriendsState>, done?: string) => {
    setBusy(true);
    try {
      setState(await action());
      if (done) setMessage({ ok: true, text: done });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }, []);

  const add = useCallback(async () => {
    if (profileId === null || busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await profileService.addFriend(profileId, code);
      setState(r);
      setCode('');
      setMessage({
        ok: true,
        text: r.statut === 'amis'
          ? `${r.ami.pseudo} et toi êtes maintenant amis !`
          : `Demande envoyée ! ${r.ami.pseudo} doit l’accepter dans son jeu.`,
      });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }, [profileId, code, busy]);

  return {
    state, challenges, error, code, message, busy,
    // le code s'écrit en majuscules, avec un tiret au milieu : K7P-2QX
    setCode: (v: string) => {
      const raw = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      setCode(raw.length > 3 ? `${raw.slice(0, 3)}-${raw.slice(3)}` : raw);
    },
    canAdd: code.replace('-', '').length === 6 && !busy,
    add,
    accept: (fid: number, pseudo: string) =>
      profileId !== null && void run(() => profileService.acceptFriend(profileId, fid), `${pseudo} et toi êtes maintenant amis !`),
    remove: (fid: number) => profileId !== null && void run(() => profileService.removeFriend(profileId, fid)),
  };
}

export type FriendsVM = ReturnType<typeof useFriendsVM>;

/** La fiche d'un ami, à côté de la mienne. */
export function useFriendVM(fid: number) {
  const { profileId } = useApp();
  const [stats, setStats] = useState<FriendStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (profileId === null) return;
    profileService.friend(profileId, fid).then(setStats).catch((e: Error) => setError(e.message));
  }, [profileId, fid]);
  const remove = async () => {
    if (profileId !== null) await profileService.removeFriend(profileId, fid);
  };
  return { stats, error, remove };
}
