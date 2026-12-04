import Phaser from 'phaser';
import type { Climat } from '../models/types';
import { ISLAND_RADIUS, type WorldIsland } from './world';

/**
 * Climat de chaque île : un halo de couleur posé sur la mer autour de l'île (nuit, chaleur, brume…)
 * et des particules (pluie, neige, cendres, pétales…). Les textures des particules sont dessinées
 * au démarrage, sans fichier image.
 */

type EmitterConfig = Phaser.Types.GameObjects.Particles.ParticleEmitterConfig;

/** Rayon de la zone de météo autour du centre de l'île. */
export const CLIMATE_RADIUS = ISLAND_RADIUS + 120;

function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  draw(tex.getContext());
  tex.refresh();
}

/** Textures communes : gouttes, flocons, bouffées, halo… */
export function createWeatherTextures(scene: Phaser.Scene): void {
  canvasTexture(scene, 'glow', 256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
  canvasTexture(scene, 'p-dot', 16, 16, (ctx) => {
    const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 16);
  });
  canvasTexture(scene, 'p-drop', 4, 20, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 20);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = g;
    ctx.fillRect(1, 0, 2, 20);
  });
  canvasTexture(scene, 'p-flake', 12, 12, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(6, 6, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  canvasTexture(scene, 'p-petal', 14, 10, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(7, 5, 6, 3.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
  });
  canvasTexture(scene, 'p-puff', 96, 96, (ctx) => {
    const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 96, 96);
  });
  canvasTexture(scene, 'p-streak', 48, 4, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 48, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 1, 48, 2);
  });
}

interface ClimateStyle {
  /** Couleur et opacité du halo autour de l'île. */
  halo: [number, number];
  /** Mode de fusion du halo : MULTIPLY assombrit (nuit, orage), SCREEN éclaircit (soleil, chaleur). */
  blend?: Phaser.BlendModes;
  emitters: (zone: Phaser.Geom.Circle) => [string, EmitterConfig][];
  /** Éclairs de temps en temps. */
  lightning?: boolean;
}

const twinkle = { onEmit: () => 0, onUpdate: (_p: Phaser.GameObjects.Particles.Particle, _k: string, t: number) => Math.sin(t * Math.PI) };
const zoneOf = (zone: Phaser.Geom.Circle) => ({
  type: 'random' as const,
  source: zone as unknown as Phaser.Types.GameObjects.Particles.RandomZoneSource,
});

