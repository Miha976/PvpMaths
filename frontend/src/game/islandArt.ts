import type { Biome } from '../models/types';
import { inkOutline, INK, paperGrain, watercolorBlooms, watercolorEdge } from './inkStyle';
import { distanceToTrail, type IslandLayout } from './islandLayout';
import { ISLAND_RADIUS, seededRandom, type WorldIsland } from './world';

/**
 * Dessin des îles, entièrement au Canvas 2D : aucune image à télécharger, et un nouveau métier
 * n'a besoin que d'un `biome` dans son TOML. Le dessin est fait une seule fois par île, dans une
 * texture (le jeu ne redessine rien à chaque image).
 */

/** Demi-côté de la texture d'une île, en pixels du monde (hauts-fonds compris). */
export const ART_HALF = 225;

type Rng = () => number;
type Ctx = CanvasRenderingContext2D;

interface BiomeStyle {
  sand: string;
  land: string;
  land2: string;
  /** Combien d'objets poser sur l'île. */
  items: number;
  /** Dessine un objet du paysage ; `i` permet d'alterner les objets. */
  item: (ctx: Ctx, x: number, y: number, s: number, rng: Rng, i: number) => void;
  /** Grand élément du paysage (volcan, montagne…), dessiné avant les petits objets. */
  landmark?: (ctx: Ctx, rng: Rng) => void;
}

const R = ISLAND_RADIUS;

