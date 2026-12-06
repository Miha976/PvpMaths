import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WorldBridge, type Point, type WorldInit, type WorldIsland, type Wreck } from '../game/world';
import type { Bottle, ForgottenIsland, Metier, WorldState } from '../models/types';
import { missionService } from '../services/missionService';
import { profileService } from '../services/profileService';
import { sfx } from '../services/sfx';
import { storage } from '../services/storage';
import { useApp } from './AppViewModel';
import { metierProgress } from './useMetiersVM';

/**
 * Copie locale du bateau, par profil. Le serveur fait foi : la copie sert hors ligne, et
 * `pending` dit qu'elle n'a pas encore pu être envoyée (elle passe alors avant celle du serveur).
 */
interface SavedSea extends WorldState {
  pending?: boolean;
}

const seaKey = (profileId: number) => `pvpmaths.monde.${profileId}`;

function readLocal(raw: string | null): SavedSea | null {
  try {
    const s = raw ? (JSON.parse(raw) as SavedSea) : null;
    return s && { ...s, visited: s.visited ?? [] };
  } catch {
    return null;
  }
}

/** Le bateau du serveur, sauf si cet appareil a une position plus récente pas encore envoyée. */
export async function loadSea(profileId: number): Promise<SavedSea | null> {
  const local = readLocal(await storage.get(seaKey(profileId)));
  if (local?.pending) return local;
  try {
    const remote = await missionService.world(profileId);
    if (remote) void storage.set(seaKey(profileId), JSON.stringify(remote));
    return remote ?? local;
  } catch {
    return local; // hors ligne : on repart de la copie locale
  }
}

/** Envoie le bateau au serveur ; si ça échoue, la copie locale reste « à envoyer ». */
let lastPush = Promise.resolve();
function push(profileId: number, sea: SavedSea): Promise<void> {
  // envois à la file : le dernier arrivé au serveur est bien le dernier déplacement
  lastPush = lastPush.then(async () => {
    const { pending: _pending, ...state } = sea;
    try {
      await missionService.saveWorld(profileId, state);
      const now = readLocal(await storage.get(seaKey(profileId)));
      // rien de plus récent n'a été retenu entre-temps : la copie locale est à jour
      if (now && now.x === state.x && now.y === state.y && now.dock === state.dock) {
        await storage.set(seaKey(profileId), JSON.stringify(state));
      }
    } catch {
      /* hors ligne : on réessaiera au prochain chargement de la carte */
    }
  });
  return lastPush;
}

/**
 * Vue-modèle de l'archipel. Il charge les métiers (îles, étoiles, déblocages), prépare les données
 * du jeu et réagit à ses événements : amarré à une île → on montre ses missions ; île fermée → on dit
 * combien d'étoiles il manque. Le jeu lui-même (Phaser) est monté par la vue.
 *
 * `dockParam` : île où revenir après une mission (`/monde?ile=pecheur`).
 */
/** Une traversée d'au moins 8 cm de carte (800 px) mérite un carnet de bord (même seuil que le serveur). */
const LOGBOOK_MIN_CM = 8;

