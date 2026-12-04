import type { Point } from './world';

export interface Obstacle extends Point {
  r: number;
}

/**
 * Navigation en mer : une grille grossière (cases de `cell` pixels), où les îles sont des disques interdits.
 * `findPath` cherche un chemin A* (8 directions) puis le lisse en lignes droites, pour que le bateau
 * contourne les côtes sans zigzaguer. Aucune dépendance à Phaser : testable seul.
 */
export class NavGrid {
  readonly cols: number;
  readonly rows: number;
  private readonly blockedCells: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
    readonly obstacles: Obstacle[],
    readonly cell = 40,
    /** Marge autour des îles : la coque ne doit pas toucher la plage. */
    readonly margin = 22,
  ) {
    this.cols = Math.ceil(width / cell);
    this.rows = Math.ceil(height / cell);
    this.blockedCells = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const p = this.center(c, r);
        this.blockedCells[r * this.cols + c] = this.blocked(p.x, p.y) ? 1 : 0;
      }
    }
  }

  /** Un point est interdit s'il est hors de la carte ou trop près d'une île. */
  blocked(x: number, y: number): boolean {
    if (x < this.margin || y < this.margin || x > this.width - this.margin || y > this.height - this.margin) return true;
    return this.obstacles.some((o) => (x - o.x) ** 2 + (y - o.y) ** 2 < (o.r + this.margin) ** 2);
  }

  /** Ramène un point interdit sur le bord le plus proche (le bateau glisse le long de la côte). */
  pushOut(p: Point): Point {
    let { x, y } = p;
    for (const o of this.obstacles) {
      const dx = x - o.x;
      const dy = y - o.y;
      const d = Math.hypot(dx, dy);
      const min = o.r + this.margin;
      if (d < min) {
        const k = d === 0 ? 1 : min / d;
        x = o.x + (d === 0 ? 0 : dx * k);
        y = o.y + (d === 0 ? min : dy * k);
      }
    }
    return {
      x: Math.min(this.width - this.margin, Math.max(this.margin, x)),
      y: Math.min(this.height - this.margin, Math.max(this.margin, y)),
    };
  }

  /** Le segment [a, b] ne traverse aucune île. */
  clearLine(a: Point, b: Point): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (this.cell / 3));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (this.blocked(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
    }
    return true;
  }

  /** Chemin de `from` à `to` (points du monde), sans le point de départ. `null` si aucun chemin. */
  findPath(from: Point, to: Point): Point[] | null {
    const goalPoint = this.blocked(to.x, to.y) ? this.pushOut(to) : to;
    if (this.clearLine(from, goalPoint)) return [goalPoint];
    const start = this.nearestFree(this.cellOf(from));
    const goal = this.nearestFree(this.cellOf(goalPoint));
    if (start < 0 || goal < 0) return null;

    const n = this.cols * this.rows;
    const g = new Float32Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const heap = new MinHeap();
    g[start] = 0;
    heap.push(start, this.heuristic(start, goal));
    while (heap.size) {
      const cur = heap.pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % this.cols;
      const cy = (cur - cx) / this.cols;
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
        const next = ny * this.cols + nx;
        if (this.blockedCells[next] || closed[next]) continue;
        // pas de diagonale qui rase un coin de côte
        if (dx && dy && (this.blockedCells[cy * this.cols + nx] || this.blockedCells[ny * this.cols + cx])) continue;
        const cost = g[cur] + (dx && dy ? Math.SQRT2 : 1);
        if (cost < g[next]) {
          g[next] = cost;
          came[next] = cur;
          heap.push(next, cost + this.heuristic(next, goal));
        }
      }
    }
    if (start !== goal && came[goal] < 0) return null;

    const cells: Point[] = [];
    for (let c = goal; c !== start && c >= 0; c = came[c]) cells.push(this.center(c % this.cols, Math.floor(c / this.cols)));
    cells.reverse();
    cells.push(goalPoint);
    return this.smooth(from, cells);
  }

  /** Garde seulement les virages nécessaires : on va tout droit tant que la mer est libre. */
  private smooth(from: Point, points: Point[]): Point[] {
    const out: Point[] = [];
    let anchor = from;
    let i = 0;
    while (i < points.length) {
      let j = points.length - 1;
      while (j > i && !this.clearLine(anchor, points[j])) j--;
      out.push(points[j]);
      anchor = points[j];
      i = j + 1;
    }
    return out;
  }

  private cellOf(p: Point): number {
    const c = Math.min(this.cols - 1, Math.max(0, Math.floor(p.x / this.cell)));
    const r = Math.min(this.rows - 1, Math.max(0, Math.floor(p.y / this.cell)));
    return r * this.cols + c;
  }

  private center(c: number, r: number): Point {
    return { x: (c + 0.5) * this.cell, y: (r + 0.5) * this.cell };
  }

  private heuristic(a: number, b: number): number {
    const dx = Math.abs((a % this.cols) - (b % this.cols));
    const dy = Math.abs(Math.floor(a / this.cols) - Math.floor(b / this.cols));
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  }

  /** Case libre la plus proche (parcours en largeur). */
  private nearestFree(cell: number): number {
    if (!this.blockedCells[cell]) return cell;
    const seen = new Uint8Array(this.cols * this.rows);
    const queue = [cell];
    seen[cell] = 1;
    for (let k = 0; k < queue.length; k++) {
      const cur = queue[k];
      if (!this.blockedCells[cur]) return cur;
      const cx = cur % this.cols;
      const cy = (cur - cx) / this.cols;
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= this.cols || ny >= this.rows) continue;
        const next = ny * this.cols + nx;
        if (!seen[next]) {
          seen[next] = 1;
          queue.push(next);
        }
      }
    }
    return -1;
  }
}

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Tas binaire minimal pour A* (les doublons sont ignorés à la sortie grâce à `closed`). */
class MinHeap {
  private items: number[] = [];
  private prio: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, p: number): void {
    const { items, prio } = this;
    let i = items.length;
    items.push(item);
    prio.push(p);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (prio[parent] <= p) break;
      items[i] = items[parent];
      prio[i] = prio[parent];
      i = parent;
    }
    items[i] = item;
    prio[i] = p;
  }

  pop(): number {
    const { items, prio } = this;
    const top = items[0];
    const lastItem = items.pop()!;
    const lastPrio = prio.pop()!;
    if (items.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= items.length) break;
        const c = l + 1 < items.length && prio[l + 1] < prio[l] ? l + 1 : l;
        if (prio[c] >= lastPrio) break;
        items[i] = items[c];
        prio[i] = prio[c];
        i = c;
      }
      items[i] = lastItem;
      prio[i] = lastPrio;
    }
    return top;
  }
}
