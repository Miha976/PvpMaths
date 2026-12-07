import Phaser from 'phaser';
import type { BoatPaint } from '../models/types';
import { BOAT_SIZE, DEFAULT_PAINT, hull, paintBoat, sail, modeleOf } from './boatArt';
import { ART_HALF, paintForgottenIsland, paintIsland } from './islandArt';
import { INK, PAPER, paintSeaTile } from './inkStyle';
import type { WorldIsland } from './world';

/**
 * Textures communes à la carte du monde et à la course en mer, dessinées au Canvas 2D une seule fois
 * (aucune image à télécharger).
 */

type Ctx = CanvasRenderingContext2D;

/** Les bateaux sont dessinés 2 fois plus grands qu'affichés, pour rester nets sur écran haute densité. */
export const BOAT_SCALE = 0.5;

export function canvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return;
  draw(tex.getContext());
  tex.refresh();
}

/** Motif de la mer, à l'aquarelle, qui se répète (TileSprite). */
export function createSeaTexture(scene: Phaser.Scene): void {
  canvas(scene, 'waves', 512, 512, (ctx) => paintSeaTile(ctx, 512));
}

/**
 * Écume autour des côtes : un anneau blanc irrégulier, posé sous l'île, qui s'élargit et s'efface
 * en boucle (la vague qui lèche la plage). Rayon intérieur : 0,5 de la texture.
 */
