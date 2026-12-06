import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { IslandHandle } from '../../game/createIsland';
import { POINTER, useMediaQuery, WIDE } from '../../viewmodels/useMediaQuery';
import { useIslandVM, type IslandStop, type IslandVM } from '../../viewmodels/useIslandVM';
import { ErrorNote } from '../components/Screen';
import { SoundToggle } from '../components/SoundToggle';
import { Stars } from '../components/Stars';

/**
 * L'île d'un métier, vue de près. On marche jusqu'aux personnes de l'île (une par étape) ;
 * chacune raconte sa demande, et on accepte la mission. `?etape=` : retour de mission,
 * on réapparaît devant la personne de cette étape.
 */
export function IslandScreen() {
  const { metier = '' } = useParams();
  const [params] = useSearchParams();
  const vm = useIslandVM(metier, params.get('etape'));
  const wide = useMediaQuery(WIDE);
  const mouse = useMediaQuery(POINTER);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const host = useRef<HTMLDivElement>(null);
  const [gameState, setGameState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [listOpen, setListOpen] = useState(false);
  const [stayNote, setStayNote] = useState(false);
  const locked = vm.metier && !vm.metier.ile.unlocked;

  useEffect(() => {
    if (!vm.metier || locked || vm.startAt === undefined || !host.current) return;
    let handle: IslandHandle | null = null;
    let cancelled = false;
    const el = host.current;
    const m = vm.metier;
    void (async () => {
      try {
        const [{ createIsland }] = await Promise.all([
          import('../../game/createIsland'),
          document.fonts?.load('800 22px "Baloo 2"').catch(() => undefined),
        ]);
        if (cancelled) return;
        handle = createIsland(el, {
          island: {
            key: m.key, nom: m.ile.nom, titre: m.titre, icone: m.icone, biome: m.ile.biome, climat: m.ile.climat,
            x: 0, y: 0, etoiles: m.ile.etoiles, unlocked: true, stars: 0, maxStars: 0,
          },
          npcs: vm.stops.map((s) => s.npc),
          avatar: vm.avatar,
          startAt: vm.startAt ?? null,
          bridge: vm.bridge,
          reducedMotion,
        });
        setGameState('ready');
      } catch {
        if (!cancelled) setGameState('failed');
      }
    })();
    return () => {
      cancelled = true;
      handle?.destroy();
    };
  }, [vm.metier?.key, locked, vm.startAt === undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  const backToSea = `/monde?ile=${metier}`;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#3F8FC4]">
      <div ref={host} className="absolute inset-0 touch-none" aria-hidden />

      <header className="hud">
        {vm.mustStay ? (
          <button type="button" className="hud-group hud-seg opacity-70" onClick={() => setStayNote((o) => !o)}
            aria-expanded={stayNote} aria-label="Reprendre la mer (pas encore)">
            ⚓<span className="hidden sm:inline"> Reprendre la mer</span>
          </button>
        ) : (
          <Link to={backToSea} className="hud-group hud-seg" aria-label="Reprendre la mer">
            ⛵<span className="hidden sm:inline"> Reprendre la mer</span>
          </Link>
        )}
        <h1 className="hud-heading">
          <span className="hud-title">
            {vm.metier && !locked ? `${vm.metier.icone} ${vm.metier.ile.nom}` : 'Île'}
            {vm.progress && !locked && (
              <span className="hud-stars" aria-label={`${vm.progress.stars} étoiles sur ${vm.progress.maxStars}`}>
                {vm.progress.stars}/{vm.progress.maxStars} ⭐
              </span>
            )}
          </span>
        </h1>
        <div className="hud-group">
          <button type="button" className="hud-seg" onClick={() => setListOpen((o) => !o)} aria-expanded={listOpen} aria-label="Habitants de l’île">
            👥<span className="hidden sm:inline"> Habitants</span>
          </button>
          <SoundToggle className="hud-seg text-xl" />
        </div>
      </header>

      {stayNote && vm.mustStay > 0 && (
        <p className="sheet pop-in absolute inset-x-4 top-28 z-10 mx-auto max-w-md bg-marker-soft px-4 py-3 text-center font-bold sm:top-20" role="status">
          ⚓ Ton bateau est amarré ici. Aide d’abord tous les habitants de ton île de départ
          (encore {vm.mustStay}{'\u00a0'}personne{vm.mustStay > 1 ? 's' : ''}), puis tu pourras prendre la mer.
        </p>
      )}

      {vm.error && (
        <div className="absolute inset-x-4 top-24 mx-auto max-w-md">
          <ErrorNote message={vm.error} action={<button className="btn btn-paper self-start" onClick={() => void vm.reload()}>Réessayer</button>} />
        </div>
      )}
      {locked && (
        <div className="absolute inset-x-4 top-24 mx-auto max-w-md">
          <ErrorNote
            message="Cette île est encore cachée dans la brume. Termine l’île en cours : une nouvelle île en sortira."

            action={<Link to="/monde" className="btn btn-paper self-start">Retour en mer</Link>}
          />
        </div>
      )}
      {gameState === 'loading' && !vm.error && !locked && (
        <p className="absolute inset-x-0 top-1/2 text-center font-display text-xl font-bold text-white drop-shadow" role="status">
          On débarque…
        </p>
      )}
      {gameState === 'failed' && (
        <div className="absolute inset-x-4 top-24 mx-auto max-w-md">
          <ErrorNote message="L’île n’a pas pu s’afficher sur cet appareil." action={<Link to="/metiers" className="btn btn-paper self-start">Voir les missions en liste</Link>} />
        </div>
      )}

      {listOpen && <People vm={vm} onPick={(i) => { setListOpen(false); vm.walkTo(i); }} />}

      {vm.meeting ? (
        <Dialogue stop={vm.meeting} wide={wide} onClose={vm.closeMeeting} onInset={vm.setInset} />
      ) : (
        gameState === 'ready' && (
          <p className="hud-hint pointer-events-none absolute inset-x-0 bottom-4 px-4 text-center text-sm font-bold text-ink [text-shadow:0_0_3px_#F7F8FC,0_0_3px_#F7F8FC,0_0_8px_#F7F8FC] sm:text-base">
            {mouse ? 'Clique sur une personne (ou utilise les flèches / ZQSD) pour aller lui parler. La molette zoome.' : 'Touche une personne pour lui parler. Pince pour zoomer.'}
          </p>
        )
      )}
    </div>
  );
}

/** Liste des habitants : pour choisir où aller sans viser (clavier, lecteur d'écran). */
function People({ vm, onPick }: { vm: IslandVM; onPick: (index: number) => void }) {
  return (
    <nav className="sheet absolute right-3 top-28 z-10 sm:top-20 max-h-[70vh] w-[min(24rem,calc(100vw-1.5rem))] overflow-y-auto p-2" aria-label="Habitants de l’île">
      <ul className="flex flex-col gap-1">
        {vm.stops.map((s, i) => (
          <li key={s.etape.key}>
            <button
              type="button"
              onClick={() => onPick(i)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-marker-soft focus-visible:bg-marker-soft"
            >
              <span className={`text-2xl ${s.etape.unlocked ? '' : 'opacity-50'}`} aria-hidden>{s.etape.pnj.icone}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold leading-tight">{s.etape.pnj.nom}</span>
                <span className="text-sm text-ink-soft">
                  Mission {s.missionNumber} · {s.etape.titre}{s.etape.unlocked ? '' : ' 🔒'}
                </span>
              </span>
              {s.etape.stars > 0 && <span className="text-sm">{'⭐'.repeat(s.etape.stars)}</span>}
              {s.npc.state === 'next' && <span className="text-xl" aria-label="À faire maintenant">❗</span>}
            </button>
          </li>
        ))}
      </ul>
      <Link to="/metiers" className="mt-1 block px-3 py-2 text-sm font-bold text-pen-dark underline">Toutes les missions en liste</Link>
    </nav>
  );
}

/** Bulle de dialogue : la personne raconte sa demande (le contexte de l'étape), puis on accepte la mission. */
function Dialogue({ stop, wide, onClose, onInset }: {
  stop: IslandStop; wide: boolean; onClose: () => void; onInset: (bottom: number) => void;
}) {
  const navigate = useNavigate();
  const ref = useRef<HTMLElement>(null);
  const { etape, mission } = stop;
  useEffect(() => ref.current?.focus(), [etape.key]);
  useEffect(() => {
    const el = ref.current;
    if (!el || wide) return;
    const ro = new ResizeObserver(() => onInset(el.offsetHeight));
    ro.observe(el);
    return () => {
      ro.disconnect();
      onInset(0);
    };
  }, [wide, onInset]);

  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="pnj-nom"
      className={`sheet pop-in absolute z-20 flex max-h-[62vh] flex-col gap-3 overflow-y-auto p-4 outline-none sm:p-5 ${
        wide ? 'bottom-4 left-1/2 w-[40rem] -translate-x-1/2' : 'inset-x-0 bottom-0 rounded-b-none'
      }`}
    >
      <header className="flex items-start gap-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-paper text-3xl" aria-hidden>
          {etape.pnj.icone}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="pnj-nom" className="font-display text-lg font-extrabold leading-tight sm:text-xl">{etape.pnj.nom}</h2>
          <p className="text-sm font-bold text-pen-dark">
            Mission {stop.missionNumber} : {mission.titre} · étape {stop.etapeNumber}
          </p>
        </div>
        <button type="button" className="btn btn-paper h-10 min-h-0 w-10 shrink-0 px-0" onClick={onClose} aria-label="Au revoir">✕</button>
      </header>

      {etape.unlocked ? (
        <>
          <p className="rounded-xl bg-paper px-4 py-3 text-base leading-relaxed sm:text-lg">« {etape.contexte} »</p>
          <p className="flex items-center gap-2 text-sm text-ink-soft">
            <span aria-hidden>{mission.poursuivant.icone}</span>
            <span>Attention, {mission.poursuivant.nom.charAt(0).toLowerCase() + mission.poursuivant.nom.slice(1)} risque de te rattraper en mer !</span>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary flex-1 text-lg" onClick={() => navigate(`/mission/${etape.key}`)} autoFocus>
              {etape.stars > 0 ? 'Rejouer la mission' : 'Accepter la mission'} : {etape.titre}
            </button>
            {etape.stars > 0 && <Stars count={etape.stars} max={3} size="text-xl" />}
          </div>
        </>
      ) : (
        <p className="rounded-xl bg-paper px-4 py-3 text-base">
          « Je t’attends ! Mais d’abord, termine l’étape <strong>{stop.before?.titre ?? 'précédente'}</strong>
          {stop.before ? <> avec {stop.before.pnj.nom}</> : null}. »
        </p>
      )}
    </section>
  );
}
