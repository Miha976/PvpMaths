import Phaser from 'phaser';
import { ART_HALF, paintIsland } from './islandArt';
import { INK, PAPER, paintSeaTile } from './inkStyle';
import type { WorldIsland } from './world';

/**
 * Textures communes à la carte du monde et à la course en mer, dessinées au Canvas 2D une seule fois
 * (aucune image à télécharger).
 */

type Ctx = CanvasRenderingContext2D;

/** Les bateaux sont dessinés 2 fois plus grands qu'affichés, pour rester nets sur écran haute densité. */
export const BOAT_SCALE = 0.5;

function canvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void): void {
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
export function islandTexture(scene: Phaser.Scene, island: WorldIsland): { key: string; scale: number } {
  const k = Math.min(2, window.devicePixelRatio || 1) >= 1.5 ? 1.5 : 1;
  const key = `ile-${island.key}`;
  canvas(scene, key, Math.ceil(ART_HALF * 2 * k), Math.ceil(ART_HALF * 2 * k), (ctx) => paintIsland(ctx, island, k));
  return { key, scale: 1 / k };
}

/** Coque vue de dessus, proue vers le haut. */
function hull(ctx: Ctx, w: number, h: number, wood: string, deck: string, edge: string) {
  const cx = w / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(cx + 2, h * 0.56, w * 0.36, h * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = wood;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx, 4);
  ctx.quadraticCurveTo(w - 6, h * 0.34, w - 9, h - 14);
  ctx.lineTo(9, h - 14);
  ctx.quadraticCurveTo(6, h * 0.34, cx, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deck;
  ctx.beginPath();
  ctx.moveTo(cx, 10);
  ctx.quadraticCurveTo(w - 11, h * 0.36, w - 13, h - 18);
  ctx.lineTo(13, h - 18);
  ctx.quadraticCurveTo(11, h * 0.36, cx, 10);
  ctx.closePath();
  ctx.fill();
}

function sail(ctx: Ctx, w: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(6, y);
  ctx.quadraticCurveTo(w / 2, y - 12, w - 6, y);
  ctx.lineTo(w - 6, y + 4);
  ctx.quadraticCurveTo(w / 2, y - 4, 6, y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5b2e14';
  ctx.beginPath();
  ctx.arc(w / 2, y + 2, 3, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Les bateaux de la course (barque, voilier, hors-bord) et celui du rival.
 * Clés : `boat-barque`, `boat-voilier`, `boat-hors-bord`, `boat-rival`.
 */
export function createBoatTextures(scene: Phaser.Scene): void {
  const k = 2;
  canvas(scene, 'boat-voilier', 44 * k, 76 * k, (ctx) => {
    ctx.scale(k, k);
    hull(ctx, 44, 76, '#b5653a', '#e6b47c', INK);
    sail(ctx, 44, 30, '#fffdf6');
    ctx.fillStyle = '#e63946';
    ctx.fillRect(20, 14, 4, 6);
  });
  canvas(scene, 'boat-barque', 36 * k, 60 * k, (ctx) => {
    ctx.scale(k, k);
    // rames de chaque côté
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, 34);
    ctx.lineTo(14, 28);
    ctx.moveTo(34, 34);
    ctx.lineTo(22, 28);
    ctx.stroke();
    hull(ctx, 36, 60, '#8d6e63', '#c9b8b0', INK);
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(10, 26, 16, 3);
    ctx.fillRect(10, 36, 16, 3);
  });
  canvas(scene, 'boat-hors-bord', 40 * k, 74 * k, (ctx) => {
    ctx.scale(k, k);
    hull(ctx, 40, 74, '#f5f5f5', '#ffffff', INK);
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(20, 8);
    ctx.lineTo(29, 30);
    ctx.lineTo(11, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#90caf9';
    ctx.fillRect(12, 32, 16, 6);
    ctx.fillStyle = '#263238';
    ctx.fillRect(15, 58, 10, 8);
  });
  canvas(scene, 'boat-rival', 44 * k, 76 * k, (ctx) => {
    ctx.scale(k, k);
    hull(ctx, 44, 76, '#37474f', '#607d8b', INK);
    sail(ctx, 44, 30, '#e5484d');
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
