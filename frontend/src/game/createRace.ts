import Phaser from 'phaser';
import type { RaceState } from '../models/types';
import { mountGame } from './mountGame';
import { RaceScene, type Insets, type RaceInit } from './RaceScene';

export interface RaceHandle {
  /** Nouvel état de la course (après une réponse) : la scène anime le passage. */
  update(race: RaceState): void;
  /** Bords de l'écran couverts par l'interface : la course est cadrée dans le reste. */
  setInsets(insets: Insets): void;
  /** Pression imposée (0 à 1), ou null pour la déduire de l'avance. */
  setPressure(k: number | null): void;
  /** Scène cachée (téléphone, pendant la question) : on arrête de dessiner pour économiser la batterie. */
  setVisible(visible: boolean): void;
  destroy(): void;
}

/** Monte la course en mer dans `parent` (sans commandes : elle suit les réponses). */
export function createRace(parent: HTMLElement, init: RaceInit): RaceHandle {
  const { game, destroy } = mountGame(parent, 'race', RaceScene, init, { input: false });
  // une mise à jour arrivée avant la fin du démarrage de la scène est gardée pour plus tard
  let pending: RaceState | null = null;
  let insets: Insets | null = null;
  let pressure: number | null | undefined;
  const scene = () => {
    const s = game.scene.getScene('race') as RaceScene | null;
    return s && s.sys.settings.status === Phaser.Scenes.RUNNING ? s : null;
  };
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    if (insets && scene()) {
      scene()!.setInsets(insets);
      insets = null;
    }
    if (pressure !== undefined && scene()) {
      scene()!.setPressure(pressure);
      pressure = undefined;
    }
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
    setInsets(next) {
      const s = scene();
      if (s) s.setInsets(next);
      else insets = next;
    },
    setPressure(k) {
      const s = scene();
      if (s) s.setPressure(k);
      else pressure = k;
    },
    setVisible(visible) {
      if (visible) game.loop.wake();
      else game.loop.sleep();
    },
    destroy,
  };
}
