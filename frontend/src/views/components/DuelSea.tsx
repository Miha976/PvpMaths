import { useEffect, useRef } from 'react';
import type { DuelSailor } from '../../game/DuelScene';
import type { DuelSeaHandle } from '../../game/createDuelSea';
import type { Insets } from '../../game/RaceScene';
import { useApp } from '../../viewmodels/AppViewModel';
import { useMediaQuery } from '../../viewmodels/useMediaQuery';

/** La régate du duel (jeu Phaser chargé à la demande) : elle remplit son parent, en fond. */
export function DuelSea({ sailors, rounds, sceneKey, insets }: {
  sailors: DuelSailor[];
  rounds: number;
  sceneKey: string;
  insets?: Insets;
}) {
  const paint = useApp().profile?.boat_paint;
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<DuelSeaHandle | null>(null);
  const shown = useRef(sailors);
  const lastInsets = useRef(insets);
  lastInsets.current = insets;
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    void import('../../game/createDuelSea').then(({ createDuelSea }) => {
      if (cancelled) return;
      handle.current = createDuelSea(el, { sailors: shown.current, rounds, paint, reducedMotion });
      if (lastInsets.current) handle.current.setInsets(lastInsets.current);
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      handle.current?.destroy();
      handle.current = null;
    };
  }, [sceneKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (sailors === shown.current) return;
    shown.current = sailors;
    handle.current?.update(sailors);
  }, [sailors]);
  useEffect(() => {
    if (insets) handle.current?.setInsets(insets);
  }, [insets]);

  const lead = [...sailors].sort((a, b) => b.correct - a.correct)[0];
  return (
    <div className="sea-race" role="img" aria-label={`Régate : ${lead ? `${lead.pseudo} en tête avec ${lead.correct} bonne${lead.correct > 1 ? 's' : ''} réponse${lead.correct > 1 ? 's' : ''}` : 'au départ'}.`}>
      <div ref={host} className="absolute inset-0" />
    </div>
  );
}
