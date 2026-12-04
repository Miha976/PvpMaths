import { IslandScene, type IslandInit } from './IslandScene';
import { mountGame } from './mountGame';

export interface IslandHandle {
  destroy(): void;
}

/** Monte l'île vue de près (chargée à la demande). */
export function createIsland(parent: HTMLElement, init: IslandInit): IslandHandle {
  return mountGame(parent, 'island', IslandScene, init);
}