// ------------------------------------------------------------------ objets
function shadow(ctx: Ctx, x: number, y: number, w: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, w, w * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function tree(ctx: Ctx, x: number, y: number, s: number, leaf: string, dark: string) {
  shadow(ctx, x, y, 10 * s);
  ctx.fillStyle = '#7a4a26';
  ctx.fillRect(x - 2 * s, y - 8 * s, 4 * s, 9 * s);
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(x, y - 13 * s, 11 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = leaf;
  ctx.beginPath();
  ctx.arc(x - 2 * s, y - 15 * s, 8 * s, 0, Math.PI * 2);
  ctx.fill();
}

function pine(ctx: Ctx, x: number, y: number, s: number, color: string, snow = false) {
  shadow(ctx, x, y, 9 * s);
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(x - 2 * s, y - 5 * s, 4 * s, 6 * s);
  for (let k = 0; k < 3; k++) {
    const w = (12 - k * 3) * s;
    const top = y - (10 + k * 8) * s;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w, top + 10 * s);
    ctx.lineTo(x + w, top + 10 * s);
    ctx.lineTo(x, top - 6 * s);
    ctx.closePath();
    ctx.fill();
    if (snow) {
      ctx.fillStyle = '#f4f9ff';
      ctx.beginPath();
      ctx.moveTo(x - w * 0.35, top + 0 * s);
      ctx.lineTo(x + w * 0.35, top + 0 * s);
      ctx.lineTo(x, top - 6 * s);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function palm(ctx: Ctx, x: number, y: number, s: number) {
  shadow(ctx, x, y, 10 * s);
  ctx.strokeStyle = '#8b5a2b';
  ctx.lineWidth = 3.5 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 6 * s, y - 12 * s, x + 2 * s, y - 24 * s);
  ctx.stroke();
  ctx.fillStyle = '#2f9e44';
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(x + 2 * s + Math.cos(a) * 8 * s, y - 24 * s + Math.sin(a) * 4 * s, 10 * s, 3.5 * s, a, 0, Math.PI * 2);
    ctx.fill();
  }
}

function house(ctx: Ctx, x: number, y: number, s: number, wall: string, roof: string) {
  shadow(ctx, x, y, 14 * s);
  ctx.fillStyle = wall;
  ctx.fillRect(x - 10 * s, y - 14 * s, 20 * s, 14 * s);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 13 * s, y - 13 * s);
  ctx.lineTo(x + 13 * s, y - 13 * s);
  ctx.lineTo(x, y - 25 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5b3a1e';
  ctx.fillRect(x - 3 * s, y - 8 * s, 6 * s, 8 * s);
}

function tower(ctx: Ctx, x: number, y: number, s: number, body: string, windows: string, glow = false) {
  const h = (26 + ((x * 7 + y * 3) % 18)) * s;
  shadow(ctx, x, y, 12 * s);
  ctx.fillStyle = body;
  ctx.fillRect(x - 9 * s, y - h, 18 * s, h);
  ctx.save();
  if (glow) {
    ctx.shadowColor = windows;
    ctx.shadowBlur = 8 * s;
  }
  ctx.fillStyle = windows;
  for (let wy = y - h + 4 * s; wy < y - 5 * s; wy += 7 * s) {
    ctx.fillRect(x - 6 * s, wy, 4 * s, 3 * s);
    ctx.fillRect(x + 2 * s, wy, 4 * s, 3 * s);
  }
  ctx.restore();
}

function rock(ctx: Ctx, x: number, y: number, s: number, color: string) {
  shadow(ctx, x, y, 9 * s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 10 * s, y);
  ctx.lineTo(x - 6 * s, y - 9 * s);
  ctx.lineTo(x + 3 * s, y - 11 * s);
  ctx.lineTo(x + 10 * s, y - 3 * s);
  ctx.lineTo(x + 8 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(x - 6 * s, y - 9 * s);
  ctx.lineTo(x + 3 * s, y - 11 * s);
  ctx.lineTo(x, y - 5 * s);
  ctx.closePath();
  ctx.fill();
}

function flowers(ctx: Ctx, x: number, y: number, s: number, rng: Rng, colors: string[]) {
  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = colors[k % colors.length];
    ctx.beginPath();
    ctx.arc(x + (rng() - 0.5) * 22 * s, y + (rng() - 0.5) * 12 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function field(ctx: Ctx, x: number, y: number, s: number, a: string, b: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.25);
  for (let k = 0; k < 5; k++) {
    ctx.fillStyle = k % 2 ? a : b;
    ctx.fillRect(-18 * s, -12 * s + k * 5 * s, 36 * s, 5 * s);
  }
  ctx.restore();
}

function gear(ctx: Ctx, x: number, y: number, s: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const rr = (k % 2 ? 9 : 12) * s;
    ctx.lineTo(x + Math.cos(a) * rr, y - 10 * s + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3d4a54';
  ctx.beginPath();
  ctx.arc(x, y - 10 * s, 4 * s, 0, Math.PI * 2);
  ctx.fill();
}

function factory(ctx: Ctx, x: number, y: number, s: number) {
  shadow(ctx, x, y, 16 * s);
  ctx.fillStyle = '#8d6e63';
  ctx.fillRect(x - 14 * s, y - 14 * s, 28 * s, 14 * s);
  ctx.fillStyle = '#6d4c41';
  ctx.fillRect(x + 4 * s, y - 32 * s, 6 * s, 20 * s);
  ctx.fillStyle = '#5d4037';
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.moveTo(x - 14 * s + k * 9 * s, y - 14 * s);
    ctx.lineTo(x - 5 * s + k * 9 * s, y - 14 * s);
    ctx.lineTo(x - 5 * s + k * 9 * s, y - 20 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function tent(ctx: Ctx, x: number, y: number, s: number, color: string) {
  shadow(ctx, x, y, 12 * s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, y);
  ctx.lineTo(x + 12 * s, y);
  ctx.lineTo(x, y - 20 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(x, y - 20 * s);
  ctx.lineTo(x + 3 * s, y);
  ctx.lineTo(x - 3 * s, y);
  ctx.closePath();
  ctx.fill();
}

function crane(ctx: Ctx, x: number, y: number, s: number) {
  ctx.strokeStyle = '#f2b705';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 44 * s);
  ctx.lineTo(x + 30 * s, y - 44 * s);
  ctx.moveTo(x - 10 * s, y - 44 * s);
  ctx.lineTo(x, y - 44 * s);
  ctx.stroke();
  ctx.lineWidth = 1.2 * s;
  ctx.strokeStyle = '#333';
  ctx.beginPath();
  ctx.moveTo(x + 24 * s, y - 44 * s);
  ctx.lineTo(x + 24 * s, y - 26 * s);
  ctx.stroke();
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(x + 20 * s, y - 26 * s, 8 * s, 6 * s);
}

function scaffold(ctx: Ctx, x: number, y: number, s: number) {
  shadow(ctx, x, y, 14 * s);
  ctx.fillStyle = '#d7ccc8';
  ctx.fillRect(x - 12 * s, y - 22 * s, 24 * s, 22 * s);
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = 1.5 * s;
  for (let k = 0; k <= 3; k++) {
    ctx.beginPath();
    ctx.moveTo(x - 14 * s, y - k * 7 * s);
    ctx.lineTo(x + 14 * s, y - k * 7 * s);
    ctx.stroke();
  }
}

// ------------------------------------------------------------------ biomes
const BIOMES: Record<Biome, BiomeStyle> = {
  marees: {
    sand: '#ecd9a6', land: '#7cc576', land2: '#4f9a54', items: 9,
    item: (c, x, y, s, _rng, i) => (i % 3 === 0 ? house(c, x, y, s, '#f5f0e6', '#2f6bff') : i % 3 === 1 ? palm(c, x, y, s) : rock(c, x, y, s, '#8e9aa4')),
    landmark: (c) => lighthouse(c, -R * 0.42, -R * 0.38),
  },
  doree: {
    sand: '#f3df9c', land: '#e9c46a', land2: '#c99a2e', items: 10,
    item: (c, x, y, s, _rng, i) => (i % 3 === 0 ? house(c, x, y, s, '#fff3d6', '#c0392b') : field(c, x, y, s, '#f6d365', '#e0a930')),
    landmark: (c) => windmill(c, R * 0.38, -R * 0.36),
  },
  prairie: {
    sand: '#ecd9a6', land: '#9bd770', land2: '#5fa93c', items: 11,
    item: (c, x, y, s, _rng, i) => (i % 4 === 0 ? house(c, x, y, s, '#c0392b', '#7f2a1c') : i % 4 === 1 ? field(c, x, y, s, '#c8e27a', '#8bbf3f') : tree(c, x, y, s, '#7bc95a', '#4d9a35')),
  },
  epices: {
    sand: '#f0d49c', land: '#d98e48', land2: '#b5652a', items: 11,
    item: (c, x, y, s, rng, i) => (i % 3 === 0 ? tent(c, x, y, s, ['#e63946', '#f4a261', '#2a9d8f'][i % 3]) : i % 3 === 1 ? palm(c, x, y, s) : flowers(c, x, y, s, rng, ['#e63946', '#ffb703', '#fb8500'])),
  },
  brumes: {
    sand: '#d6d2b8', land: '#5f8f5a', land2: '#355e3b', items: 15,
    item: (c, x, y, s, _rng, i) => (i % 5 === 0 ? house(c, x, y, s, '#a1887f', '#5d4037') : pine(c, x, y, s, i % 2 ? '#2f6b3a' : '#3d7f47')),
  },
  echos: {
    sand: '#ead7b0', land: '#8fcf9a', land2: '#5aa36a', items: 11,
    item: (c, x, y, s, rng, i) => (i % 3 === 0 ? rock(c, x, y, s * 1.3, '#a89f91') : i % 3 === 1 ? flowers(c, x, y, s, rng, ['#9b5de5', '#f15bb5', '#fee440']) : tree(c, x, y, s, '#a3d977', '#6aa84f')),
    landmark: (c) => stage(c, R * 0.34, -R * 0.34),
  },
  stade: {
    sand: '#ecd9a6', land: '#7dc95e', land2: '#4f9a3c', items: 8,
    item: (c, x, y, s, rng, i) => (i % 2 ? tree(c, x, y, s, '#7bc95a', '#4d9a35') : flowers(c, x, y, s, rng, ['#ffffff', '#ffd166'])),
    landmark: (c) => stadium(c, R * 0.05, -R * 0.42),
  },
  jungle: {
    sand: '#e6d29a', land: '#3f9b4b', land2: '#1f6b30', items: 16,
    item: (c, x, y, s, _rng, i) => (i % 4 === 0 ? house(c, x, y, s, '#d7b98e', '#7a5230') : i % 2 ? palm(c, x, y, s) : tree(c, x, y, s * 1.1, '#4caf50', '#1b5e20')),
  },
  chantier: {
    sand: '#e5d3a5', land: '#c2b59b', land2: '#9a8c73', items: 9,
    item: (c, x, y, s, _rng, i) => (i % 3 === 0 ? scaffold(c, x, y, s) : i % 3 === 1 ? house(c, x, y, s, '#eceff1', '#455a64') : rock(c, x, y, s, '#bcaaa4')),
    landmark: (c) => crane(c, -R * 0.38, -R * 0.2, 1.4),
  },
  cimes: {
    sand: '#ddd8c4', land: '#9fb7a1', land2: '#6c8a70', items: 11,
    item: (c, x, y, s, _rng, i) => (i % 4 === 0 ? house(c, x, y, s, '#8d6e63', '#3e2723') : pine(c, x, y, s, '#2e5e3e', true)),
    landmark: (c) => mountains(c),
  },
  neon: {
    sand: '#b9b3c9', land: '#3b3f5c', land2: '#232640', items: 12,
    item: (c, x, y, s, _rng, i) => tower(c, x, y, s, i % 2 ? '#2b2e4a' : '#33365a', ['#00f5d4', '#f15bb5', '#fee440'][i % 3], true),
  },
  soie: {
    sand: '#f2dfc8', land: '#f4b6c9', land2: '#d985a6', items: 11,
    item: (c, x, y, s, rng, i) => (i % 3 === 0 ? tent(c, x, y, s, ['#9b5de5', '#00bbf9', '#f15bb5'][i % 3]) : i % 3 === 1 ? tree(c, x, y, s, '#ffc8dd', '#f49cbb') : flowers(c, x, y, s, rng, ['#ffffff', '#cdb4db', '#ffafcc'])),
  },
  engrenages: {
    sand: '#d8cbb0', land: '#a1a8a0', land2: '#6f7a72', items: 10,
    item: (c, x, y, s, _rng, i) => (i % 3 === 0 ? factory(c, x, y, s) : i % 3 === 1 ? gear(c, x, y, s, '#b08d57') : rock(c, x, y, s, '#78909c')),
  },
  volcan: {
    sand: '#5b4b44', land: '#6d5048', land2: '#3e2a25', items: 8,
    item: (c, x, y, s, _rng, i) => (i % 2 ? rock(c, x, y, s, '#2b1d1a') : pine(c, x, y, s * 0.9, '#3b5e3a')),
    landmark: (c) => volcano(c),
  },
  nuit: {
    sand: '#c9c3dd', land: '#4a4f7a', land2: '#2b2f55', items: 9,
    item: (c, x, y, s, _rng, i) => (i % 3 === 0 ? rock(c, x, y, s, '#6d7099') : pine(c, x, y, s, '#2c4f5e')),
    landmark: (c) => observatory(c, R * 0.3, -R * 0.38),
  },
};

// ------------------------------------------------------------ grands éléments
function lighthouse(ctx: Ctx, x: number, y: number) {
  shadow(ctx, x, y, 14);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x - 9, y);
  ctx.lineTo(x + 9, y);
  ctx.lineTo(x + 6, y - 48);
  ctx.lineTo(x - 6, y - 48);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.fillRect(x - 8, y - 18, 16, 8);
  ctx.fillRect(x - 7, y - 36, 14, 8);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(x - 6, y - 56, 12, 8);
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 56);
  ctx.lineTo(x + 8, y - 56);
  ctx.lineTo(x, y - 64);
  ctx.closePath();
  ctx.fill();
}

function windmill(ctx: Ctx, x: number, y: number) {
  shadow(ctx, x, y, 14);
  ctx.fillStyle = '#f5ebe0';
  ctx.beginPath();
  ctx.moveTo(x - 10, y);
  ctx.lineTo(x + 10, y);
  ctx.lineTo(x + 6, y - 36);
  ctx.lineTo(x - 6, y - 36);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6d4c41';
  ctx.lineWidth = 3;
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 36);
    ctx.lineTo(x + Math.cos(a) * 26, y - 36 + Math.sin(a) * 26);
    ctx.stroke();
  }
}

function stage(ctx: Ctx, x: number, y: number) {
  shadow(ctx, x, y, 24);
  ctx.fillStyle = '#6d4c41';
  ctx.fillRect(x - 22, y - 8, 44, 8);
  ctx.fillStyle = '#9b5de5';
  ctx.beginPath();
  ctx.arc(x, y - 8, 22, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#fee440';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('♪', x - 6, y - 14);
  ctx.fillText('♫', x + 8, y - 20);
}

function stadium(ctx: Ctx, x: number, y: number) {
  ctx.fillStyle = '#b0bec5';
  ctx.beginPath();
  ctx.ellipse(x, y, 46, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d84343';
  ctx.beginPath();
  ctx.ellipse(x, y, 38, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5cb85c';
  ctx.beginPath();
  ctx.ellipse(x, y, 28, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y, 33, 16, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function mountains(ctx: Ctx) {
  for (const [x, y, h] of [[-R * 0.35, -R * 0.2, 70], [-R * 0.05, -R * 0.36, 86], [R * 0.3, -R * 0.22, 64]] as const) {
    ctx.fillStyle = '#7d8a96';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.6, y);
    ctx.lineTo(x + h * 0.6, y);
    ctx.lineTo(x, y - h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5f6b75';
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + h * 0.6, y);
    ctx.lineTo(x + h * 0.1, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f6fbff';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.2, y - h * 0.66);
    ctx.lineTo(x + h * 0.2, y - h * 0.66);
    ctx.lineTo(x, y - h);
    ctx.closePath();
    ctx.fill();
  }
}

function volcano(ctx: Ctx) {
  const x = 0;
  const y = -R * 0.12;
  ctx.fillStyle = '#4e342e';
  ctx.beginPath();
  ctx.moveTo(x - 80, y);
  ctx.lineTo(x + 80, y);
  ctx.lineTo(x + 22, y - 84);
  ctx.lineTo(x - 22, y - 84);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3e2723';
  ctx.beginPath();
  ctx.moveTo(x + 10, y - 84);
  ctx.lineTo(x + 22, y - 84);
  ctx.lineTo(x + 80, y);
  ctx.lineTo(x + 30, y);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.shadowColor = '#ff7b00';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ff6d00';
  ctx.beginPath();
  ctx.ellipse(x, y - 84, 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffab40';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 82);
  ctx.quadraticCurveTo(x - 12, y - 50, x - 4, y - 30);
  ctx.lineTo(x + 2, y - 32);
  ctx.quadraticCurveTo(x - 4, y - 52, x + 4, y - 82);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function observatory(ctx: Ctx, x: number, y: number) {
  shadow(ctx, x, y, 20);
  ctx.fillStyle = '#eceff1';
  ctx.fillRect(x - 16, y - 18, 32, 18);
  ctx.fillStyle = '#cfd8dc';
  ctx.beginPath();
  ctx.arc(x, y - 18, 16, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#37474f';
  ctx.fillRect(x - 3, y - 34, 6, 12);
  ctx.strokeStyle = '#90a4ae';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y - 26);
  ctx.lineTo(x + 16, y - 42);
  ctx.stroke();
}

// ------------------------------------------------------------------- l'île
/** Contour irrégulier mais stable d'une île : rayon = R × (1 ± quelques %). */
function coast(phase: number[]): (a: number) => number {
  return (a) => 1 + 0.06 * Math.sin(3 * a + phase[0]) + 0.04 * Math.sin(5 * a + phase[1]) + 0.02 * Math.sin(9 * a + phase[2]);
}

function blob(ctx: Ctx, shape: (a: number) => number, scale: number) {
  ctx.beginPath();
  for (let k = 0; k <= 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    const r = R * scale * shape(a);
    if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

/** Dessine l'île centrée sur le canevas (taille 2 × ART_HALF × k). */
export function paintIsland(ctx: Ctx, island: WorldIsland, k: number): void {
  const rng = seededRandom(island.key);
  const shape = coast([rng() * 6.3, rng() * 6.3, rng() * 6.3]);
  const style = BIOMES[island.biome];
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(ART_HALF, ART_HALF);

  // hauts-fonds turquoise, puis plage et terre, à l'aquarelle ; la côte est tracée à l'encre
  ctx.fillStyle = 'rgba(150, 232, 232, 0.4)';
  blob(ctx, shape, 1.24);
  ctx.fill();
  ctx.fillStyle = 'rgba(185, 242, 236, 0.5)';
  blob(ctx, shape, 1.1);
  ctx.fill();
  const sand = () => blob(ctx, shape, 1);
  const land = () => blob(ctx, shape, 0.84);
  ctx.fillStyle = style.sand;
  sand();
  ctx.fill();
  watercolorEdge(ctx, sand, '#8a6a3a');
  const g = ctx.createRadialGradient(-R * 0.2, -R * 0.3, R * 0.1, 0, 0, R);
  g.addColorStop(0, style.land);
  g.addColorStop(1, style.land2);
  ctx.fillStyle = g;
  land();
  ctx.fill();
  watercolorBlooms(ctx, land, rng, R, 7);
  watercolorEdge(ctx, land, style.land2);
  inkOutline(ctx, land, 1.6, rng);
  inkOutline(ctx, sand, 2.6, rng);

  // ponton au sud, où le bateau accoste
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-11, R * 0.78, 22, R * 0.4 + 18);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(-11, R * 0.98, 22, R * 0.2 + 18);
  ctx.strokeStyle = '#5d3a1d';
  ctx.lineWidth = 1.5;
  for (let y = R * 0.8; y < R * 1.18 + 18; y += 7) {
    ctx.beginPath();
    ctx.moveTo(-11, y);
    ctx.lineTo(11, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#5d3a1d';
  for (const x of [-12, 9]) ctx.fillRect(x, R * 1.18 + 12, 4, 8);

  style.landmark?.(ctx, rng);

  // petits objets : en couronne, jamais sur le ponton ni sur l'emblème du centre ; de haut en bas pour la profondeur
  const spots: { x: number; y: number }[] = [];
  for (let tries = 0; spots.length < style.items && tries < 400; tries++) {
    const a = rng() * Math.PI * 2;
    const d = R * (0.3 + rng() * 0.42);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if ((Math.abs(x) < 26 && y > 0) || x ** 2 + (y - 30) ** 2 < 46 ** 2) continue;
    if (spots.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 26 ** 2)) continue;
    if (style.landmark && overlapsLandmark(island.biome, x, y)) continue;
    spots.push({ x, y });
  }
  spots.sort((a, b) => a.y - b.y).forEach((p, i) => style.item(ctx, p.x, p.y, 0.95 + rng() * 0.35, rng, i));

  // emblème du métier au centre
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.arc(2, 34, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fffdf6';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 30, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.font = '32px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(island.icone, 0, 32);
  ctx.restore();
  // grain du papier sur toute la peinture
  paperGrain(ctx, 0, 0, ctx.canvas.width, ctx.canvas.height, rng);
}

/** Zone occupée par le grand élément de chaque biome (approximation). */
function overlapsLandmark(biome: Biome, x: number, y: number): boolean {
  const zones: Partial<Record<Biome, [number, number, number]>> = {
    marees: [-R * 0.42, -R * 0.55, 30],
    doree: [R * 0.38, -R * 0.55, 34],
    echos: [R * 0.34, -R * 0.42, 32],
    stade: [R * 0.05, -R * 0.42, 50],
    chantier: [-R * 0.2, -R * 0.45, 36],
    cimes: [0, -R * 0.45, 70],
    volcan: [0, -R * 0.4, 70],
    nuit: [R * 0.3, -R * 0.5, 30],
  };
  const z = zones[biome];
  return !!z && (x - z[0]) ** 2 + (y - z[1]) ** 2 < z[2] ** 2;
}

// ------------------------------------------------------------ l'île vue de près
/** Demi-dimensions de la texture du sol de l'île vue de près. */
export const GROUND_HALF = { x: 760, y: 590 };

/**
 * Le sol de l'île où l'on marche : plage, terre, sentier en lacets jusqu'aux personnages, et le paysage
 * de son biome (mêmes objets que sur la carte, en plus grand). Les personnages eux-mêmes sont ajoutés
 * par la scène. Le canevas fait 2 × GROUND_HALF ; l'île est centrée.
 */
export function paintIslandGround(ctx: Ctx, island: WorldIsland, layout: IslandLayout): void {
  const rng = seededRandom(`${island.key}-sol`);
  const shape = coast([rng() * 6.3, rng() * 6.3, rng() * 6.3]);
  const style = BIOMES[island.biome];
  const { rx, ry } = layout;
  const ellipse = (sx: number, sy: number) => {
    ctx.beginPath();
    for (let k = 0; k <= 96; k++) {
      const a = (k / 96) * Math.PI * 2;
      const f = shape(a);
      const x = Math.cos(a) * rx * sx * f;
      const y = Math.sin(a) * ry * sy * f;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(GROUND_HALF.x, GROUND_HALF.y);

  ctx.fillStyle = 'rgba(150, 232, 232, 0.4)';
  ellipse(1.14, 1.16);
  ctx.fill();
  ctx.fillStyle = 'rgba(185, 242, 236, 0.5)';
  ellipse(1.06, 1.07);
  ctx.fill();
  const sand = () => ellipse(1, 1);
  const land = () => ellipse(0.9, 0.88);
  ctx.fillStyle = style.sand;
  sand();
  ctx.fill();
  watercolorEdge(ctx, sand, '#8a6a3a');
  const g = ctx.createRadialGradient(-rx * 0.2, -ry * 0.3, rx * 0.1, 0, 0, rx);
  g.addColorStop(0, style.land);
  g.addColorStop(1, style.land2);
  ctx.fillStyle = g;
  land();
  ctx.fill();
  watercolorBlooms(ctx, land, rng, rx, 14);
  watercolorEdge(ctx, land, style.land2);
  inkOutline(ctx, land, 2.2, rng);
  inkOutline(ctx, sand, 3.4, rng);

  // ponton
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-24, ry * 0.8, 48, layout.dock.y - ry * 0.8 + 30);
  ctx.strokeStyle = '#5d3a1d';
  ctx.lineWidth = 2;
  for (let y = ry * 0.82; y < layout.dock.y + 30; y += 12) {
    ctx.beginPath();
    ctx.moveTo(-24, y);
    ctx.lineTo(24, y);
    ctx.stroke();
  }

  // sentier de terre battue
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const trail = () => {
    ctx.beginPath();
    layout.trail.slice(1).forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  };
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 46;
  trail();
  ctx.stroke();
  ctx.strokeStyle = style.sand;
  ctx.lineWidth = 38;
  trail();
  ctx.stroke();

  // une place dégagée devant chaque personnage
  for (const p of layout.spots) {
    ctx.fillStyle = style.sand;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 6, 64, 34, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (style.landmark) {
    ctx.save();
    ctx.translate(rx * 0.05, -ry * 0.15);
    ctx.scale(1.6, 1.6);
    style.landmark(ctx, rng);
    ctx.restore();
  }

  // paysage : beaucoup d'objets, jamais sur le sentier ni sur les places
  const spots: { x: number; y: number }[] = [];
  for (let tries = 0; spots.length < style.items * 4 && tries < 3000; tries++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * 0.82;
    const x = Math.cos(a) * rx * d;
    const y = Math.sin(a) * ry * d;
    if (distanceToTrail(layout, { x, y }) < 60) continue;
    if (layout.spots.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 110 ** 2)) continue;
    if (style.landmark && (x - rx * 0.05) ** 2 + (y + ry * 0.15 + 60) ** 2 < 120 ** 2) continue;
    if (spots.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 46 ** 2)) continue;
    spots.push({ x, y });
  }
  spots.sort((a, b) => a.y - b.y).forEach((p, i) => style.item(ctx, p.x, p.y, 1.7 + rng() * 0.5, rng, i));
  ctx.restore();
  paperGrain(ctx, 0, 0, GROUND_HALF.x * 2, GROUND_HALF.y * 2, rng, 0.002);
}

/**
 * L'Île Oubliée (l'Île des Retrouvailles) : une petite île ronde, au sable pâle et à l'herbe bleutée, avec au
 * milieu un grand arbre dont les branches portent les bouteilles d'Odile. Même canevas qu'une île de métier.
 */
export function paintForgottenIsland(ctx: Ctx, k: number): void {
  const rng = seededRandom('ile-oubliee');
  const shape = coast([1.1, 4.2, 2.5]);
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(ART_HALF, ART_HALF);
  ctx.fillStyle = 'rgba(190, 236, 244, 0.45)';
  blob(ctx, shape, 1.24);
  ctx.fill();
  const sand = () => blob(ctx, shape, 1);
  const land = () => blob(ctx, shape, 0.82);
  ctx.fillStyle = '#f3e6c8';
  sand();
  ctx.fill();
  watercolorEdge(ctx, sand, '#9c8458');
  const g = ctx.createRadialGradient(-R * 0.2, -R * 0.3, R * 0.1, 0, 0, R);
  g.addColorStop(0, '#9fdcc4');
  g.addColorStop(1, '#5fa79a');
  ctx.fillStyle = g;
  land();
  ctx.fill();
  watercolorBlooms(ctx, land, rng, R, 7);
  watercolorEdge(ctx, land, '#4f8f86');
  inkOutline(ctx, land, 1.6, rng);
  inkOutline(ctx, sand, 2.6, rng);

  // ponton au sud
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-11, R * 0.78, 22, R * 0.4 + 18);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(-11, R * 0.98, 22, R * 0.2 + 18);

  // fleurs pâles et petits arbres autour
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rng() * 0.4;
    const d = R * (0.5 + rng() * 0.2);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    if (Math.abs(x) < 26 && y > 0) continue;
    if (i % 2) tree(ctx, x, y, 0.9, '#8fd3b0', '#4e9a7e');
    else flowers(ctx, x, y, 1, rng, ['#ffffff', '#ffd6e8', '#fff2a8']);
  }

  // le grand arbre aux bouteilles
  shadow(ctx, 0, 22, 46);
  ctx.fillStyle = '#7a4a26';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-9, 24);
  ctx.lineTo(-6, -18);
  ctx.lineTo(6, -18);
  ctx.lineTo(10, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const crown = () => {
    ctx.beginPath();
    for (const [cx, cy, r] of [[-26, -34, 26], [24, -34, 26], [0, -52, 30], [-8, -26, 24], [14, -24, 22]]) {
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
    }
  };
  ctx.fillStyle = '#3f8f6e';
  crown();
  ctx.fill();
  inkOutline(ctx, crown, 1.8, rng);
  ctx.fillStyle = '#6cc29a';
  for (const [cx, cy, r] of [[-30, -42, 12], [18, -44, 12], [-2, -62, 14]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // les bouteilles accrochées aux branches, qui brillent un peu
  for (const [bx, by, c] of [[-34, -22, '#6fcf97'], [-12, -40, '#e0a050'], [10, -58, '#6fcf97'], [30, -28, '#6fcf97'], [-24, -54, '#e0a050'], [20, -12, '#6fcf97']] as const) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx, by - 8);
    ctx.lineTo(bx, by - 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 250, 200, 0.55)';
    ctx.beginPath();
    ctx.arc(bx, by + 4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = c;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.fillRect(bx - 3, by - 2, 6, 11);
    ctx.strokeRect(bx - 3, by - 2, 6, 11);
  }
  ctx.restore();
  paperGrain(ctx, 0, 0, ctx.canvas.width, ctx.canvas.height, rng);
}
