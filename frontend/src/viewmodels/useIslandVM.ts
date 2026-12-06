import { useCallback, useEffect, useMemo, useState } from 'react';
import { IslandBridge, type IslandNpc } from '../game/IslandScene';
import type { EtapeCard, Metier, MissionCard } from '../models/types';
import { missionService } from '../services/missionService';
import { sfx } from '../services/sfx';
import { useApp } from './AppViewModel';
import { metierProgress } from './useMetiersVM';

/** Une personne de l'île : une étape, avec sa mission et l'étape à finir avant (si elle est fermée). */
export interface IslandStop {
  etape: EtapeCard;
  mission: MissionCard;
  missionNumber: number;
  etapeNumber: number;
  /** Étape précédente, à réussir d'abord quand celle-ci est fermée. */
  before: EtapeCard | null;
  npc: IslandNpc;
}

/**
 * Vue-modèle de l'île vue de près. Une personne par étape, dans l'ordre : on marche jusqu'à elle,
 * elle raconte le contexte, et on accepte la mission. `startEtape` : retour de mission (`?etape=`),
 * on réapparaît devant la personne de cette étape.
 */
export function useIslandVM(metierKey: string, startEtape: string | null) {
  const { profileId, profile } = useApp();
  const bridge = useMemo(() => new IslandBridge(), []);
  const [metier, setMetier] = useState<Metier | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meeting, setMeeting] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (profileId === null) return;
    setError(null);
    try {
      const list = await missionService.catalog(profileId);
      const m = list.find((x) => x.key === metierKey);
      if (!m) throw new Error('Cette île n’existe pas.');
      setMetier(m);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [profileId, metierKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const stops = useMemo<IslandStop[]>(() => {
    if (!metier) return [];
    const flat = metier.missions.flatMap((mission, mi) => mission.etapes.map((etape, ei) => ({ mission, etape, mi, ei })));
    const next = flat.find((x) => x.etape.unlocked && x.etape.stars === 0)?.etape.key;
    return flat.map(({ mission, etape, mi, ei }, i) => ({
      etape, mission, missionNumber: mi + 1, etapeNumber: ei + 1,
      before: i > 0 ? flat[i - 1].etape : null,
      npc: {
        icone: etape.pnj.icone,
        stars: etape.stars,
        state: !etape.unlocked ? 'locked' : etape.key === next ? 'next' : etape.stars > 0 ? 'done' : 'open',
      },
    }));
  }, [metier]);

  useEffect(() => {
    const offs = [
      bridge.on('meet', ({ index }) => {
        setMeeting(index);
        sfx.play('meet');
      }),
      bridge.on('leave', () => setMeeting(null)),
    ];
    return () => offs.forEach((off) => off());
  }, [bridge]);

  // figé au premier chargement : la scène n'est montée qu'une fois
  const [startAt, setStartAt] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (startAt !== undefined || !stops.length) return;
    const i = stops.findIndex((s) => s.etape.key === startEtape);
    setStartAt(i >= 0 ? i : null);
  }, [stops, startAt, startEtape]);

  const setInset = useCallback((bottom: number) => bridge.emit('inset', { bottom }), [bridge]);

  return {
    bridge, error, reload: load, metier, stops,
    /** `undefined` tant que les étapes ne sont pas chargées. */
    startAt,
    avatar: profile?.avatar ?? '🙂',
    progress: metier ? metierProgress(metier) : null,
    /**
     * L'île de départ se parcourt en entier avant de prendre la mer : nombre d'habitants encore à aider
     * (0 : le bateau peut partir).
     */
    mustStay: metier?.ile.depart && !metier.ile.terminee ? stops.filter((s) => s.etape.stars === 0).length : 0,
    meeting: meeting !== null ? stops[meeting] ?? null : null,
    closeMeeting: () => setMeeting(null),
    walkTo: (index: number) => bridge.emit('walkTo', { index }),
    setInset,
  };
}

export type IslandVM = ReturnType<typeof useIslandVM>;
