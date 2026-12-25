import { useEffect, useMemo, useRef, useState } from 'react';
import { BATEAUX } from '../features';
import type { WorldIsland } from '../game/world';
import type { Metier, PracticeMode, RaceState } from '../models/types';
import { missionService } from '../services/missionService';
import { useApp } from './AppViewModel';
import type { PracticeVM } from './usePracticeVM';
import { loadSea } from './useWorldVM';

export interface PracticeSea {
  island: WorldIsland;
  rival: { nom: string; icone: string } | null;
  race: RaceState;
  label: string;
  /** Une nouvelle scène à chaque session (Rejouer repart du ponton). */
  sceneKey: string;
}

/** Longueur de la course en chrono : on ne sait pas combien de questions tiendront dans la minute. */
const CHRONO_LENGTH = 25;
const MAX_GAP = 3;

/** Qui suit le bateau, selon le mode. Les modes de révision se jouent en mer calme. */
function rivalOf(mode: PracticeMode, home: Metier | undefined): PracticeSea['rival'] {
  if (mode === 'daily') return { nom: 'Le courant', icone: '🌊' };
  if (mode === 'chrono') return { nom: 'La nuit', icone: '🌙' };
  if (mode === 'training') {
    const p = home?.missions[0]?.poursuivant;
    return p ? { nom: p.nom, icone: p.icone } : { nom: 'La tempête', icone: '⛈️' };
  }
  return null; // review, épave, carnet
}

export function islandOf(m: Metier): WorldIsland {
  return {
    key: m.key, nom: m.ile.nom, titre: m.titre, icone: m.icone, biome: m.ile.biome, climat: m.ile.climat,
    x: m.ile.x, y: m.ile.y, etoiles: m.ile.etoiles, unlocked: m.ile.unlocked, stars: 0, maxStars: 0,
  };
}

/**
 * La mer des modes d'entraînement : purement décorative, jamais punitive.
 * On tourne autour de l'île où le bateau est amarré (celle d'arrivée pour un carnet de bord).
 * Une bonne réponse donne de l'avance, une erreur en reprend ; être rattrapé ne coûte rien.
 */
export function usePracticeSea(vm: PracticeVM, skill?: string): PracticeSea | null {
  const { profileId } = useApp();
  const [metiers, setMetiers] = useState<Metier[] | null>(null);
  const [dock, setDock] = useState<string | null>(null);
  const [gap, setGap] = useState(MAX_GAP - 1);
  const [session, setSession] = useState(0);
  const seen = useRef<string | null>(null);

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

  // nouvelle session : on repart du ponton avec un peu d'avance
  useEffect(() => {
    if (vm.phase === 'loading') {
      setGap(MAX_GAP - 1);
      seen.current = null;
      setSession((n) => n + 1);
    }
  }, [vm.phase]);

  // chaque réponse fait bouger l'écart (une seule fois par question)
  const r = vm.result;
  useEffect(() => {
    if (!r || !vm.question || seen.current === vm.question.id) return;
    seen.current = vm.question.id;
    if (vm.mode === 'chrono') return; // en chrono, seule l'heure qui tourne fait tomber la nuit
    setGap((g) => (r.correct ? Math.min(MAX_GAP, g + 1) : Math.max(0, g - 1)));
  }, [r, vm.question, vm.mode]);

  return useMemo(() => {
    if (!metiers) return null;
    const target = vm.mode === 'carnet' ? skill?.split(':')[1] : dock;
    const home = metiers.find((m) => m.key === target && m.ile.unlocked) ?? metiers.find((m) => m.ile.unlocked) ?? metiers[0];
    const fallback: WorldIsland = {
      key: 'large', nom: 'le large', titre: '', icone: '⛵', biome: 'marees', climat: 'soleil',
      x: 0, y: 0, etoiles: 0, unlocked: true, stars: 0, maxStars: 0,
    };
    const island = home ? islandOf(home) : fallback;
    const rival = rivalOf(vm.mode, home);
    const length = vm.mode === 'chrono' ? CHRONO_LENGTH : Math.max(1, vm.total ?? 10);
    const done = vm.phase === 'done';
    const position = done ? length : Math.min(vm.stats.answered, length - 1);
    const caught = !!rival && gap === 0 && !done;
    const events: string[] = [];
    if (done) events.push('arrivee');
    else if (caught && r && !r.correct) events.push('rattrape');
    const race: RaceState = {
      length,
      position,
      boat: vm.stats.answered === 0 ? null : vm.stats.streak >= 3 ? 'hors-bord' : 'voilier',
      gap: rival ? gap : MAX_GAP,
      maxGap: MAX_GAP,
      phase: done ? 'arrivee' : caught ? 'relance' : 'traversee',
      relanceLeft: 0,
      penalties: 0,
      stars: 0,
      events,
    };
    const label = rival
      ? `En mer autour de ${island.nom}, ${rival.nom} derrière toi.`
      : `En mer calme autour de ${island.nom}.`;
    return { island, rival, race, label, sceneKey: `${vm.mode}:${session}` };
  }, [metiers, dock, vm.mode, vm.total, vm.phase, vm.stats.answered, vm.stats.streak, gap, r, skill, session]);
}
