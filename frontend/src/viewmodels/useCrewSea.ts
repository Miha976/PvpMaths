import { useEffect, useMemo, useState } from 'react';
import { BATEAUX } from '../features';
import type { WorldIsland } from '../game/world';
import type { Metier, RaceState } from '../models/types';
import { missionService } from '../services/missionService';
import { useApp } from './AppViewModel';
import type { DuelVM } from './useDuelVM';
import { islandOf } from './usePracticeSea';
import { loadSea } from './useWorldVM';

/** Les îles du monde (pour choisir la destination de l'équipage) et celle où mon bateau est amarré. */
export function useIslands() {
  const { profileId } = useApp();
  const [metiers, setMetiers] = useState<Metier[] | null>(null);
  const [dock, setDock] = useState<string | null>(null);
  useEffect(() => {
    if (!BATEAUX || profileId === null) return;
    let off = false;
    void Promise.all([missionService.catalog(profileId), loadSea(profileId).catch(() => null)])
      .then(([list, sea]) => {
        if (off) return;
        setMetiers(list);
        setDock(sea?.dock ?? null);
      })
      .catch(() => !off && setMetiers([]));
    return () => {
      off = true;
    };
  }, [profileId]);
  return { metiers, dock };
}

/**
 * La mer de l'équipage : un seul bateau pour tout le monde, du ponton jusqu'à l'île choisie,
 * avec le poursuivant tiré par le serveur. L'avance est commune (voir `rooms.py`).
 */
export function useCrewSea(vm: DuelVM, metiers: Metier[] | null) {
  const room = vm.room;
  const crew = room?.crew ?? null;
  return useMemo(() => {
    if (!room || !crew || !metiers) return null;
    const m = metiers.find((x) => x.key === crew.island);
    const island: WorldIsland = m
      ? islandOf(m)
      : { key: 'large', nom: 'le large', titre: '', icone: '⛵', biome: 'marees', climat: 'soleil', x: 0, y: 0, etoiles: 0, unlocked: true, stars: 0, maxStars: 0 };
    const length = room.totalRounds;
    const done = room.status === 'finished';
    // pendant la question, le bateau attend à la bouée précédente ; il la passe à la correction
    const position = done ? length : Math.min(length - 1, room.status === 'question' ? room.roundIndex - 1 : room.roundIndex);
    const move = vm.reveal?.crew?.move ?? 0;
    const caught = crew.gap === 0 && !done;
    const events: string[] = [];
    if (done) events.push('arrivee');
    else if (caught && move < 0) events.push('rattrape');
    const race: RaceState = {
      length,
      position: Math.max(0, position),
      boat: crew.gap >= crew.maxGap ? 'hors-bord' : 'voilier',
      gap: crew.gap,
      maxGap: crew.maxGap,
      phase: done ? 'arrivee' : caught ? 'relance' : 'traversee',
      relanceLeft: 0,
      penalties: 0,
      stars: 0,
      events,
    };
    const rival = crew.rival;
    const label = `L'équipage navigue vers ${island.nom}${rival ? `, ${rival.nom} derrière` : ''}.`;
    return { island, rival, race, label };
  }, [room, crew, metiers, vm.reveal]);
}
