import Phaser from 'phaser';
import { ART_HALF, paintIsland } from './islandArt';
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

/** Motif de vagues qui se répète (TileSprite). */
export function createSeaTexture(scene: Phaser.Scene): void {
  canvas(scene, 'waves', 256, 256, (ctx) => {
    ctx.fillStyle = '#2189c9';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const rng = new Phaser.Math.RandomDataGenerator(['vagues']);
    for (let k = 0; k < 22; k++) {
      const x = rng.between(0, 256);
      const y = rng.between(0, 256);
      for (const dx of [0, -256, 256]) {
        for (const dy of [0, -256, 256]) {
          ctx.beginPath();
          ctx.arc(x + dx, y + dy, 9, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        }
      }
    }
  });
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
  ctx.lineWidth = 2;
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
  ctx.strokeStyle = '#1e2a3a';
  ctx.lineWidth = 1.5;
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
    hull(ctx, 44, 76, '#a0522d', '#d9a066', '#5b2e14');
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
    hull(ctx, 36, 60, '#8d6e63', '#bcaaa4', '#4e342e');
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(10, 26, 16, 3);
    ctx.fillRect(10, 36, 16, 3);
  });
  canvas(scene, 'boat-hors-bord', 40 * k, 74 * k, (ctx) => {
    ctx.scale(k, k);
    hull(ctx, 40, 74, '#f5f5f5', '#ffffff', '#1e2a3a');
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
    hull(ctx, 44, 76, '#37474f', '#607d8b', '#1c262b');
    sail(ctx, 44, 30, '#e5484d');
  });
}

export const BOAT_KEYS = { barque: 'boat-barque', voilier: 'boat-voilier', 'hors-bord': 'boat-hors-bord' } as const;
