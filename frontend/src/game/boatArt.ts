import type { Boat, BoatPaint } from '../models/types';
import { INK } from './inkStyle';

/**
 * Le bateau du joueur vu de dessus, proue vers le haut, au Canvas 2D (sans Phaser : l'écran du chantier
 * naval s'en sert aussi pour l'aperçu). Les couleurs viennent du chantier (`BoatPaint`).
 */

type Ctx = CanvasRenderingContext2D;

export const DEFAULT_PAINT: BoatPaint = {
  coque: { wood: '#b5653a', deck: '#e6b47c' },
  voile: { colors: ['#fffdf6'] },
  pavillon: { color: '#e63946' },
};

/** Taille de dessin (avant l'échelle) de chaque bateau. */
export const BOAT_SIZE: Record<Boat | 'rival', { w: number; h: number }> = {
  voilier: { w: 44, h: 76 },
  barque: { w: 36, h: 60 },
  'hors-bord': { w: 40, h: 74 },
  rival: { w: 44, h: 76 },
};

function hullPath(ctx: Ctx, w: number, h: number, inset: number) {
  const cx = w / 2;
  ctx.beginPath();
  ctx.moveTo(cx, 4 + inset);
  ctx.quadraticCurveTo(w - 6 - inset, h * 0.34 + inset * 0.3, w - 9 - inset, h - 14 - inset);
  ctx.lineTo(9 + inset, h - 14 - inset);
  ctx.quadraticCurveTo(6 + inset, h * 0.34 + inset * 0.3, cx, 4 + inset);
  ctx.closePath();
}

export function hull(ctx: Ctx, w: number, h: number, wood: string, deck: string, shine = false) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(w / 2 + 2, h * 0.56, w * 0.36, h * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = wood;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  hullPath(ctx, w, h, 0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deck;
  hullPath(ctx, w, h, 6);
  ctx.fill();
  if (shine) {
    // reflets de la coque dorée
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.3, h * 0.3);
    ctx.quadraticCurveTo(w * 0.24, h * 0.5, w * 0.27, h * 0.7);
    ctx.stroke();
  }
}

/** La voile, vue de dessus : un croissant gonflé par le vent, à bandes de couleur, étoilé ou non. */
export function sail(ctx: Ctx, w: number, y: number, colors: string[], stars = false) {
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(4, y + 2);
    ctx.quadraticCurveTo(w / 2, y - 16, w - 4, y + 2);
    ctx.lineTo(w - 4, y + 6);
    ctx.quadraticCurveTo(w / 2, y - 5, 4, y + 6);
    ctx.closePath();
  };
  ctx.save();
  shape();
  ctx.clip();
  const band = colors.length > 2 ? (w - 8) / colors.length : 5;
  for (let x = 4, i = 0; x < w - 4; x += band, i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, y - 20, band + 0.5, 30);
  }
  if (stars) {
    ctx.fillStyle = '#ffe27a';
    for (const [sx, sy] of [[0.2, 1], [0.38, -3], [0.55, -2], [0.72, 0], [0.86, 3]]) {
      ctx.beginPath();
      ctx.arc(w * sx, y + sy, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  shape();
  ctx.stroke();
  ctx.fillStyle = '#5b2e14';
  ctx.beginPath();
  ctx.arc(w / 2, y + 2, 3, 0, Math.PI * 2);
  ctx.fill();
}

/** Le pavillon, flottant à l'arrière du bateau. */
export function flag(ctx: Ctx, x: number, y: number, paint: BoatPaint['pavillon']) {
  ctx.strokeStyle = '#5b2e14';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + 6);
  ctx.stroke();
  ctx.fillStyle = paint.color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x, y - 2);
  ctx.lineTo(x + 13, y - 1);
  ctx.lineTo(x + 12, y + 8);
  ctx.lineTo(x, y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (paint.symbol) {
    ctx.fillStyle = paint.ink ?? INK;
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(paint.symbol, x + 6.5, y + 3.5);
  }
}

/** Dessine un bateau du joueur (à l'échelle `k`) avec les couleurs du chantier. */
export function paintBoat(ctx: Ctx, kind: Boat, paint: BoatPaint = DEFAULT_PAINT, k = 1) {
  const { w, h } = BOAT_SIZE[kind];
  ctx.save();
  ctx.scale(k, k);
  const { wood, deck, shine } = paint.coque;
  if (kind === 'voilier') {
    hull(ctx, w, h, wood, deck, shine);
    sail(ctx, w, 30, paint.voile.colors, paint.voile.stars);
    flag(ctx, w / 2, h - 26, paint.pavillon);
  } else if (kind === 'barque') {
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
    hull(ctx, w, h, wood, deck, shine);
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(10, 26, 16, 3);
    ctx.fillRect(10, 36, 16, 3);
    flag(ctx, w / 2, h - 24, paint.pavillon);
  } else {
    hull(ctx, w, h, wood, deck, shine);
    ctx.fillStyle = paint.pavillon.color;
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
    flag(ctx, w / 2 - 6, h - 30, paint.pavillon);
  }
  ctx.restore();
}
