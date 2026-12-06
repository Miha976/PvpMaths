import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { WorldHandle } from '../../game/createWorld';
import type { Bottle, Climat, Metier } from '../../models/types';
import { useApp } from '../../viewmodels/AppViewModel';
import { POINTER, useMediaQuery, WIDE } from '../../viewmodels/useMediaQuery';
import { useWorldVM, type WorldVM } from '../../viewmodels/useWorldVM';
import { ErrorNote } from '../components/Screen';
import { SoundToggle } from '../components/SoundToggle';
import { MissionPanel } from './MetiersScreen';

const CLIMATS: Record<Climat, string> = {
  soleil: '☀️ Grand soleil', pluie: '🌧️ Pluie', orage: '⛈️ Orages', neige: '❄️ Neige', brouillard: '🌫️ Brouillard',
  cendres: '🌋 Pluie de cendres', etoiles: '🌌 Nuit éternelle', vapeur: '♨️ Vapeur', vent: '🌬️ Grand vent',
  petales: '🌸 Pluie de pétales', farine: '✨ Brume de farine', chaleur: '🔥 Chaleur',
};

/**
 * L'archipel des métiers : la carte du monde (jeu Phaser, chargé à la demande) et, par-dessus,
 * l'interface en React. Amarré à une île, on choisit une mission dans son panneau ; la mission
 * elle-même se joue dans `MissionScreen`, qui ramène ensuite au ponton de l'île.
 */
