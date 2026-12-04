import type { Point } from './world';

/**
 * Plan d'une île vue de près (sans Phaser, testable) : la côte est une ellipse, le ponton est au sud,
 * et un sentier monte en lacets d'un personnage à l'autre, dans l'ordre des étapes.
 * Coordonnées relatives au centre de l'île.
 */
export interface IslandLayout {
  rx: number;
  ry: number;
  /** Bout du ponton, où l'on débarque. */
  dock: Point;
  /** Où se tient chaque personnage (un par étape, dans l'ordre). */
  spots: Point[];
  /** Le sentier : du ponton à chaque personnage. */
  trail: Point[];
}

export const ISLAND_RX = 620;
export const ISLAND_RY = 430;

export function islandLayout(n: number): IslandLayout {
  const rx = ISLAND_RX;
  const ry = ISLAND_RY;
  const spots: Point[] = [];
  for (let k = 0; k < n; k++) {
    const t = n === 1 ? 0.5 : k / (n - 1);
    const side = k % 2 === 0 ? -1 : 1;
    spots.push({
      x: side * rx * (0.36 + 0.14 * (Math.floor(k / 2) % 2)),
      y: ry * 0.5 - t * ry * 1.15,
    });
  }
  const dock = { x: 0, y: ry + 70 };
  return { rx, ry, dock, spots, trail: [dock, { x: 0, y: ry * 0.72 }, ...spots] };
}

/** On ne marche que sur la terre (un peu en retrait de la plage) et sur le ponton. */
export function walkable(layout: IslandLayout, p: Point): boolean {
  const onPier = Math.abs(p.x) <= 22 && p.y >= layout.ry * 0.6 && p.y <= layout.dock.y + 4;
  return onPier || (p.x / (layout.rx * 0.86)) ** 2 + (p.y / (layout.ry * 0.86)) ** 2 <= 1;
}

/** Point le plus proche où l'on peut marcher (on glisse le long de la côte). */
export function clampWalk(layout: IslandLayout, p: Point): Point {
  if (walkable(layout, p)) return p;
  // vers le ponton s'il est tout proche
  if (Math.abs(p.x) < 60 && p.y > layout.ry * 0.6) {
    return { x: Math.max(-22, Math.min(22, p.x)), y: Math.min(p.y, layout.dock.y) };
  }
  const ax = layout.rx * 0.86;
  const ay = layout.ry * 0.86;
  const k = 1 / Math.sqrt((p.x / ax) ** 2 + (p.y / ay) ** 2);
  return { x: p.x * k * 0.999, y: p.y * k * 0.999 };
}

/** Distance d'un point au sentier (pour ne pas poser d'arbre dessus). */
export function distanceToTrail(layout: IslandLayout, p: Point): number {
  let best = Infinity;
  for (let i = 1; i < layout.trail.length; i++) {
    const a = layout.trail[i - 1];
    const b = layout.trail[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
}
