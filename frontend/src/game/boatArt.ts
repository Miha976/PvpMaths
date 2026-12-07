import type { Boat, BoatPaint, Modele } from '../models/types';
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

/** Taille de dessin (avant l'échelle) de chaque bateau : les grands bateaux du chantier sont plus grands. */
export const BOAT_SIZE: Record<Boat | Modele | 'rival', { w: number; h: number }> = {
  voilier: { w: 44, h: 76 },
  barque: { w: 36, h: 60 },
  'hors-bord': { w: 40, h: 74 },
  rival: { w: 44, h: 76 },
  catamaran: { w: 58, h: 82 },
  goelette: { w: 50, h: 98 },
  yacht: { w: 54, h: 104 },
  pirate: { w: 72, h: 128 },
};

/** Le bateau du joueur (celui du chantier). */
export const modeleOf = (paint?: BoatPaint): Modele => paint?.bateau?.modele ?? 'voilier';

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
export function sail(ctx: Ctx, w: number, y: number, colors: string[], stars = false, belly = 16, inner = 5) {
  // `belly` : combien la voile est gonflée vers l'avant ; `inner` : le creux de son bord arrière
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(4, y + 2);
    ctx.quadraticCurveTo(w / 2, y - belly, w - 4, y + 2);
    ctx.lineTo(w - 4, y + 6);
    ctx.quadraticCurveTo(w / 2, y - inner, 4, y + 6);
    ctx.closePath();
  };
  ctx.save();
  shape();
  ctx.clip();
  const band = colors.length > 2 ? (w - 8) / colors.length : 5;
  for (let x = 4, i = 0; x < w - 4; x += band, i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, y - belly - 4, band + 0.5, belly + 14);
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

/** Une voile de largeur `w`, posée à partir de `x` (voir `sail`). */
function sailAt(ctx: Ctx, x: number, w: number, y: number, paint: BoatPaint, belly = 16, inner = 5) {
  ctx.save();
  ctx.translate(x, 0);
  sail(ctx, w, y, paint.voile.colors, paint.voile.stars, belly, inner);
  ctx.restore();
}

