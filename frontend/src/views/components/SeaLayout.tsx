import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { FondLagon } from './Lagon';
import type { Insets } from '../../game/RaceScene';

/**
 * Mise en page sur la mer : la scène en fond, l'en-tête en haut, la page (et le pont) devant.
 * Les bords couverts par l'interface sont mesurés et donnés à la scène, qui cadre la course à côté.
 * Sans scène (bateaux masqués) : la même page, posée sur le papier du cahier.
 */
export function SeaLayout({ wide, scene, header, toast, panel, deck, layoutKey }: {
  wide: boolean;
  scene?: (insets: Insets | undefined) => ReactNode;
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

  const deckRef = useRef<HTMLDivElement>(null);

  // Téléphone : à chaque nouvelle page, la question passe avant la mer. On fait défiler juste assez
  // pour que la page tienne entre l'en-tête (fixe) et le pont (fixe) ; si elle est trop haute,
  // c'est son début qui se place sous l'en-tête. La mer garde la place qui reste.
  useLayoutEffect(() => {
    const sc = scroller.current;
    const page = side.current;
    if (!sc) return;
    if (wide || !page || !scene) {
      sc.scrollTo({ top: 0 });
      return;
    }
    const headerH = top.current?.offsetHeight ?? 0;
    const deckH = deckRef.current?.offsetHeight ?? 0;
    const pageTop = page.offsetTop;
    const pageBottom = pageTop + page.offsetHeight;
    const fit = pageBottom - (sc.clientHeight - deckH);
    sc.scrollTo({ top: Math.max(0, Math.min(fit, pageTop - headerH)) });
  }, [layoutKey, wide]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!scene) {
    return (
      <div className="sea-stage is-plain">
        <FondLagon />
        <div ref={scroller} className="sea-ui">
          <div ref={top} className="sea-top sticky top-0 px-3"><div className="mx-auto max-w-2xl">{header}</div></div>
          <div className="plain-body">
            {toast}
            <div ref={side} className="plain-panel flex flex-col gap-3">{panel}</div>
            {deck && <div ref={deckRef} className="deck">{deck}</div>}
          </div>
        </div>
      </div>
    );
  }
  if (wide) {
    return (
      <div className="sea-stage">
        {scene(insets)}
        <div ref={top} className="sea-top absolute left-0 top-0 px-4" style={{ right: 'var(--sea-side)' }}>{header}</div>
        <div className="pointer-events-none absolute left-4 top-20 z-10" style={{ right: 'calc(var(--sea-side) + 1rem)' }}>{toast}</div>
        <aside ref={side} className="sea-side">
          <div ref={scroller} className="sea-side-inner flex min-h-full flex-col justify-center gap-3 p-4">
            <div className="sea-panel flex flex-col gap-3">{panel}</div>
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
        <div ref={top} className="sea-top sticky top-0 px-3">{header}</div>
        <div className="min-h-[9rem] flex-1" />
        <div ref={side} className="flex flex-col gap-3 px-3 pb-3">{panel}</div>
        {deck && <div ref={deckRef} className="deck sticky bottom-0">{deck}</div>}
      </div>
      {/* l'annonce reste juste sous l'en-tête, même quand la page a défilé */}
      <div className="pointer-events-none absolute inset-x-3 z-20" style={{ top: (insets?.top ?? 64) + 4 }}>{toast}</div>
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

