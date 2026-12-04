import Phaser from 'phaser';
import type { RaceState } from '../models/types';
import { RaceScene, type RaceInit } from './RaceScene';

export interface RaceHandle {
  /** Nouvel état de la course (après une réponse) : la scène anime le passage. */
  update(race: RaceState): void;
  /** Scène cachée (téléphone, pendant la question) : on arrête de dessiner pour économiser la batterie. */
  setVisible(visible: boolean): void;
  destroy(): void;
}

/** Monte la course en mer dans `parent` (même principe de netteté que la carte du monde). */
export function createRace(parent: HTMLElement, init: RaceInit): RaceHandle {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = () => ({
    w: Math.max(1, Math.round(parent.clientWidth * dpr)),
    h: Math.max(1, Math.round(parent.clientHeight * dpr)),
  });
  const { w, h } = size();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    banner: false,
    backgroundColor: '#1f7fbf',
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE, width: w, height: h, zoom: 1 / dpr },
    render: { antialias: true, powerPreference: 'low-power' },
    input: { mouse: false, touch: false, keyboard: false },
    callbacks: { preBoot: (g) => g.registry.set('dpr', dpr) },
  });
  game.scene.add('race', RaceScene, true, init);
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

  const observer = new ResizeObserver(() => {
    const s = size();
    if (s.w > 1 && s.h > 1 && (s.w !== game.scale.width || s.h !== game.scale.height)) game.scale.resize(s.w, s.h);
  });
  observer.observe(parent);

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
    destroy() {
      observer.disconnect();
      game.destroy(true);
    },
  };
}
