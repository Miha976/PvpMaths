import Phaser from 'phaser';
import type { RaceState } from '../models/types';
import { mountGame } from './mountGame';
import { RaceScene, type RaceInit } from './RaceScene';

export interface RaceHandle {
  /** Nouvel état de la course (après une réponse) : la scène anime le passage. */
  update(race: RaceState): void;
  /** Scène cachée (téléphone, pendant la question) : on arrête de dessiner pour économiser la batterie. */
  setVisible(visible: boolean): void;
  destroy(): void;
}

/** Monte la course en mer dans `parent` (sans commandes : elle suit les réponses). */
export function createRace(parent: HTMLElement, init: RaceInit): RaceHandle {
  const { game, destroy } = mountGame(parent, 'race', RaceScene, init, { input: false });
  // une mise à jour arrivée avant la fin du démarrage de la scène est gardée pour plus tard
  let pending: RaceState | null = null;
  const scene = () => {
    const s = game.scene.getScene('race') as RaceScene | null;
    return s && s.sys.settings.status === Phaser.Scenes.RUNNING ? s : null;
  };
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    if (pending && scene()) {
      scene()!.applyRace(pending);
      pending = null;
    }
  });

  return {
    update(race) {
      const s = scene();
      if (s) s.applyRace(race);
      else pending = race;
    },
    setVisible(visible) {
      if (visible) game.loop.wake();
      else game.loop.sleep();
    },
    destroy,
  };
}