export function createFoamTexture(scene: Phaser.Scene): void {
  canvas(scene, 'foam', 256, 256, (ctx) => {
    ctx.translate(128, 128);
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.75 - k * 0.22})`;
      ctx.lineWidth = 5 - k * 1.2;
      ctx.setLineDash([26 - k * 6, 8 + k * 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 66 + k * 9, k, Math.PI * 2 + k);
      ctx.stroke();
    }
  });
}

/** Les écritures sur la carte : à l'encre, détourées de papier pour rester lisibles sur l'eau. */
export function labelStyle(size: number): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: '"Baloo 2", "Lexend", sans-serif',
    fontSize: `${size}px`,
    fontStyle: '800',
    color: INK,
    stroke: PAPER,
    strokeThickness: Math.round(size / 3.2),
    resolution: Math.min(2, window.devicePixelRatio || 1) * 1.5,
  };
}

/** Texture d'une île (dessin selon son biome), à la résolution d'affichage probable. Renvoie l'échelle à appliquer. */
export function forgottenTexture(scene: Phaser.Scene): { key: string; scale: number } {
  const k = Math.min(2, window.devicePixelRatio || 1) >= 1.5 ? 1.5 : 1;
  canvas(scene, 'ile-oubliee', Math.ceil(ART_HALF * 2 * k), Math.ceil(ART_HALF * 2 * k), (ctx) => paintForgottenIsland(ctx, k));
  return { key: 'ile-oubliee', scale: 1 / k };
}

export function islandTexture(scene: Phaser.Scene, island: WorldIsland): { key: string; scale: number } {
  const k = Math.min(2, window.devicePixelRatio || 1) >= 1.5 ? 1.5 : 1;
  const key = `ile-${island.key}`;
  canvas(scene, key, Math.ceil(ART_HALF * 2 * k), Math.ceil(ART_HALF * 2 * k), (ctx) => paintIsland(ctx, island, k));
  return { key, scale: 1 / k };
}

/**
 * Les bateaux de la course (barque, voilier, hors-bord), décorés au chantier naval, et celui du rival.
 * Clés : `boat-barque`, `boat-voilier`, `boat-hors-bord`, `boat-rival`.
 */
export function createBoatTextures(scene: Phaser.Scene, paint: BoatPaint = DEFAULT_PAINT): void {
  const k = 2;
  for (const kind of ['voilier', 'barque', 'hors-bord'] as const) {
    const { w, h } = BOAT_SIZE[kind];
    canvas(scene, BOAT_KEYS[kind], w * k, h * k, (ctx) => paintBoat(ctx, kind, paint, k));
  }
  // le bateau du chantier, celui du joueur sur la carte et en duel
  const mine = modeleOf(paint);
  const size = BOAT_SIZE[mine];
  canvas(scene, 'boat-mine', size.w * k, size.h * k, (ctx) => paintBoat(ctx, mine, paint, k));
  canvas(scene, 'boat-rival', 44 * k, 76 * k, (ctx) => {
    ctx.scale(k, k);
    hull(ctx, 44, 76, '#37474f', '#607d8b');
    sail(ctx, 44, 30, ['#e5484d']);
  });
}

export const BOAT_KEYS = { barque: 'boat-barque', voilier: 'boat-voilier', 'hors-bord': 'boat-hors-bord' } as const;

/**
 * Épave (une question du cahier d'erreurs coulée en mer) : coque à moitié engloutie et penchée,
 * mât cassé, pavillon déchiré, rides sur l'eau. Vue de côté, comme les « ? » des îles inconnues.
 */
export function createWreckTexture(scene: Phaser.Scene): void {
  const k = 2;
  canvas(scene, 'wreck', 120 * k, 104 * k, (ctx) => {
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // rides sur l'eau
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(60, 84, 50, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(60, 86, 58, 15, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.save();
    ctx.translate(60, 78);
    ctx.rotate(-0.28);
    // mât cassé et pavillon déchiré
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillStyle = '#7a4a2a';
    ctx.beginPath();
    ctx.rect(-2.5, -52, 5, 46);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(2.5, -50);
    ctx.lineTo(26, -46);
    ctx.lineTo(19, -40);
    ctx.lineTo(25, -34);
    ctx.lineTo(2.5, -32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // coque qui sort de l'eau (la moitié avant)
    ctx.fillStyle = '#6b3f22';
    ctx.beginPath();
    ctx.moveTo(-40, -6);
    ctx.lineTo(30, -6);
    ctx.quadraticCurveTo(44, -8, 48, -20);
    ctx.lineTo(42, 4);
    ctx.lineTo(-40, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // planches et hublot
    ctx.strokeStyle = 'rgba(29,43,83,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-36, -1);
    ctx.lineTo(40, -1);
    ctx.stroke();
    ctx.fillStyle = '#3a2414';
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.arc(18, -2, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // l'eau qui recouvre l'arrière de la coque
    ctx.fillStyle = 'rgba(63,143,196,0.85)';
    ctx.beginPath();
    ctx.ellipse(60, 88, 54, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // bulles
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 1.6;
    for (const [x, y, r] of [[24, 70, 3], [16, 60, 2.2], [98, 74, 2.6]] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

/**
 * Bouteilles à la mer, vues un peu de côté : verre vert, bouchon, message roulé dedans.
 * `bottle-duo` : la bouteille à deux bouchons (verre ambré, un bouchon à chaque bout).
 */
export function createBottleTexture(scene: Phaser.Scene): void {
  drawBottle(scene, 'bottle', 'rgba(88, 170, 120, 0.9)', false);
  drawBottle(scene, 'bottle-duo', 'rgba(222, 150, 60, 0.92)', true);
}

function drawBottle(scene: Phaser.Scene, key: string, glass: string, duo: boolean): void {
  const k = 2;
  canvas(scene, key, 90 * k, 70 * k, (ctx) => {
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // rides sur l'eau
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(45, 50, 36, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(45, 40);
    ctx.rotate(-0.35);
    // le verre (deux goulots pour la bouteille à deux bouchons)
    ctx.fillStyle = glass;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (duo) {
      ctx.moveTo(-26, -4);
      ctx.lineTo(-16, -4);
      ctx.quadraticCurveTo(-14, -9, -6, -9);
    } else {
      ctx.moveTo(-26, -9);
    }
    ctx.lineTo(6, -9);
    ctx.quadraticCurveTo(14, -9, 16, -4);
    ctx.lineTo(26, -4);
    ctx.lineTo(26, 4);
    ctx.lineTo(16, 4);
    ctx.quadraticCurveTo(14, 9, 6, 9);
    if (duo) {
      ctx.lineTo(-6, 9);
      ctx.quadraticCurveTo(-14, 9, -16, 4);
      ctx.lineTo(-26, 4);
    } else {
      ctx.lineTo(-26, 9);
      ctx.quadraticCurveTo(-30, 0, -26, -9);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // le message roulé
    ctx.fillStyle = '#f3e6c4';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const roll = duo ? -12 : -20;
    ctx.rect(roll, -4.5, 22, 9);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#c0392b';
    ctx.beginPath();
    ctx.moveTo(roll + 11, -4.5);
    ctx.lineTo(roll + 11, 4.5);
    ctx.stroke();
    // le bouchon
    ctx.fillStyle = '#b07a45';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(26, -4.5, 7, 9);
    if (duo) ctx.rect(-33, -4.5, 7, 9);
    ctx.fill();
    ctx.stroke();
    // reflet
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(duo ? -10 : -22, -5.5);
    ctx.lineTo(-4, -5.5);
    ctx.stroke();
    ctx.restore();
  });
}