const DIRECTIONS = ['l’est', 'le sud-est', 'le sud', 'le sud-ouest', 'l’ouest', 'le nord-ouest', 'le nord', 'le nord-est'];
/** La direction (rose des vents) pour aller de `a` à `b` sur la carte (le nord est en haut). */
export function heading(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const angle = Math.atan2(b.y - a.y, b.x - a.x); // 0 : est, π/2 : sud (y vers le bas)
  return DIRECTIONS[((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8];
}

/** « Île des Marées » → « l’Île des Marées » ; « L’Île… » reste tel quel. */
const withArticle = (nom: string) => (/^[ÎI]le/.test(nom) ? `l’${nom}` : nom);

export function useWorldVM(dockParam: string | null) {
  const { profileId, profile } = useApp();
  const bridge = useMemo(() => new WorldBridge(), []);
  const [metiers, setMetiers] = useState<Metier[] | null>(null);
  const [saved, setSaved] = useState<SavedSea | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [docked, setDocked] = useState<string | null>(null);
  /** L'enfant a refermé le panneau de l'île sans repartir. */
  const [panelHidden, setPanelHidden] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number>();
  /** Îles où le bateau a déjà accosté. */
  const visited = useRef<string[]>([]);
  /** Carte explorée, tenue à jour par le jeu. */
  const explored = useRef('');
  /** Îles sorties du brouillard (null : le jeu n'a pas encore répondu). */
  const [discovered, setDiscovered] = useState<Set<string> | null>(null);
  /** Épaves sur la carte (une par erreur à revoir) et celle près de laquelle se trouve le bateau. */
  const [wrecks, setWrecks] = useState<Wreck[] | null>(null);
  const [nearWreck, setNearWreck] = useState<number | null>(null);
  /** Bouteilles à la mer pas encore ouvertes, et celle près du bateau. */
  const [bottles, setBottles] = useState<Bottle[] | null>(null);
  const [nearBottle, setNearBottle] = useState<string | null>(null);
  /** L'Île Oubliée (null : pas encore chargée) et si le bateau est devant. */
  const [forgotten, setForgotten] = useState<ForgottenIsland | null>(null);
  const [nearForgotten, setNearForgotten] = useState(false);

  const load = useCallback(async () => {
    if (profileId === null) return;
    setError(null);
    try {
      const [list, sea, wr, en] = await Promise.all([
        missionService.catalog(profileId), loadSea(profileId), profileService.wrecks(profileId).catch(() => []),
        profileService.enigmas(profileId).catch(() => null),
      ]);
      setMetiers(list);
      setWrecks(wr);
      setBottles(en?.bouteilles.filter((b) => !b.resolue) ?? []);
      setForgotten(en?.ileOubliee ?? null);
      visited.current = sea?.visited ?? [];
      explored.current = sea?.explored ?? '';
      setSaved(sea);
      if (sea?.pending) void push(profileId, sea);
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
      x: m.ile.x, y: m.ile.y, etoiles: m.ile.etoiles, unlocked: m.ile.unlocked, start: !!m.ile.depart,
      stars: p.stars, maxStars: p.maxStars,
    };
  }), [metiers]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  /** Retient le bateau sur l'appareil tout de suite, puis sur le serveur (pour les autres appareils). */
  const save = useCallback((at: Point, dock: string | null) => {
    if (profileId === null) return;
    if (dock && !visited.current.includes(dock)) visited.current = [...visited.current, dock];
    const sea: SavedSea = {
      x: Math.round(at.x), y: Math.round(at.y), dock, visited: visited.current, explored: explored.current, pending: true,
    };
    void storage.set(seaKey(profileId), JSON.stringify(sea)).then(() => push(profileId, sea));
  }, [profileId]);

  /** Dernière île où le bateau était amarré : après une longue traversée, on propose le carnet de bord. */
  const lastDock = useRef<string | null>(null);
  const [logbook, setLogbook] = useState<{ from: string; to: string; cm: number } | null>(null);

  const discoveredRef = useRef(discovered);
  discoveredRef.current = discovered;

  useEffect(() => {
    const offs = [
      bridge.on('dock', ({ key }) => {
        setDocked(key);
        setPanelHidden(false);
        const m = metiers?.find((x) => x.key === key);
        if (m) save(m.ile, key);
        sfx.play('dock');
        const from = metiers?.find((x) => x.key === lastDock.current);
        const cm = from && m && from.key !== key ? Math.round(Math.hypot(from.ile.x - m.ile.x, from.ile.y - m.ile.y) / 100) : 0;
        setLogbook(from && cm >= LOGBOOK_MIN_CM ? { from: from.key, to: key, cm } : null);
        lastDock.current = key;
      }),
      bridge.on('explored', ({ cells, islands }) => {
        explored.current = cells;
        setDiscovered(new Set(islands));
      }),
      bridge.on('discover', ({ key }) => {
        const m = metiers?.find((x) => x.key === key);
        if (!m) return;
        sfx.play('discover');
        showToast(`Terre en vue : ${m.ile.nom} ${m.icone}${m.ile.courante ? ' Elle est sortie de la brume !' : ''}`);
      }),
      bridge.on('undock', () => {
        setDocked(null);
        setLogbook(null);
      }),
      bridge.on('wreck', ({ id }) => {
        setNearWreck(id);
        sfx.play('wreck');
      }),
      bridge.on('leaveWreck', () => setNearWreck(null)),
      bridge.on('bottle', ({ id }) => {
        setNearBottle(id);
        sfx.play('wreck');
      }),
      bridge.on('leaveBottle', () => setNearBottle(null)),
      bridge.on('forgotten', () => {
        setNearForgotten(true);
        sfx.play('discover');
      }),
      bridge.on('leaveForgotten', () => setNearForgotten(false)),
      bridge.on('stopped', (p: Point) => save(p, null)),
      bridge.on('locked', ({ key }) => {
        const m = metiers?.find((x) => x.key === key);
        if (!m) return;
        sfx.play('locked');
        const current = metiers?.find((x) => x.ile.courante);
        if (!current) return;
        showToast(discoveredRef.current?.has(current.key)
          ? `Un épais banc de brume : on ne voit pas ce qu’il cache. Termine d’abord ${withArticle(current.ile.nom)}, et une nouvelle île sortira de la brume.`
          : 'Un épais banc de brume : il ne se lèvera pas encore. L’île à trouver est ailleurs, suis la boussole !');
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [bridge, metiers, save, showToast]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  /** Données de départ du jeu, figées au premier chargement (le jeu n'est monté qu'une fois). */
  const [init, setInit] = useState<Omit<WorldInit, 'bridge' | 'reducedMotion'> | null>(null);
  useEffect(() => {
    if (init || !islands || saved === undefined || wrecks === null || bottles === null) return;
    const dock = dockParam ?? saved?.dock ?? null;
    setInit({
      islands,
      dockedAt: dock && islands.some((i) => i.key === dock && i.unlocked) ? dock : null,
      // amarré : le jeu repart du ponton de l'île ; sinon, de l'endroit où le bateau s'était arrêté
      start: saved && !saved.dock ? { x: saved.x, y: saved.y } : null,
      explored: saved?.explored ?? '',
      wrecks,
      bottles: bottles.map(({ id, x, y, aide }) => ({ id, x, y, duo: aide !== null })),
      forgotten: forgotten ? {
        x: forgotten.x, y: forgotten.y, nom: forgotten.nom,
        state: forgotten.resolue ? 'resolue' : forgotten.ouverte ? 'ouverte' : forgotten.carte.trouves >= forgotten.carte.total ? 'brume' : 'cachee',
      } : undefined,
      boat: profile?.boat_paint,
      crew: profile?.crew.map((c) => c.icone),
    });
  }, [init, islands, saved, dockParam, wrecks, bottles, forgotten, profile]);

  useEffect(() => {
    if (init && lastDock.current === null) lastDock.current = init.dockedAt;
  }, [init]);

  const setInset = useCallback((right: number, bottom: number) => bridge.emit('inset', { right, bottom }), [bridge]);

  const dockedMetier = metiers?.find((m) => m.key === docked) ?? null;

  /**
   * L'île à trouver : sortie de la brume quand on a terminé la précédente, elle n'est signalée par rien sur la
   * carte. Tant qu'on ne l'a pas aperçue, la boussole donne seulement sa direction depuis l'île terminée.
   */
  const quest = useMemo(() => {
    const current = metiers?.find((m) => m.ile.courante);
    if (!current || current.ile.depart || discovered === null || discovered.has(current.key)) return null;
    const from = metiers!.find((m) => m.ile.rang === (current.ile.rang ?? 0) - 1);
    return from ? { from: withArticle(from.ile.nom), direction: heading(from.ile, current.ile) } : null;
  }, [metiers, discovered]);

  return {
    bridge, init, error, reload: load, metiers, islands, totalStars, toast, quest,
    /** Épave près du bateau (null : aucune) et nombre d'épaves sur la carte. */
    nearWreck, wreckCount: wrecks?.length ?? 0,
    /** Traversée qui vient de finir (assez longue) : son carnet de bord à remplir. */
    logbook,
    closeLogbook: () => setLogbook(null),
    closeWreck: () => setNearWreck(null),
    /** Bouteille à la mer près du bateau. */
    nearBottle: bottles?.find((b) => b.id === nearBottle) ?? null,
    closeBottle: () => setNearBottle(null),
    forgotten,
    nearForgotten: nearForgotten ? forgotten : null,
    closeForgotten: () => setNearForgotten(false),
    /** Une île encore dans le brouillard garde son nom secret dans la liste. */
    isDiscovered: (key: string) => discovered === null || discovered.has(key),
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
