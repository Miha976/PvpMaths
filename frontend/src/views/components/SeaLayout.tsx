import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Insets } from '../../game/RaceScene';

/**
 * Mise en page sur la mer : la scène en fond, l'en-tête en haut, la page (et le pont) devant.
 * Les bords couverts par l'interface sont mesurés et donnés à la scène, qui cadre la course à côté.
 */
export function SeaLayout({ wide, scene, header, toast, panel, deck, layoutKey }: {
  wide: boolean;
  scene: (insets: Insets | undefined) => ReactNode;
  header: ReactNode;
  toast: ReactNode;
  panel: ReactNode;
  deck: ReactNode;
  layoutKey: string;
}) {
  const top = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const insets = useSeaInsets(top, side, scroller, wide, layoutKey);

  // chaque nouvelle question repart du haut (téléphone : la mer, puis la page)
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [layoutKey]);

  if (wide) {
    return (
      <div className="sea-stage">
        {scene(insets)}
        <div ref={top} className="sea-top absolute left-0 top-0 px-4" style={{ right: 'var(--sea-side)' }}>{header}</div>
        <div className="pointer-events-none absolute left-4 top-20 z-10" style={{ right: 'calc(var(--sea-side) + 1rem)' }}>{toast}</div>
        <aside ref={side} className="sea-side">
          <div ref={scroller} className="flex min-h-full flex-col justify-center gap-4 p-5">
            {panel}
            {deck && <div className="deck">{deck}</div>}
          </div>
        </aside>
      </div>
    );
  }
  return (
    <div className="sea-stage">
      {scene(insets)}
      <div ref={scroller} className="sea-ui">
        <div ref={top} className="sea-top px-3">{header}</div>
        <div className="relative min-h-[9rem] flex-1">
          <div className="absolute inset-x-0 top-1">{toast}</div>
        </div>
        <div ref={side} className="flex flex-col gap-3 px-3 pb-3">{panel}</div>
        {deck && <div className="deck sticky bottom-0">{deck}</div>}
      </div>
    </div>
  );
}

/** Les bords de l'écran couverts par l'interface (en-tête, page, pont), en px CSS. */
export function useSeaInsets(
  top: RefObject<HTMLElement | null>, side: RefObject<HTMLElement | null>, scroller: RefObject<HTMLElement | null>,
  wide: boolean, layoutKey: string,
): Insets | undefined {
  const [insets, setInsets] = useState<Insets>();
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const t = top.current?.getBoundingClientRect();
        const p = side.current?.getBoundingClientRect();
        const W = window.innerWidth;
        const H = window.innerHeight;
        const next: Insets = wide
          ? { top: t ? t.bottom : 0, right: p ? W - p.left : 0, bottom: 0, left: 0 }
          : { top: t ? Math.max(0, t.bottom) : 0, right: 0, bottom: p ? Math.min(H, Math.max(0, H - p.top)) : 0, left: 0 };
        setInsets((prev) =>
          prev && (Object.keys(next) as (keyof Insets)[]).every((k) => Math.abs(prev[k] - next[k]) < 2) ? prev : next);
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const r of [top, side]) if (r.current) ro.observe(r.current);
    const sc = scroller.current;
    sc?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      sc?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [top, side, scroller, wide, layoutKey]);
  return insets;
}

