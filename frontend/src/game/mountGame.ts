import Phaser from 'phaser';

/**
 * Monte une scène Phaser dans `parent`. Le canevas est dessiné en pixels réels de l'écran
 * (densité limitée à 2) puis réduit en CSS : le texte et les dessins restent nets sur téléphone.
 * Les scènes lisent la densité dans `registry.get('dpr')`.
 */
export function mountGame(
  parent: HTMLElement,
  key: string,
  scene: typeof Phaser.Scene,
  data: object,
  options: { input?: boolean } = {},
): { game: Phaser.Game; destroy(): void } {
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
    backgroundColor: '#3F8FC4',
    audio: { noAudio: true },
    disableContextMenu: true,
    scale: { mode: Phaser.Scale.NONE, width: w, height: h, zoom: 1 / dpr },
    render: { antialias: true, powerPreference: 'low-power' },
    input: options.input === false ? { mouse: false, touch: false, keyboard: false } : undefined,
    callbacks: { preBoot: (g) => g.registry.set('dpr', dpr) },
  });
  game.scene.add(key, scene, true, data);

  // un parent caché (taille 0) ne doit pas écraser la taille du canevas
  const observer = new ResizeObserver(() => {
    const s = size();
    if (s.w > 1 && s.h > 1 && (s.w !== game.scale.width || s.h !== game.scale.height)) game.scale.resize(s.w, s.h);
  });
  observer.observe(parent);

  return {
    game,
    destroy() {
      observer.disconnect();
      game.destroy(true);
    },
  };
}
