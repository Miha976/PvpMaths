import Phaser from 'phaser';
import { FOG_CELL, FOG_COLS, FOG_ROWS, type Cell, type Exploration } from './exploration';
import { paperBackground } from './inkStyle';
import { WORLD } from './world';

/** Taille d'un morceau du brouillard, en pixels du monde : on ne redessine que les morceaux touchés. */
const CHUNK = 400;
/** Pixels de texture par pixel du monde : le papier est doux, inutile d'être plus fin. */
const RES = 0.5;
/** Marge de chaque morceau, en pixels de texture : les morceaux voisins se recouvrent, sans couture visible. */
const MARGIN = 2;
/** Un trou dans le brouillard déborde de sa case : de quoi recouvrir les cases voisines. */
const HOLE = 1.25 * FOG_CELL;

interface Chunk {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tex: Phaser.Textures.CanvasTexture;
  img: Phaser.GameObjects.Image;
}

/** Petit bruit stable par case : chaque trou a sa forme, toujours la même. */
function jitter(c: number, r: number, k: number): number {
  const s = Math.sin(c * 127.1 + r * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Le brouillard de la carte : là où le bateau n'est jamais allé, la carte n'est pas encore dessinée.
 * On y voit la page blanche du cahier, avec ses lignes. Les cases explorées y percent des trous
 * aux bords irréguliers, comme une aquarelle qui s'étale.
 */
export class FogLayer {
  private chunks: Chunk[] = [];
  private dirty = new Set<Chunk>();

  constructor(scene: Phaser.Scene, private explored: Exploration, depth: number) {
    for (let y = 0; y < WORLD.height; y += CHUNK) {
      for (let x = 0; x < WORLD.width; x += CHUNK) {
        const w = Math.min(CHUNK, WORLD.width - x);
        const h = Math.min(CHUNK, WORLD.height - y);
        const key = `fog-${x}-${y}`;
        if (scene.textures.exists(key)) scene.textures.remove(key);
        const tex = scene.textures.createCanvas(key, Math.ceil(w * RES) + 2 * MARGIN, Math.ceil(h * RES) + 2 * MARGIN)!;
        const img = scene.add.image(x - MARGIN / RES, y - MARGIN / RES, key).setOrigin(0).setScale(1 / RES).setDepth(depth);
        const chunk = { key, x, y, w, h, tex, img };
        this.chunks.push(chunk);
        this.dirty.add(chunk);
      }
    }
    this.flush();
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.chunks.forEach((ch) => scene.textures.remove(ch.key)));
  }

  /** Des cases viennent d'être découvertes : leurs morceaux (et voisins) seront redessinés. */
  reveal(cells: Cell[]): void {
    for (const { c, r } of cells) {
      const cx = (c + 0.5) * FOG_CELL;
      const cy = (r + 0.5) * FOG_CELL;
      for (const ch of this.chunks) {
        if (cx + HOLE > ch.x && cx - HOLE < ch.x + ch.w && cy + HOLE > ch.y && cy - HOLE < ch.y + ch.h) this.dirty.add(ch);
      }
    }
  }

  /** Redessine les morceaux modifiés (appelé à chaque image ; ne fait rien s'il n'y a rien de neuf). */
  flush(): void {
    this.dirty.forEach((ch) => this.draw(ch));
    this.dirty.clear();
  }

  private draw(ch: Chunk): void {
    const ctx = ch.tex.getContext();
    const W = ch.tex.width;
    const H = ch.tex.height;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    // origine du canevas dans le monde, marge comprise
    const ox = ch.x - MARGIN / RES;
    const oy = ch.y - MARGIN / RES;
    paperBackground(ctx, W, H, ox * RES, oy * RES, RES);

    // trous : un dégradé par case vue, au bord un peu bosselé
    ctx.globalCompositeOperation = 'destination-out';
    const c0 = Math.max(0, Math.floor((ch.x - HOLE) / FOG_CELL));
    const c1 = Math.min(FOG_COLS - 1, Math.floor((ch.x + ch.w + HOLE) / FOG_CELL));
    const r0 = Math.max(0, Math.floor((ch.y - HOLE) / FOG_CELL));
    const r1 = Math.min(FOG_ROWS - 1, Math.floor((ch.y + ch.h + HOLE) / FOG_CELL));
    let all = true;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (!this.explored.has(c, r)) {
          all = false;
          continue;
        }
        const x = ((c + 0.5 + (jitter(c, r, 1) - 0.5) * 0.5) * FOG_CELL - ox) * RES;
        const y = ((r + 0.5 + (jitter(c, r, 2) - 0.5) * 0.5) * FOG_CELL - oy) * RES;
        const rad = HOLE * (0.85 + jitter(c, r, 3) * 0.35) * RES;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.62, 'rgba(0,0,0,1)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ch.tex.refresh();
    // morceau entièrement exploré : on ne le dessine plus du tout
    ch.img.setVisible(!all);
  }
}
