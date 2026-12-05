import { useEffect, useRef } from 'react';
import { BOAT_SIZE, paintBoat } from '../../game/boatArt';
import type { Boat, BoatPaint } from '../../models/types';

/** Aperçu du bateau décoré, posé sur l'eau, couché pour être vu en grand (proue à droite). */
export function BoatPreview({ paint, kind = 'voilier', size = 220, label }: {
  paint: BoatPaint; kind?: Boat; size?: number; label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { w, h } = BOAT_SIZE[kind];
    const k = (size * 0.8) / h;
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
