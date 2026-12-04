import Phaser from 'phaser';
import type { WorldInit } from './world';
import { WorldScene } from './WorldScene';

export interface WorldHandle {
  destroy(): void;
}

/**
 * Monte le jeu dans `parent`. Le canevas est dessiné en pixels réels de l'écran (densité limitée à 2)
 * puis réduit en CSS : le texte et les îles restent nets sur téléphone. Chargé à la demande
 * (import dynamique), pour que Phaser ne pèse pas sur le reste de l'application.
 */
export function createWorld(parent: HTMLElement, init: WorldInit): WorldHandle {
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
    disableContextMenu: true,
    scale: { mode: Phaser.Scale.NONE, width: w, height: h, zoom: 1 / dpr },
    render: { antialias: true, powerPreference: 'low-power' },
    callbacks: {
      preBoot: (g) => g.registry.set('dpr', dpr),
    },
  });
  game.scene.add('world', WorldScene, true, init);

  const observer = new ResizeObserver(() => {
    const s = size();
    if (s.w !== game.scale.width || s.h !== game.scale.height) game.scale.resize(s.w, s.h);
  });
  observer.observe(parent);

  return {
    destroy() {
      observer.disconnect();
      game.destroy(true);
    },
  };
}
