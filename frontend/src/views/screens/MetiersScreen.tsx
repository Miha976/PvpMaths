import { useNavigate } from 'react-router-dom';
import type { MissionCard } from '../../models/types';
import { useMetiersVM } from '../../viewmodels/useMetiersVM';
import { ErrorNote, Screen } from '../components/Screen';
import { Stars } from '../components/Stars';
import { TopBar } from '../components/TopBar';

const DECOR_ICONS = { lac: '🏞️', usine: '🏭' } as const;

/** Carte des missions : chaque métier, ses missions et leurs étapes, débloquées dans l'ordre. */
export function MetiersScreen() {
  const vm = useMetiersVM();

  return (
    <Screen wide>
      <TopBar title="Missions métiers" />
      <p className="max-w-2xl text-lg text-ink-soft">
        Mets-toi dans la peau d’un professionnel. À chaque étape, réponds juste pour traverser le lac
        dans le bateau le plus rapide… sans te faire rattraper !
      </p>

      {vm.error && (
        <div className="mt-6">
          <ErrorNote message={vm.error} action={<button className="btn btn-paper self-start" onClick={() => void vm.reload()}>Réessayer</button>} />
        </div>
      )}
      {!vm.metiers && !vm.error && <p className="mt-10 text-center text-ink-soft">Chargement des missions…</p>}

      <div className="mt-6 flex flex-col gap-8">
        {vm.metiers?.map((m) => (
          <section key={m.key} aria-labelledby={`metier-${m.key}`} className="flex flex-col gap-4">
            <header className="flex items-center gap-4">
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-ink bg-marker text-4xl" aria-hidden>
                {m.icone}
              </span>
              <div>
                <h2 id={`metier-${m.key}`} className="text-2xl">{m.titre}</h2>
                <p className="text-ink-soft">{m.description}</p>
              </div>
            </header>
            <div className="grid gap-4 lg:grid-cols-2">
              {m.missions.map((mission, i) => (
                <MissionPanel key={mission.id} mission={mission} number={i + 1} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </Screen>
  );
}

function MissionPanel({ mission, number }: { mission: MissionCard; number: number }) {
  const navigate = useNavigate();
  return (
    <article className={`sheet flex flex-col gap-4 p-5 ${mission.unlocked ? '' : 'opacity-60'}`}>
      <div className="flex items-start gap-3">
        <span className="text-3xl" aria-hidden>{mission.unlocked ? DECOR_ICONS[mission.decor] : '🔒'}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold uppercase tracking-wide text-pen-dark">Mission {number}</p>
          <h3 className="font-display text-xl font-extrabold leading-tight">{mission.titre}</h3>
          <p className="mt-1 text-sm text-ink-soft">
            <span aria-hidden>{mission.poursuivant.icone}</span> Poursuivant : {mission.poursuivant.nom}
          </p>
        </div>
        <span className="tag shrink-0 bg-marker-soft text-ink">
          {mission.stars} / {mission.maxStars} ⭐
        </span>
      </div>
      <ol className="flex flex-col gap-2">
        {mission.etapes.map((e, i) => (
          <li key={e.key}>
            <button
              type="button"
              disabled={!e.unlocked}
              onClick={() => navigate(`/mission/${e.key}`)}
              className="flex w-full items-center gap-3 rounded-xl border-2 border-ink bg-white px-3 py-2 text-left hover:bg-marker-soft focus-visible:bg-marker-soft disabled:cursor-not-allowed disabled:border-dashed disabled:border-ink-faint disabled:hover:bg-white"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-pen-light font-display font-bold">
                {e.unlocked ? i + 1 : '🔒'}
              </span>
              <span className="min-w-0 flex-1 font-bold leading-tight">{e.titre}</span>
              {e.stars > 0 ? <Stars count={e.stars} max={3} size="text-sm" /> : e.unlocked ? <span className="text-sm font-bold text-pen-dark">À jouer</span> : null}
            </button>
          </li>
        ))}
      </ol>
    </article>
  );
}
