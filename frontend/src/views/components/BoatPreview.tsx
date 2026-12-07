import { useEffect, useRef } from 'react';
import { BOAT_SIZE, modeleOf, paintBoat } from '../../game/boatArt';
import type { Boat, BoatPaint, Modele } from '../../models/types';

/** Aperçu du bateau décoré, posé sur l'eau, couché pour être vu en grand (proue à droite). */
export function BoatPreview({ paint, kind: asked, size = 220, label }: {
  paint: BoatPaint; kind?: Boat | Modele; size?: number; label?: string;
}) {
  // par défaut : le bateau du chantier
  const kind = asked ?? modeleOf(paint);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { w, h } = BOAT_SIZE[kind];
    // un petit bateau reste petit : on le voit grandir d'un modèle à l'autre
    const k = (size * 0.8) / Math.max(h, BOAT_SIZE.voilier.h * 1.35);
    c.width = size * dpr;
    c.height = size * 0.6 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    // le bateau couché : proue vers la droite
    ctx.translate(size / 2 + (h * k) / 2, size * 0.3 - (w * k) / 2);
    ctx.rotate(Math.PI / 2);
    paintBoat(ctx, kind, paint, k);
  }, [paint, kind, size]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label ?? 'Ton bateau'}
      style={{ width: size, height: size * 0.6 }}
      className="boat-preview"
    />
  );
}
