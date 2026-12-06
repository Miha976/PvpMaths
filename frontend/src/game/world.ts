import type { Biome, BoatPaint, Climat } from '../models/types';

/**
 * Données partagées entre React et le jeu Phaser. Le jeu ne connaît ni l'API ni React :
 * il reçoit la liste des îles et communique uniquement par le `WorldBridge`.
 */

/** Taille de la carte du monde (doit rester égale à `campaigns.MONDE` côté serveur). */
export const WORLD = { width: 4400, height: 2600 } as const;
/** Rayon moyen d'une île, en pixels du monde. */
export const ISLAND_RADIUS = 150;
/** Distance entre le centre de l'île et le ponton où le bateau accoste (au sud). */
export const DOCK_DISTANCE = ISLAND_RADIUS + 58;

export interface Point {
  x: number;
  y: number;
}

export interface Wreck {
  id: number;
  x: number;
  y: number;
}

/** Une bouteille à la mer (énigme d'Odile Brouillon). */
export interface BottleMark {
  id: string;
  x: number;
  y: number;
  /** Bouteille à deux bouchons (verre ambré). */
  duo?: boolean;
}

/**
 * L'Île Oubliée, au nord-est du phare de l'Île Néon. `cachee` : la carte d'Odile n'est pas finie ;
 * `brume` : la carte est finie mais il manque des secrets ; `ouverte` : elle est sortie du brouillard ;
 * `resolue` : on connaît son vrai nom.
 */
export interface ForgottenMark {
  x: number;
  y: number;
  state: 'cachee' | 'brume' | 'ouverte' | 'resolue';
  nom: string | null;
}

/** Distance à l'épave sous laquelle on peut la renflouer. */
export const WRECK_RANGE = 120;

export interface WorldIsland {
  key: string;
  nom: string;
  titre: string;
  icone: string;
  biome: Biome;
  climat: Climat;
  x: number;
  y: number;
  etoiles: number;
  /** Ouverte dans le voyage du profil ; sinon elle reste cachée sous un banc de brume. */
  unlocked: boolean;
  /** Île de départ du profil : les eaux autour sont connues dès le début. */
  start?: boolean;
  stars: number;
  maxStars: number;
}

export function dockOf(island: Point): Point {
  return { x: island.x, y: island.y + DOCK_DISTANCE };
}

/** Ce que le jeu signale à React, et ce que React demande au jeu. */
export interface WorldEvents {
  /** Le bateau est amarré au ponton de cette île : on montre ses missions. */
  dock: { key: string };
  /** Le bateau a quitté le ponton. */
  undock: Record<string, never>;
  /** On a visé un banc de brume : une île pas encore ouverte s'y cache. */
  locked: { key: string };
  /** Le bateau s'est arrêté en pleine mer : position à retenir. */
  stopped: Point;
  /** Demande de React (liste des îles, clavier) : naviguer jusqu'à cette île. */
  sailTo: { key: string };
  /**
   * La carte explorée a changé (et une fois au démarrage) : `cells` en hexadécimal, à retenir ;
   * `islands` : les îles déjà sorties du brouillard.
   */
  explored: { cells: string; islands: string[] };
  /** Une île sort du brouillard pour la première fois. */
  discover: { key: string };
  /** Le bateau est arrivé à côté d'une épave : React propose de la renflouer. */
  wreck: { id: number };
  /** Le bateau s'est éloigné de l'épave. */
  leaveWreck: Record<string, never>;
  /** Le bateau est arrivé à côté d'une bouteille à la mer. */
  bottle: { id: string };
  leaveBottle: Record<string, never>;
  /** Le bateau est arrivé devant l'Île Oubliée (ou son brouillard), puis s'en est éloigné. */
  forgotten: Record<string, never>;
  leaveForgotten: Record<string, never>;
  /** Place prise par un panneau React (en pixels CSS) : la caméra décale le bateau dans la partie visible. */
  inset: { right: number; bottom: number };
}

type Handler<T> = (payload: T) => void;

/** Petit bus d'événements typé entre un ViewModel et une scène du jeu. */
export class Bridge<Events extends object> {
  private handlers = new Map<keyof Events, Set<Handler<never>>>();

  on<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void {
    const set = this.handlers.get(event) ?? new Set();
    set.add(handler as Handler<never>);
    this.handlers.set(event, set);
    return () => set.delete(handler as Handler<never>);
  }

  emit<K extends keyof Events>(event: K, payload: Events[K]): void {
    this.handlers.get(event)?.forEach((h) => (h as Handler<Events[K]>)(payload));
  }

  clear(): void {
    this.handlers.clear();
  }
}

export class WorldBridge extends Bridge<WorldEvents> {}

/** Ce que la scène reçoit au démarrage. */
export interface WorldInit {
  islands: WorldIsland[];
  bridge: WorldBridge;
  /** Île où le bateau est amarré au départ (retour de mission), sinon `start`. */
  dockedAt: string | null;
  start: Point | null;
  /** Carte déjà explorée, en hexadécimal (voir `Exploration`). */
  explored: string;
  /** Épaves : les erreurs du cahier à renflouer, chacune à sa place sur la carte. */
  wrecks: Wreck[];
  /** Bouteilles à la mer pas encore ouvertes. */
  bottles?: BottleMark[];
  /** L'Île Oubliée et son brouillard. */
  forgotten?: ForgottenMark;
  /** Les couleurs du bateau, décoré au chantier naval. */
  boat?: BoatPaint;
  /** L'équipage recruté (icônes), affiché sur le pont. */
  crew?: string[];
  reducedMotion: boolean;
}

/** Générateur pseudo-aléatoire déterministe : une île est toujours dessinée de la même façon. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
