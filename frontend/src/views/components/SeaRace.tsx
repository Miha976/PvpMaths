import { useEffect, useRef, useState } from 'react';
import type { RaceHandle } from '../../game/createRace';
import type { Insets } from '../../game/RaceScene';
import type { MissionInfo, RaceState } from '../../models/types';
import { useApp } from '../../viewmodels/AppViewModel';
import { useMediaQuery } from '../../viewmodels/useMediaQuery';

/**
 * La course en mer d'une étape (jeu Phaser chargé à la demande) : du ponton de départ jusqu'à l'île
 * du métier, avec le poursuivant derrière. Purement visuel : l'état vient du serveur (`race`).
 * L'annonce en texte de chaque événement reste affichée par l'écran de mission.
 *
 * La scène remplit son parent (tout l'écran). `insets` : les bords couverts par l'interface
 * (question, pavé…), pour que la caméra cadre le bateau et le poursuivant dans la partie libre.
 */
export function SeaRace({ race, info, insets }: { race: RaceState; info: MissionInfo; insets?: Insets }) {
  const boat = useApp().profile?.boat_paint;
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<RaceHandle | null>(null);
  const shown = useRef<RaceState>(race);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [failed, setFailed] = useState(false);
  const lastInsets = useRef(insets);
  lastInsets.current = insets;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    void (async () => {
      try {
        const [{ createRace }] = await Promise.all([
          import('../../game/createRace'),
          document.fonts?.load('800 22px "Baloo 2"').catch(() => undefined),
        ]);
        if (cancelled) return;
        handle.current = createRace(el, {
          island: {
            key: info.metier, nom: info.ile.nom, titre: info.metierTitre, icone: info.metierIcone,
            biome: info.ile.biome, climat: info.ile.climat, x: info.ile.x, y: info.ile.y,
            etoiles: info.ile.etoiles, unlocked: true, stars: 0, maxStars: 0,
          },
          rival: info.poursuivant,
          race: shown.current,
          boat,
          reducedMotion,
        });
        // la scène peut démarrer après la première mesure de l'interface
        if (lastInsets.current) handle.current.setInsets(lastInsets.current);
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      handle.current?.destroy();
      handle.current = null;
    };
    // la scène est créée une fois par étape ; les états suivants passent par `update`
  }, [info.etape]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (race === shown.current) return;
    shown.current = race;
    handle.current?.update(race);
  }, [race]);

  useEffect(() => {
    if (insets) handle.current?.setInsets(insets);
  }, [insets]);
  return (
    <div
      className="sea-race"
      role="img"
      aria-label={`Course en mer vers ${info.ile.nom} : bouée ${Math.min(race.position + 1, race.length)} sur ${race.length}, poursuivi par ${info.poursuivant.nom}.`}
    >
      <div ref={host} className="absolute inset-0" />
      {failed && (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center font-bold text-white">
          {info.poursuivant.icone} {info.poursuivant.nom} te poursuit jusqu’à {info.ile.nom} !
        </p>
      )}
    </div>
  );
}