/** Coque fine (flotteur de catamaran), de largeur `w`, posée à partir de `x`. */
function slimHull(ctx: Ctx, x: number, w: number, h: number, wood: string, deck: string) {
  const path = (i: number) => {
    ctx.beginPath();
    ctx.moveTo(x + w / 2, 3 + i);
    ctx.quadraticCurveTo(x + w - i, h * 0.35, x + w - i, h - 10 - i);
    ctx.quadraticCurveTo(x + w / 2, h - 4 - i, x + i, h - 10 - i);
    ctx.quadraticCurveTo(x + i, h * 0.35, x + w / 2, 3 + i);
    ctx.closePath();
  };
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(x + w / 2 + 2, h * 0.56, w * 0.5, h * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = wood;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  path(0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deck;
  path(4);
  ctx.fill();
}

/** Beaupré : le mât couché qui dépasse à l'avant des grands voiliers. */
function bowsprit(ctx: Ctx, cx: number, from: number, to: number) {
  ctx.strokeStyle = '#5b2e14';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, from);
  ctx.lineTo(cx, to);
  ctx.stroke();
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Catamaran : deux coques fines, un filet tendu entre elles, une grande voile. */
function catamaran(ctx: Ctx, paint: BoatPaint) {
  const { w, h } = BOAT_SIZE.catamaran;
  const { wood, deck } = paint.coque;
  for (const x of [1, w - 17]) slimHull(ctx, x, 16, h, wood, deck);
  // le filet (trampoline) entre les coques
  ctx.fillStyle = 'rgba(255,253,246,0.75)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.fillRect(15, 26, w - 30, 30);
  ctx.strokeRect(15, 26, w - 30, 30);
  ctx.strokeStyle = 'rgba(29,43,83,0.35)';
  ctx.lineWidth = 0.8;
  for (let x = 19; x < w - 15; x += 4) {
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x, 56);
    ctx.stroke();
  }
  // les traverses et le cockpit à l'arrière
  ctx.fillStyle = deck;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  roundRect(ctx, 13, 56, w - 26, 12, 3);
  ctx.fill();
  ctx.stroke();
  sailAt(ctx, 6, w - 12, 36, paint);
  flag(ctx, w / 2 - 6, h - 22, paint.pavillon);
}

/** Goélette : coque longue, deux mâts et deux voiles, beaupré à l'avant. */
function goelette(ctx: Ctx, paint: BoatPaint) {
  const { w, h } = BOAT_SIZE.goelette;
  const { wood, deck, shine } = paint.coque;
  bowsprit(ctx, w / 2, 14, 1);
  hull(ctx, w, h, wood, deck, shine);
  // les planches du pont
  ctx.strokeStyle = 'rgba(91,46,20,0.25)';
  ctx.lineWidth = 1;
  for (let y = 24; y < h - 20; y += 7) {
    ctx.beginPath();
    ctx.moveTo(w * 0.28, y);
    ctx.lineTo(w * 0.72, y);
    ctx.stroke();
  }
  sailAt(ctx, 4, w - 8, 34, paint);
  sailAt(ctx, 2, w - 4, 62, paint);
  flag(ctx, w / 2, h - 26, paint.pavillon);
}

/** Yacht : coque effilée, cabine vitrée, pont en teck, bande de la couleur de la voile. */
function yacht(ctx: Ctx, paint: BoatPaint) {
  const { w, h } = BOAT_SIZE.yacht;
  const { wood, deck, shine } = paint.coque;
  hull(ctx, w, h, wood, deck, shine);
  // le pont arrière en teck
  ctx.fillStyle = '#c8864a';
  roundRect(ctx, 12, h - 38, w - 24, 20, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(91,46,20,0.4)';
  ctx.lineWidth = 0.8;
  for (let x = 15; x < w - 12; x += 3.5) {
    ctx.beginPath();
    ctx.moveTo(x, h - 37);
    ctx.lineTo(x, h - 19);
    ctx.stroke();
  }
  // la cabine, avec la bande de couleur et les vitres
  ctx.fillStyle = '#fbfbf8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  roundRect(ctx, 11, 30, w - 22, 38, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = paint.voile.colors.find((c) => c !== '#fffdf6') ?? '#2f6bff';
  ctx.fillRect(13, 58, w - 26, 5);
  ctx.fillStyle = '#5fa8d8';
  roundRect(ctx, 15, 33, w - 30, 10, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(18, 35, 6, 2);
  // le mât radar
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(w / 2, 50, 2.5, 0, Math.PI * 2);
  ctx.fill();
  flag(ctx, w / 2 - 6, h - 22, paint.pavillon);
}

/** Bateau pirate : grande coque, château arrière, trois mâts à voiles carrées, canons et vigie. */
function pirate(ctx: Ctx, paint: BoatPaint) {
  const { w, h } = BOAT_SIZE.pirate;
  const { wood, deck, shine } = paint.coque;
  bowsprit(ctx, w / 2, 18, 1);
  hull(ctx, w, h, wood, deck, shine);
  // les canons, de chaque côté
  ctx.fillStyle = '#263238';
  for (const y of [44, 60, 76, 92]) {
    const inset = y < 60 ? 9 : 6;
    ctx.fillRect(inset - 1, y, 6, 4);
    ctx.fillRect(w - inset - 5, y, 6, 4);
  }
  // le château arrière, un pont plus haut
  ctx.fillStyle = wood;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  roundRect(ctx, 14, h - 40, w - 28, 24, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = deck;
  roundRect(ctx, 18, h - 37, w - 36, 18, 3);
  ctx.fill();
  // trois voiles carrées (vues de dessus : de larges bandes gonflées), la vigie sur le grand mât
  sailAt(ctx, 6, w - 12, 36, paint, 24, 2);
  sailAt(ctx, -2, w + 4, 64, paint, 26, 2);
  sailAt(ctx, 3, w - 6, 92, paint, 24, 2);
  ctx.fillStyle = '#8d5a33';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(w / 2, 60, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  flag(ctx, w / 2 - 2, h - 34, paint.pavillon);
}

/** Dessine un bateau du joueur (à l'échelle `k`) avec les couleurs du chantier. */
export function paintBoat(ctx: Ctx, kind: Boat | Modele, paint: BoatPaint = DEFAULT_PAINT, k = 1) {
  const { w, h } = BOAT_SIZE[kind];
  ctx.save();
  ctx.scale(k, k);
  const { wood, deck, shine } = paint.coque;
  if (kind === 'catamaran') catamaran(ctx, paint);
  else if (kind === 'goelette') goelette(ctx, paint);
  else if (kind === 'yacht') yacht(ctx, paint);
  else if (kind === 'pirate') pirate(ctx, paint);
  else if (kind === 'voilier') {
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