export function WorldScreen() {
  const [params] = useSearchParams();
  const vm = useWorldVM(params.get('ile'));
  const wide = useMediaQuery(WIDE);
  const mouse = useMediaQuery(POINTER);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const host = useRef<HTMLDivElement>(null);
  const [gameState, setGameState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [listOpen, setListOpen] = useState(false);
  const navigate = useNavigate();

  // le jeu est monté une seule fois, quand les îles sont connues
  useEffect(() => {
    if (!vm.init || !host.current) return;
    let handle: WorldHandle | null = null;
    let cancelled = false;
    const el = host.current;
    void (async () => {
      try {
        const [{ createWorld }] = await Promise.all([
          import('../../game/createWorld'),
          document.fonts?.load('800 22px "Baloo 2"').catch(() => undefined),
        ]);
        if (cancelled) return;
        handle = createWorld(el, { ...vm.init!, bridge: vm.bridge, reducedMotion });
        setGameState('ready');
      } catch {
        if (!cancelled) setGameState('failed');
      }
    })();
    return () => {
      cancelled = true;
      handle?.destroy();
    };
    // reducedMotion est lu au montage : le changer en cours de partie ne relance pas le jeu
  }, [vm.init, vm.bridge]);

  return (
    <div className="world-stage fixed inset-0 overflow-hidden bg-[#3F8FC4]">
      <div ref={host} className="absolute inset-0 touch-none" aria-hidden />

      <Hud vm={vm} onList={() => setListOpen((o) => !o)} listOpen={listOpen} />

      {vm.error && (
        <div className="absolute inset-x-4 top-24 mx-auto max-w-md">
          <ErrorNote message={vm.error} action={<button className="btn btn-paper self-start" onClick={() => void vm.reload()}>Réessayer</button>} />
        </div>
      )}
      {gameState === 'loading' && !vm.error && (
        <p className="absolute inset-x-0 top-1/2 text-center font-display text-xl font-bold text-white drop-shadow" role="status">
          On hisse les voiles…
        </p>
      )}
      {gameState === 'failed' && (
        <div className="absolute inset-x-4 top-24 mx-auto max-w-md">
          <ErrorNote
            message="La carte n’a pas pu s’afficher sur cet appareil."
            action={<Link to="/metiers" className="btn btn-paper self-start">Voir les missions en liste</Link>}
          />
        </div>
      )}

      {listOpen && vm.metiers && (
        <IslandList vm={vm} onPick={(key) => { setListOpen(false); vm.sailTo(key); }} />
      )}

      {vm.logbook && !vm.toast && (
        <LogbookOffer
          cm={vm.logbook.cm}
          onOpen={() => navigate(`/practice/carnet/${vm.logbook!.from}:${vm.logbook!.to}`)}
          onClose={vm.closeLogbook}
        />
      )}

      {vm.toast && (
        <p className="sheet pop-in absolute inset-x-4 top-28 mx-auto sm:top-20 max-w-md bg-marker-soft px-4 py-3 text-center font-bold" role="status">
          {vm.toast}
        </p>
      )}

      {vm.nearBottle && !vm.docked && (
        <BottlePanel bottle={vm.nearBottle} onOpen={() => navigate(`/enigme/${vm.nearBottle!.id}`)} onClose={vm.closeBottle} />
      )}

      {vm.nearWreck !== null && !vm.docked && !vm.nearBottle && (
        <WreckPanel onRaise={() => navigate(`/practice/epave/${vm.nearWreck}`)} onClose={vm.closeWreck} />
      )}

      {vm.panelOpen && vm.docked ? (
        <IslandPanel m={vm.docked} wide={wide} onClose={vm.hidePanel} onInset={vm.setInset} />
      ) : vm.docked ? (
        <button type="button" className="btn btn-marker absolute bottom-4 left-1/2 -translate-x-1/2" onClick={vm.showPanel}>
          {vm.docked.icone} Missions de l’île
        </button>
      ) : (
        gameState === 'ready' && vm.nearWreck === null && !vm.nearBottle && (
          <p className="pointer-events-none absolute inset-x-0 bottom-4 px-4 text-center text-sm font-bold text-ink [text-shadow:0_0_3px_#F7F8FC,0_0_3px_#F7F8FC,0_0_8px_#F7F8FC] sm:text-base">
            {mouse ? 'Clique sur une île (ou utilise les flèches / ZQSD) pour naviguer. La molette zoome.' : 'Touche une île pour y naviguer. Pince avec deux doigts pour zoomer.'}
          </p>
        )
      )}
    </div>
  );
}

/** Bandeau du haut : retour, étoiles gagnées, liste des îles. */
function Hud({ vm, onList, listOpen }: { vm: WorldVM; onList: () => void; listOpen: boolean }) {
  const gold = useApp().profile?.gold ?? 0;
  return (
    <header className="absolute inset-x-0 top-0 flex flex-wrap items-center gap-2 p-3 sm:flex-nowrap sm:gap-3">
      <h1 className="order-last min-w-0 basis-full truncate font-display text-xl sm:order-none sm:basis-auto sm:flex-1 font-extrabold text-ink [text-shadow:0_0_3px_#F7F8FC,0_0_3px_#F7F8FC,0_0_8px_#F7F8FC] sm:text-2xl">
        L’archipel des métiers
      </h1>
      <span className="tag ml-auto shrink-0 sm:ml-0 border-2 border-ink bg-marker text-base text-ink" aria-label={`${vm.totalStars} étoiles gagnées`}>
        {vm.totalStars} ⭐
      </span>
      <Link to="/chantier" className="btn btn-paper h-12 min-h-0 shrink-0 px-3 tabular-nums" aria-label={`Chantier naval : ${gold} pièces d’or`}>
        🪙 {gold}<span className="hidden sm:inline"> Chantier</span>
      </Link>
      <Link to="/equipage" className="btn btn-paper h-12 min-h-0 shrink-0 px-3" aria-label="Mon équipage">
        🧑‍✈️<span className="hidden sm:inline"> Équipage</span>
      </Link>
      <SoundToggle />
      <button type="button" className="btn btn-paper h-12 min-h-0 shrink-0 px-3" onClick={onList} aria-expanded={listOpen}>
        🗺️<span className="hidden sm:inline"> Îles</span>
      </button>
    </header>
  );
}

/** Liste des îles : pour choisir sa destination sans viser sur la carte (clavier, lecteur d'écran). */
function IslandList({ vm, onPick }: { vm: WorldVM; onPick: (key: string) => void }) {
  const sorted = [...(vm.metiers ?? [])].sort((a, b) => a.ile.etoiles - b.ile.etoiles);
  return (
    <nav className="sheet absolute right-3 top-28 z-10 sm:top-20 max-h-[70vh] w-[min(22rem,calc(100vw-1.5rem))] overflow-y-auto p-2" aria-label="Îles de l’archipel">
      <ul className="flex flex-col gap-1">
        {sorted.map((m) => {
          const known = vm.isDiscovered(m.key);
          return (
          <li key={m.key}>
            <button
              type="button"
              onClick={() => onPick(m.key)}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-marker-soft focus-visible:bg-marker-soft"
            >
              <span className="text-2xl" aria-hidden>{!known ? '❔' : m.ile.unlocked ? m.icone : '🔒'}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold leading-tight">{known ? m.ile.nom : 'Terre inconnue'}</span>
                <span className="text-sm text-ink-soft">
                  {!m.ile.unlocked ? `${m.ile.etoiles} ⭐ pour y accoster` : known ? m.titre : 'Pas encore explorée : vas-y !'}
                </span>
              </span>
            </button>
          </li>
          );
        })}
      </ul>
      <Link to="/metiers" className="mt-1 block px-3 py-2 text-sm font-bold text-pen-dark underline">Toutes les missions en liste</Link>
    </nav>
  );
}

/** Fin d'une longue traversée : le carnet de bord (échelle de la carte, durée, vivres) rapporte quelques pièces d'or. */
function LogbookOffer({ cm, onOpen, onClose }: { cm: number; onOpen: () => void; onClose: () => void }) {
  return (
    <section className="sheet pop-in absolute inset-x-3 top-28 z-10 mx-auto flex max-w-md flex-col gap-2 bg-marker-soft p-3 sm:top-20" aria-label="Carnet de bord">
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden>📓</span>
        <p className="min-w-0 flex-1 text-sm leading-snug">
          <strong className="block text-base">Belle traversée : {cm}{'\u00a0'}cm sur la carte{'\u00a0'}!</strong>
          Remplis ton carnet de bord (jusqu’à 3{'\u00a0'}🪙).
        </p>
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary h-11 min-h-0 flex-1" onClick={onOpen}>📓 Remplir</button>
        <button type="button" className="btn btn-paper h-11 min-h-0 px-4" onClick={onClose}>Plus tard</button>
      </div>
    </section>
  );
}

/** Le bateau est près d'une bouteille à la mer : on la lit si le bon membre d'équipage est à bord. */
/** « Gwen, la matelote » → « Gwen ». */
const short = (nom: string) => nom.split(',')[0];

function BottlePanel({ bottle, onOpen, onClose }: { bottle: Bottle; onOpen: () => void; onClose: () => void }) {
  const { membre } = bottle;
  const started = bottle.etape > 0;
  // « des mots de marin-pêcheur », « des mots d’architecte »
  const metier = membre.metierTitre.toLowerCase().split('·')[0];
  const deMetier = /^[aeéèiîouy]/.test(metier) ? `d’${metier}` : `de ${metier}`;
  const aide = bottle.aide;
  const duo = aide && `${membre.icone} ${short(membre.nom)} et ${aide.icone} ${short(aide.nom)}`;
  return (
    <section className="sheet pop-in absolute inset-x-3 bottom-3 mx-auto flex max-w-md flex-col gap-3 p-4" role="dialog" aria-labelledby="bottle-title">
      <div className="flex items-start gap-3">
        <span className="text-4xl" aria-hidden>{bottle.icone}</span>
        <div>
          <h2 id="bottle-title" className="font-display text-xl font-extrabold">
            {duo ? 'Une bouteille à deux bouchons\u00a0!' : <>Une bouteille à la mer{'\u00a0'}!</>}
          </h2>
          <p className="text-sm leading-snug sm:text-base">
            {duo
              ? bottle.lisible
                ? <>Dedans, deux papiers roulés ensemble. {duo} {started ? 't’attendent pour continuer.' : 'vont devoir les lire à deux…'}</>
                : <>Dedans, deux papiers roulés ensemble, écrits avec des mots de deux métiers différents. Il faudra {duo} à bord, en même temps. Termine leurs îles !</>
              : bottle.lisible
                ? <>Dedans, un message tout taché d’encre. {membre.icone} {membre.nom} {started ? 't’attend pour continuer.' : 'reconnaît l’écriture…'}</>
                : <>Le message est écrit avec des mots {deMetier}. Personne à bord ne sait le lire… Termine son île pour que {membre.icone} {membre.nom} monte à bord !</>}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        {bottle.lisible && (
          <button type="button" className="btn btn-primary flex-1" onClick={onOpen} autoFocus>📜 {started ? 'Continuer' : 'Lire le message'}</button>
        )}
        <button type="button" className={`btn btn-paper ${bottle.lisible ? '' : 'flex-1'}`} onClick={onClose}>{bottle.lisible ? 'Plus tard' : 'D’accord'}</button>
      </div>
    </section>
  );
}

/** Le bateau est près d'une épave : on propose de la renflouer (une question du cahier d'erreurs). */
function WreckPanel({ onRaise, onClose }: { onRaise: () => void; onClose: () => void }) {
  return (
    <section className="sheet pop-in absolute inset-x-3 bottom-3 mx-auto flex max-w-md flex-col gap-3 p-4" role="dialog" aria-labelledby="wreck-title">
      <div className="flex items-start gap-3">
        <span className="text-4xl" aria-hidden>⚓</span>
        <div>
          <h2 id="wreck-title" className="font-display text-xl font-extrabold">Une épave !</h2>
          <p className="text-sm leading-snug sm:text-base">
            Une question que tu avais ratée est coincée à bord. Réponds juste pour renflouer l’épave et récupérer son trésor.
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary flex-1" onClick={onRaise} autoFocus>🪝 Renflouer</button>
        <button type="button" className="btn btn-paper" onClick={onClose}>Plus tard</button>
      </div>
    </section>
  );
}

/** Panneau de l'île où l'on est amarré : son métier, son climat et ses missions. */
function IslandPanel({ m, wide, onClose, onInset }: {
  m: Metier; wide: boolean; onClose: () => void; onInset: (right: number, bottom: number) => void;
}) {
  const navigate = useNavigate();
  const ref = useRef<HTMLElement>(null);
  // la caméra garde l'île visible à côté (ordinateur) ou au-dessus (téléphone) du panneau
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const report = () => (wide ? onInset(el.offsetWidth + 16, 0) : onInset(0, el.offsetHeight));
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => {
      ro.disconnect();
      onInset(0, 0);
    };
  }, [wide, onInset]);
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="ile-titre"
      className={`sheet pop-in absolute z-20 flex flex-col overflow-hidden outline-none ${
        wide ? 'bottom-4 right-4 top-20 w-[30rem]' : 'inset-x-0 bottom-0 max-h-[72vh] rounded-b-none'
      }`}
    >
      <header className="flex items-start gap-3 border-b-2 border-dashed border-paper-line p-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-ink bg-marker text-3xl" aria-hidden>
          {m.icone}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="ile-titre" className="font-display text-xl font-extrabold leading-tight sm:text-2xl">{m.ile.nom}</h2>
          <p className="text-sm font-bold text-pen-dark">{m.titre} · {CLIMATS[m.ile.climat]}</p>
        </div>
        <button type="button" className="btn btn-paper h-10 min-h-0 w-10 shrink-0 px-0" onClick={onClose} aria-label="Fermer et reprendre la mer">
          ✕
        </button>
      </header>
      <div className="flex flex-col gap-3 overflow-y-auto p-3 sm:p-4">
        <p className="text-sm text-ink-soft sm:text-base">{m.description}</p>
        <button type="button" className="btn btn-primary text-xl" onClick={() => navigate(`/ile/${m.key}`)} autoFocus>
          🚶 Débarquer sur l’île
        </button>
        <p className="text-sm text-ink-soft">Les habitants t’attendent : chacun a une mission à te confier.</p>
        <details className="rounded-xl border-2 border-ink bg-white px-3 py-2">
          <summary className="cursor-pointer font-bold">Voir les missions en liste</summary>
          <div className="flex flex-col gap-3 pt-3">
            {m.missions.map((mission, i) => (
              <MissionPanel key={mission.id} mission={mission} number={i + 1} wide={false} />
            ))}
          </div>
        </details>
        <button type="button" className="btn btn-paper" onClick={onClose}>⛵ Reprendre la mer</button>
      </div>
    </section>
  );
}
