import { seededRandom } from './world';

/**
 * Le style graphique du jeu : « carnet de bord ».
 *
 * L'archipel est une carte dessinée dans un cahier d'écolier : couleurs posées à l'aquarelle (aplats
 * légers, bord un peu plus foncé là où la peinture sèche), contours à l'encre tracés à la main, grain du
 * papier. Les zones jamais explorées sont la page blanche du cahier, avec ses lignes.
 * Les couleurs sont celles de l'interface (encre, papier, surligneur), pour que tout aille ensemble.
 */

type Ctx = CanvasRenderingContext2D;
type Rng = () => number;

export const INK = '#1D2B53';
export const INK_RGB = '29,43,83';
export const PAPER = '#F7F8FC';
export const SEA = '#3F8FC4';

/** Trace le contour à l'encre deux fois, un peu décalé : l'effet d'un trait fait à la main. */
export function inkOutline(ctx: Ctx, path: () => void, width: number, rng: Rng): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = width;
  path();
  ctx.stroke();
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = width * 0.55;
  ctx.translate((rng() - 0.5) * width * 1.2, (rng() - 0.5) * width * 1.2);
  path();
  ctx.stroke();
  ctx.restore();
}

/**
 * Bord d'aquarelle : en séchant, la peinture se concentre au bord de la tache.
 * On assombrit donc l'intérieur du contour, de plus en plus près du bord.
 */
export function watercolorEdge(ctx: Ctx, path: () => void, color: string): void {
  ctx.save();
  path();
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  for (const [w, a] of [[22, 0.07], [12, 0.1], [5, 0.16]] as const) {
    ctx.globalAlpha = a;
    ctx.lineWidth = w;
    path();
    ctx.stroke();
  }
  ctx.restore();
}

/** Quelques taches plus claires et plus foncées dans un aplat : l'aquarelle n'est jamais uniforme. */
export function watercolorBlooms(ctx: Ctx, path: () => void, rng: Rng, size: number, count: number): void {
  ctx.save();
  path();
  ctx.clip();
  for (let i = 0; i < count; i++) {
    const x = (rng() - 0.5) * size * 2;
    const y = (rng() - 0.5) * size * 2;
    const r = size * (0.2 + rng() * 0.45);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rng() < 0.5;
    g.addColorStop(0, light ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.08)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}

/** Grain du papier, seulement là où il y a déjà de la peinture (`source-atop`). */
export function paperGrain(ctx: Ctx, x: number, y: number, w: number, h: number, rng: Rng, density = 0.004): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const n = Math.round(w * h * density);
  for (let i = 0; i < n; i++) {
    const light = rng() < 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.22)' : `rgba(${INK_RGB},0.08)`;
    const s = 0.8 + rng() * 1.6;
    ctx.fillRect(x + rng() * w, y + rng() * h, s, s);
  }
  ctx.restore();
}

/**
 * La page du cahier (zones jamais explorées) : papier, lignes fines tous les 32 px du monde,
 * plus marquées tous les 128 px, et une marge verticale tous les 128 px.
 * `ox`, `oy` : position du canevas dans le monde, en pixels de texture ; `res` : pixels de texture par pixel du monde.
 */
export function paperBackground(ctx: Ctx, W: number, H: number, ox: number, oy: number, res: number): void {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  const step = 32 * res;
  const first = Math.ceil(oy / step) * step - oy;
  for (let y = first, k = Math.round((oy + first) / step); y < H; y += step, k++) {
    const strong = k % 4 === 0;
    ctx.fillStyle = strong ? 'rgba(112,146,214,0.45)' : 'rgba(150,178,226,0.3)';
    ctx.fillRect(0, Math.round(y), W, strong ? 1.2 : 0.8);
  }
  const vstep = 128 * res;
  for (let x = Math.ceil(ox / vstep) * vstep - ox; x < W; x += vstep) {
    ctx.fillStyle = 'rgba(150,178,226,0.3)';
    ctx.fillRect(Math.round(x), 0, 0.8, H);
  }
  // fibres du papier, toujours les mêmes au même endroit du monde
  const rng = seededRandom(`papier-${Math.round(ox)}-${Math.round(oy)}`);
  for (let i = 0; i < (W * H) / 220; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.7)' : `rgba(${INK_RGB},0.05)`;
    ctx.fillRect(rng() * W, rng() * H, 1 + rng() * 2, 1);
  }
}

/**
 * Le motif de la mer (répété à l'infini) : lavis de bleu, taches d'aquarelle, petites vagues à l'encre
 * et reflets blancs. Tout ce qui dépasse d'un bord est redessiné de l'autre côté, pour un raccord invisible.
 */
export function paintSeaTile(ctx: Ctx, size: number): void {
  const rng = seededRandom('mer-aquarelle');
  ctx.fillStyle = SEA;
  ctx.fillRect(0, 0, size, size);
  const wrap = (draw: (x: number, y: number) => void, x: number, y: number) => {
    for (const dx of [0, -size, size]) for (const dy of [0, -size, size]) draw(x + dx, y + dy);
  };
  // taches de lavis
  for (let i = 0; i < 26; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = size * (0.08 + rng() * 0.18);
    const light = rng() < 0.55;
    wrap((px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, light ? 'rgba(255,255,255,0.09)' : 'rgba(20,60,120,0.1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }, x, y);
  }
  // petites vagues : un trait d'encre en « ~ » et un reflet blanc juste au-dessus
  ctx.lineCap = 'round';
  for (let i = 0; i < 30; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 14 + rng() * 14;
    wrap((px, py) => {
      ctx.strokeStyle = `rgba(${INK_RGB},0.22)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - w, py);
      ctx.quadraticCurveTo(px - w / 2, py - 6, px, py);
      ctx.quadraticCurveTo(px + w / 2, py + 6, px + w, py);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px - w * 0.8, py - 4);
      ctx.quadraticCurveTo(px - w * 0.4, py - 9, px, py - 4);
      ctx.stroke();
    }, x, y);
  }
  // grain
  for (let i = 0; i < size * size * 0.01; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(10,30,70,0.08)';
    ctx.fillRect(rng() * size, rng() * size, 1 + rng() * 1.5, 1 + rng() * 1.5);
  }
}
