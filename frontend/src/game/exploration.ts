import { WORLD, type Point } from './world';

/**
 * Ce que le bateau a déjà exploré de la carte : une grille de cases de FOG_CELL px, une case vue = 1 bit.
 * Envoyée au serveur en hexadécimal (286 caractères) ; le serveur additionne ce que chaque appareil a vu.
 * Sans Phaser : testable et partagé entre la scène et le ViewModel.
 */
export const FOG_CELL = 100;
export const FOG_COLS = Math.ceil(WORLD.width / FOG_CELL);
export const FOG_ROWS = Math.ceil(WORLD.height / FOG_CELL);
/** Rayon de vue autour du bateau. */
export const REVEAL_RADIUS = 420;

export interface Cell {
  c: number;
  r: number;
}

export class Exploration {
  private bits = new Uint8Array(FOG_COLS * FOG_ROWS);

  static fromHex(hex: string | null | undefined): Exploration {
    const e = new Exploration();
    (hex ?? '').split('').forEach((ch, i) => {
      const n = parseInt(ch, 16);
      if (Number.isNaN(n)) return;
      for (let b = 0; b < 4; b++) {
        const idx = i * 4 + b;
        if (idx < e.bits.length && n & (8 >> b)) e.bits[idx] = 1;
      }
    });
    return e;
  }

  toHex(): string {
    let out = '';
    for (let i = 0; i < this.bits.length; i += 4) {
      out += ((this.bits[i] << 3) | ((this.bits[i + 1] ?? 0) << 2) | ((this.bits[i + 2] ?? 0) << 1) | (this.bits[i + 3] ?? 0)).toString(16);
    }
    return out;
  }

  has(c: number, r: number): boolean {
    return c >= 0 && r >= 0 && c < FOG_COLS && r < FOG_ROWS && this.bits[r * FOG_COLS + c] === 1;
  }

  /** La case qui contient ce point a-t-elle été vue ? */
  seen(p: Point): boolean {
    return this.has(Math.floor(p.x / FOG_CELL), Math.floor(p.y / FOG_CELL));
  }

  /** Marque les cases autour de ce point ; renvoie celles qui viennent d'être découvertes. */
  revealAround(p: Point, radius = REVEAL_RADIUS): Cell[] {
    const found: Cell[] = [];
    const c0 = Math.max(0, Math.floor((p.x - radius) / FOG_CELL));
    const c1 = Math.min(FOG_COLS - 1, Math.floor((p.x + radius) / FOG_CELL));
    const r0 = Math.max(0, Math.floor((p.y - radius) / FOG_CELL));
    const r1 = Math.min(FOG_ROWS - 1, Math.floor((p.y + radius) / FOG_CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cx = (c + 0.5) * FOG_CELL;
        const cy = (r + 0.5) * FOG_CELL;
        if ((cx - p.x) ** 2 + (cy - p.y) ** 2 > radius ** 2 || this.has(c, r)) continue;
        this.bits[r * FOG_COLS + c] = 1;
        found.push({ c, r });
      }
    }
    return found;
  }
}