const CLIMATES: Record<Climat, ClimateStyle> = {
  soleil: {
    halo: [0xfff3b0, 0.35], blend: Phaser.BlendModes.SCREEN,
    emitters: (z) => [['p-dot', { emitZone: zoneOf(z), lifespan: 1400, frequency: 140, scale: { min: 0.3, max: 0.6 }, alpha: twinkle, tint: 0xffffff }]],
  },
  pluie: {
    halo: [0x6f86a8, 0.45], blend: Phaser.BlendModes.MULTIPLY,
    emitters: (z) => [['p-drop', { emitZone: zoneOf(z), lifespan: 450, frequency: 14, quantity: 2, speedY: { min: 380, max: 480 }, speedX: -70, rotate: 9, alpha: 0.6, tint: 0xd6e8ff }]],
  },
  orage: {
    halo: [0x3b3f6b, 0.6], blend: Phaser.BlendModes.MULTIPLY, lightning: true,
    emitters: (z) => [['p-drop', { emitZone: zoneOf(z), lifespan: 400, frequency: 8, quantity: 2, speedY: { min: 460, max: 560 }, speedX: -120, rotate: 12, alpha: 0.65, tint: 0xc9d6ff }]],
  },
  neige: {
    halo: [0xeaf4ff, 0.5], blend: Phaser.BlendModes.SCREEN,
    emitters: (z) => [['p-flake', { emitZone: zoneOf(z), lifespan: 3500, frequency: 45, speedY: { min: 30, max: 70 }, speedX: { min: -25, max: 25 }, scale: { min: 0.35, max: 0.9 }, alpha: { start: 0.95, end: 0 } }]],
  },
  brouillard: {
    halo: [0xdfe6e9, 0.55], blend: Phaser.BlendModes.SCREEN,
    emitters: (z) => [['p-puff', { emitZone: zoneOf(z), lifespan: 6000, frequency: 160, speedX: { min: 8, max: 22 }, scale: { min: 1.6, max: 3 }, alpha: { start: 0.45, end: 0 }, tint: 0xeef2f3 }]],
  },
  cendres: {
    halo: [0xff6b2b, 0.35], blend: Phaser.BlendModes.SCREEN,
    emitters: (z) => [
      ['p-dot', { emitZone: zoneOf(z), lifespan: 3000, frequency: 50, speedY: { min: -60, max: -25 }, speedX: { min: 10, max: 35 }, scale: { min: 0.3, max: 0.6 }, alpha: { start: 0.9, end: 0 }, tint: 0x3a3a3a }],
      ['p-dot', { emitZone: zoneOf(new Phaser.Geom.Circle(0, -ISLAND_RADIUS * 0.7, 30)), lifespan: 1400, frequency: 70, speedY: { min: -120, max: -60 }, speedX: { min: -30, max: 30 }, scale: { start: 0.7, end: 0 }, tint: [0xffb703, 0xfb8500, 0xff4d00], blendMode: 'ADD' }],
    ],
  },
  etoiles: {
    halo: [0x141a4a, 0.75], blend: Phaser.BlendModes.MULTIPLY,
    emitters: (z) => [['p-dot', { emitZone: zoneOf(z), lifespan: 2200, frequency: 35, scale: { min: 0.2, max: 0.55 }, alpha: twinkle, tint: [0xffffff, 0xfff3b0, 0xbde0fe], blendMode: 'ADD' }]],
  },
  vapeur: {
    halo: [0xb8c4c9, 0.4], blend: Phaser.BlendModes.MULTIPLY,
    emitters: () => [['p-puff', { emitZone: zoneOf(new Phaser.Geom.Circle(0, -20, ISLAND_RADIUS * 0.7)), lifespan: 3000, frequency: 160, speedY: { min: -45, max: -20 }, scale: { start: 0.3, end: 1.2 }, alpha: { start: 0.6, end: 0 }, tint: 0xf5f5f5 }]],
  },
  vent: {
    halo: [0xbfe3ff, 0.2], blend: Phaser.BlendModes.SCREEN,
    emitters: (z) => [['p-streak', { emitZone: zoneOf(z), lifespan: 900, frequency: 70, speedX: { min: 300, max: 420 }, speedY: { min: -10, max: 10 }, scaleX: { min: 0.8, max: 1.6 }, alpha: { start: 0.7, end: 0 } }]],
  },
  petales: {
    halo: [0xffd6e8, 0.35], blend: Phaser.BlendModes.SCREEN,
    emitters: (z) => [['p-petal', { emitZone: zoneOf(z), lifespan: 4200, frequency: 90, speedX: { min: 20, max: 60 }, speedY: { min: 15, max: 45 }, rotate: { start: 0, end: 360 }, scale: { min: 0.6, max: 1 }, alpha: { start: 1, end: 0 }, tint: [0xffafcc, 0xffc8dd, 0xffffff, 0xcdb4db] }]],
  },
  farine: {
    halo: [0xffd27a, 0.35], blend: Phaser.BlendModes.SCREEN,
    emitters: (z) => [['p-dot', { emitZone: zoneOf(z), lifespan: 3200, frequency: 70, speedX: { min: -15, max: 15 }, speedY: { min: -20, max: 5 }, scale: { min: 0.25, max: 0.5 }, alpha: { start: 0.85, end: 0 } }]],
  },
  chaleur: {
    halo: [0xff9f43, 0.38], blend: Phaser.BlendModes.SCREEN,
    emitters: (z) => [['p-dot', { emitZone: zoneOf(z), lifespan: 2600, frequency: 80, speedY: { min: -35, max: -15 }, scale: { start: 0.6, end: 0.1 }, alpha: { start: 0.6, end: 0 }, tint: [0xffd166, 0xff9f43], blendMode: 'ADD' }]],
  },
};

/** Météo d'une île : objets créés, et interrupteur pour ne l'animer que lorsqu'elle est à l'écran. */
export interface Climate {
  setActive(active: boolean): void;
}

export function addClimate(
  scene: Phaser.Scene, island: WorldIsland, reducedMotion: boolean, depth: { halo: number; weather: number },
  /** Rayon de la zone de météo : plus grand quand on est sur l'île elle-même. */
  radius = CLIMATE_RADIUS,
): Climate {
  const style = CLIMATES[island.climat];
  const halo = scene.add.image(island.x, island.y, 'glow')
    .setDisplaySize(radius * 2.6, radius * 2.6)
    .setTint(style.halo[0])
    .setAlpha(style.halo[1])
    .setDepth(depth.halo);
  if (style.blend !== undefined) halo.setBlendMode(style.blend);
  if (reducedMotion) return { setActive: () => undefined };

  const zone = new Phaser.Geom.Circle(0, 0, radius);
  // zone plus grande : on émet plus souvent pour garder la même densité (dans la limite du raisonnable)
  const density = Math.min(4, (radius / CLIMATE_RADIUS) ** 2);
  const emitters = style.emitters(zone).map(([texture, config]) => {
    const e = scene.add.particles(island.x, island.y, texture, config).setDepth(depth.weather);
    if (density > 1 && e.frequency > 0) e.frequency /= density;
    return e;
  });

  let flash: Phaser.GameObjects.Image | null = null;
  let timer: Phaser.Time.TimerEvent | null = null;
  if (style.lightning) {
    flash = scene.add.image(island.x, island.y, 'glow')
      .setDisplaySize(radius * 2.6, radius * 2.6)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(depth.weather);
    const strike = () => {
      if (flash) scene.tweens.add({ targets: flash, alpha: { from: 0.7, to: 0 }, duration: 380, ease: 'Quad.easeOut' });
      timer = scene.time.delayedCall(2200 + Math.random() * 3500, strike);
    };
    timer = scene.time.delayedCall(1500, strike);
  }

  let active = true;
  return {
    setActive(on: boolean) {
      if (on === active) return;
      active = on;
      emitters.forEach((e) => {
        e.emitting = on;
        e.setVisible(on);
      });
      if (timer) timer.paused = !on;
    },
  };
}
