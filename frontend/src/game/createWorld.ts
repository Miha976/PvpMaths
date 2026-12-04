import { mountGame } from './mountGame';
import type { WorldInit } from './world';
import { WorldScene } from './WorldScene';

export interface WorldHandle {
  destroy(): void;
}

/** Monte la carte du monde (chargée à la demande, pour que Phaser ne pèse pas sur le reste de l'application). */
export function createWorld(parent: HTMLElement, init: WorldInit): WorldHandle {
  return mountGame(parent, 'world', WorldScene, init);
}
