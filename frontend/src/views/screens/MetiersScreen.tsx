import { useNavigate } from 'react-router-dom';
import type { Decor, Metier, MissionCard } from '../../models/types';
import { useMediaQuery, WIDE } from '../../viewmodels/useMediaQuery';
import { useMetiersVM, type MetiersVM } from '../../viewmodels/useMetiersVM';
import { ErrorNote, Screen } from '../components/Screen';
import { Stars } from '../components/Stars';
import { TopBar } from '../components/TopBar';

const DECOR_ICONS: Record<Decor, string> = {
  lac: '🏞️', usine: '🏭', ville: '🏙️', chantier: '🏗️', ferme: '🌾',
  foret: '🌲', port: '⚓', montagne: '🏔️', stade: '🏟️', observatoire: '🔭',
};

/**
 * Carte des missions : chaque métier, ses missions et leurs étapes, débloquées dans l'ordre.
 * Grand écran : tous les métiers ouverts. Téléphone : une liste courte de métiers, un seul ouvert à la fois.
 */
export function MetiersScreen() {
  const vm = useMetiersVM();
  const wide = useMediaQuery(WIDE);
  // seulement les îles trouvées, dans l'ordre du voyage : les autres sont encore dans la brume (ou à chercher)
  const shown = vm.metiers?.filter((m) => m.ile.trouvee);
  const hidden = vm.metiers && shown ? vm.metiers.length - shown.length : 0;

  return (
    <Screen wide>
      <TopBar title="Missions métiers" back="/monde" />
      <p className="max-w-2xl text-base text-ink-soft sm:text-lg">
        Mets-toi dans la peau d’un professionnel et file vers son île sans te faire rattraper !
      </p>

      {vm.error && (
        <div className="mt-6">
          <ErrorNote message={vm.error} action={<button className="btn btn-paper self-start" onClick={() => void vm.reload()}>Réessayer</button>} />
        </div>
      )}
      {!vm.metiers && !vm.error && <p className="mt-10 text-center text-ink-soft">Chargement des missions…</p>}

      {shown && (wide ? (
        <div className="mt-6 flex flex-col gap-10">
          {shown.map((m) => (
            <section key={m.key} aria-labelledby={`metier-${m.key}`} className="flex flex-col gap-4">
              <MetierHeader m={m} vm={vm} />
              <div className="grid gap-4 lg:grid-cols-2">
                {m.missions.map((mission, i) => <MissionPanel key={mission.id} mission={mission} number={i + 1} wide />)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {shown.map((m) => (
            <li key={m.key}>
              <MetierAccordion m={m} vm={vm} />
            </li>
          ))}
        </ul>
      ))}
      {hidden > 0 && (
        <p className="mt-6 text-center text-ink-soft">
          🌫️ Encore {hidden} île{hidden > 1 ? 's' : ''} à découvrir : chaque île terminée en fait sortir une nouvelle de la brume,
          qu’il faut ensuite trouver en mer.
        </p>
      )}
    </Screen>
  );
}

function MetierHeader({ m, vm }: { m: Metier; vm: MetiersVM }) {
  const p = vm.progress[m.key];
  return (
    <header className="flex items-center gap-4">
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-ink bg-marker text-4xl" aria-hidden>
        {m.icone}
      </span>
      <div className="min-w-0 flex-1">
        <h2 id={`metier-${m.key}`} className="text-2xl">{m.titre}</h2>
        <p className="text-ink-soft">{m.description}</p>
      </div>
      {p && <span className="tag shrink-0 bg-marker-soft text-ink">{p.stars} / {p.maxStars} ⭐</span>}
    </header>
  );
}

/** Téléphone : une ligne par métier ; on l'ouvre pour voir ses missions. */
function MetierAccordion({ m, vm }: { m: Metier; vm: MetiersVM }) {
  const open = vm.open === m.key;
  const p = vm.progress[m.key];
  return (
    <section className={`sheet overflow-hidden ${open ? '' : 'shadow-none'}`}>
      <button
        type="button"
        onClick={() => vm.toggle(m.key)}
        aria-expanded={open}
        aria-controls={`metier-${m.key}`}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="text-3xl" aria-hidden>{m.icone}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-extrabold leading-tight">{m.titre}</span>
          {p && (
            <span className="text-sm text-ink-soft">
              {p.done === 0 ? `${m.missions.length} mission${m.missions.length > 1 ? 's' : ''}` : `${p.done} / ${p.total} étapes · ${p.stars} ⭐`}
            </span>
          )}
        </span>
        <span className={`text-xl transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden>⌄</span>
      </button>
      {open && (
        <div id={`metier-${m.key}`} className="flex flex-col gap-3 border-t-2 border-dashed border-paper-line px-3 pb-3 pt-3">
          <p className="px-1 text-sm text-ink-soft">{m.description}</p>
          {m.missions.map((mission, i) => <MissionPanel key={mission.id} mission={mission} number={i + 1} wide={false} />)}
        </div>
      )}
    </section>
  );
}

export function MissionPanel({ mission, number, wide }: { mission: MissionCard; number: number; wide: boolean }) {
  const navigate = useNavigate();
  return (
    <article className={`flex flex-col gap-3 ${wide ? 'sheet p-5' : 'rounded-xl border-2 border-ink bg-paper p-3'} ${mission.unlocked ? '' : 'opacity-60'}`}>
      <div className="flex items-start gap-3">
        <span className="text-2xl sm:text-3xl" aria-hidden>{mission.unlocked ? DECOR_ICONS[mission.decor] : '🔒'}</span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-pen-dark sm:text-sm">Mission {number}</p>
          <h3 className="font-display text-lg font-extrabold leading-tight sm:text-xl">{mission.titre}</h3>
          {wide && (
            <p className="mt-1 text-sm text-ink-soft">
              <span aria-hidden>{mission.poursuivant.icone}</span> Poursuivant : {mission.poursuivant.nom}
            </p>
          )}
        </div>
        <span className="tag shrink-0 bg-marker-soft text-ink">{mission.stars}/{mission.maxStars} ⭐</span>
      </div>
      {!wide && !mission.unlocked ? (
        <p className="text-sm text-ink-soft">Termine la mission précédente pour la débloquer.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {mission.etapes.map((e, i) => (
            <li key={e.key}>
              <button
                type="button"
                disabled={!e.unlocked}
                onClick={() => navigate(`/mission/${e.key}`)}
                className="flex w-full items-center gap-3 rounded-xl border-2 border-ink bg-white px-3 py-2 text-left hover:bg-marker-soft focus-visible:bg-marker-soft disabled:cursor-not-allowed disabled:border-dashed disabled:border-ink-faint disabled:hover:bg-white"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-pen-light font-display font-bold">
                  {e.unlocked ? i + 1 : '🔒'}
                </span>
                <span className="min-w-0 flex-1 font-bold leading-tight">{e.titre}</span>
                {e.stars > 0 ? <Stars count={e.stars} max={3} size="text-sm" /> : e.unlocked ? <span className="text-sm font-bold text-pen-dark">À jouer</span> : null}
              </button>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
