import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WorldBridge, type Point, type WorldInit, type WorldIsland } from '../game/world';
import type { Metier } from '../models/types';
import { missionService } from '../services/missionService';
import { storage } from '../services/storage';
import { useApp } from './AppViewModel';
import { metierProgress } from './useMetiersVM';

/** Ce qu'on retient du monde, par profil et sur l'appareil : où est le bateau. */
interface SavedSea {
  x: number;
  y: number;
  dock: string | null;
}

const seaKey = (profileId: number) => `pvpmaths.monde.${profileId}`;

/**
 * Vue-modèle de l'archipel. Il charge les métiers (îles, étoiles, déblocages), prépare les données
 * du jeu et réagit à ses événements : amarré à une île → on montre ses missions ; île fermée → on dit
 * combien d'étoiles il manque. Le jeu lui-même (Phaser) est monté par la vue.
 *
 * `dockParam` : île où revenir après une mission (`/monde?ile=pecheur`).
 */
export function useWorldVM(dockParam: string | null) {
  const { profileId } = useApp();
  const bridge = useMemo(() => new WorldBridge(), []);
  const [metiers, setMetiers] = useState<Metier[] | null>(null);
  const [saved, setSaved] = useState<SavedSea | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [docked, setDocked] = useState<string | null>(null);
  /** L'enfant a refermé le panneau de l'île sans repartir. */
  const [panelHidden, setPanelHidden] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number>();

  const load = useCallback(async () => {
    if (profileId === null) return;
    setError(null);
    try {
      const [list, raw] = await Promise.all([missionService.catalog(profileId), storage.get(seaKey(profileId))]);
      setMetiers(list);
      setSaved(raw ? (JSON.parse(raw) as SavedSea) : null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [profileId]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalStars = useMemo(() => (metiers ?? []).reduce((n, m) => n + metierProgress(m).stars, 0), [metiers]);

  const islands = useMemo<WorldIsland[] | null>(() => metiers && metiers.map((m) => {
    const p = metierProgress(m);
    return {
      key: m.key, nom: m.ile.nom, titre: m.titre, icone: m.icone, biome: m.ile.biome, climat: m.ile.climat,
      x: m.ile.x, y: m.ile.y, etoiles: m.ile.etoiles, unlocked: m.ile.unlocked, stars: p.stars, maxStars: p.maxStars,
    };
  }), [metiers]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const save = useCallback((sea: SavedSea) => {
    if (profileId !== null) void storage.set(seaKey(profileId), JSON.stringify(sea));
  }, [profileId]);

  useEffect(() => {
    const offs = [
      bridge.on('dock', ({ key }) => {
        setDocked(key);
        setPanelHidden(false);
        const m = metiers?.find((x) => x.key === key);
        if (m) save({ x: m.ile.x, y: m.ile.y, dock: key });
      }),
      bridge.on('undock', () => setDocked(null)),
      bridge.on('stopped', (p: Point) => save({ ...p, dock: null })),
      bridge.on('locked', ({ key }) => {
        const m = metiers?.find((x) => x.key === key);
        if (!m) return;
        const missing = m.ile.etoiles - totalStars;
        const nom = m.ile.nom.startsWith('Île') ? `L’île${m.ile.nom.slice(3)}` : m.ile.nom;
        showToast(`${nom} est encore dans les nuages : gagne encore ${missing} ⭐ pour y accoster.`);
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [bridge, metiers, totalStars, save, showToast]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  /** Données de départ du jeu, figées au premier chargement (le jeu n'est monté qu'une fois). */
  const [init, setInit] = useState<Omit<WorldInit, 'bridge' | 'reducedMotion'> | null>(null);
  useEffect(() => {
    if (init || !islands || saved === undefined) return;
    const dock = dockParam ?? saved?.dock ?? null;
    setInit({
      islands,
      dockedAt: dock && islands.some((i) => i.key === dock && i.unlocked) ? dock : null,
      // amarré : le jeu repart du ponton de l'île ; sinon, de l'endroit où le bateau s'était arrêté
      start: saved && !saved.dock ? { x: saved.x, y: saved.y } : null,
    });
  }, [init, islands, saved, dockParam]);

  const setInset = useCallback((right: number, bottom: number) => bridge.emit('inset', { right, bottom }), [bridge]);

  const dockedMetier = metiers?.find((m) => m.key === docked) ?? null;

  return {
    bridge, init, error, reload: load, metiers, islands, totalStars, toast,
    docked: dockedMetier,
    panelOpen: !!dockedMetier && !panelHidden,
    hidePanel: () => setPanelHidden(true),
    showPanel: () => setPanelHidden(false),
    /** Depuis la liste des îles (ou au clavier) : le bateau y va tout seul. */
    sailTo: (key: string) => bridge.emit('sailTo', { key }),
    /** La vue signale la place prise par le panneau de l'île. */
    setInset,
  };
}

export type WorldVM = ReturnType<typeof useWorldVM>;
