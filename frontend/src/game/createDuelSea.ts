import Phaser from 'phaser';
import { DuelScene, type DuelInit, type DuelSailor } from './DuelScene';
import { mountGame } from './mountGame';
import type { Insets } from './RaceScene';

export interface DuelSeaHandle {
  update(sailors: DuelSailor[]): void;
  setInsets(insets: Insets): void;
  destroy(): void;
}

/** Monte la régate du duel dans `parent` (sans commandes : elle suit les scores). */
export function createDuelSea(parent: HTMLElement, init: DuelInit): DuelSeaHandle {
  const { game, destroy } = mountGame(parent, 'duel', DuelScene, init, { input: false });
  let pending: DuelSailor[] | null = null;
  let insets: Insets | null = null;
  const scene = () => {
    const s = game.scene.getScene('duel') as DuelScene | null;
    return s && s.sys.settings.status === Phaser.Scenes.RUNNING ? s : null;
  };
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    const s = scene();
    if (!s) return;
    if (insets) s.setInsets(insets);
    if (pending) s.setSailors(pending);
    insets = null;
    pending = null;
  });
  return {
    update(sailors) {
      const s = scene();
      if (s) s.setSailors(sailors);
      else pending = sailors;
    },
    setInsets(next) {
      const s = scene();
      if (s) s.setInsets(next);
      else insets = next;
    },
    destroy,
  };
}
