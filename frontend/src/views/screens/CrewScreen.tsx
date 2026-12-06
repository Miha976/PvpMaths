import { Link } from 'react-router-dom';
import type { CrewSlotFound } from '../../models/types';
import { useCrewVM } from '../../viewmodels/useCrewVM';
import { ErrorNote, Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';

/** L'équipage du bateau : un membre recruté par île terminée. */
export function CrewScreen() {
  const vm = useCrewVM();
  const count = vm.slots ? `${vm.aboard.length}/${vm.slots.length}` : '…';

  return (
    <Screen wide>
      <TopBar title="Mon équipage" back="/monde" fromHistory right={<span className="tag bg-marker text-base text-ink">🧑‍✈️ {count}</span>} />
      {vm.error && <ErrorNote message={vm.error} />}
      {!vm.slots ? (
        <p className="text-ink-soft">Chargement…</p>
      ) : (
        <>
          <p className="mb-4 text-ink-soft">
            {vm.aboard.length
              ? 'Ils naviguent avec toi ! Termine toutes les étapes d’une île pour recruter son habitant (+10 🪙).'
              : 'Ton bateau attend son équipage. Termine toutes les étapes d’une île pour recruter son habitant (+10 🪙).'}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {vm.found.map((s) => <CrewCard key={s.metier} slot={s} />)}
            {vm.toFind > 0 && (
              <li className="flex items-center gap-3 rounded-note border-2 border-dashed border-paper-line bg-marker-soft p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-paper text-2xl" aria-hidden>🧭</span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">Une île est sortie de la brume</p>
                  <p className="text-sm text-ink-soft">Prends la mer pour la trouver : qui sait qui t’y attend ?</p>
                  <Link to="/monde" className="mt-1 inline-block text-sm font-bold text-pen-dark underline">Prendre la mer</Link>
                </div>
              </li>
            )}
            {vm.inFog > 0 && (
              <li className="flex items-center gap-3 rounded-note border-2 border-dashed border-paper-line bg-white/60 p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-paper text-2xl" aria-hidden>🌫️</span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">Encore {vm.inFog} île{vm.inFog > 1 ? 's' : ''} dans la brume</p>
                  <p className="text-sm text-ink-soft">Chaque île terminée en fait sortir une nouvelle, et un nouvel habitant à recruter.</p>
                </div>
              </li>
            )}
          </ul>
        </>
      )}
    </Screen>
  );
}

function CrewCard({ slot: s }: { slot: CrewSlotFound }) {
  if (s.recruited) {
    return (
      <li className="sheet flex items-center gap-3 p-4">
        <span className="text-4xl" aria-hidden>{s.icone}</span>
        <div className="min-w-0">
          <p className="font-bold">{s.nom}</p>
          <p className="text-sm text-ink-soft">{s.nom.split(',')[0]} {s.role}.</p>
          <p className="text-xs text-ink-soft">{s.metierIcone} {s.ile.nom}</p>
        </div>
      </li>
    );
  }
  const pct = s.total ? Math.round((100 * s.done) / s.total) : 0;
  return (
    <li className="flex items-center gap-3 rounded-note border-2 border-dashed border-paper-line bg-white/60 p-4">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-paper text-2xl" aria-hidden>
        ❔
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{s.metierIcone} {s.ile.nom}</p>
        <>
            <p className="text-sm text-ink-soft">{s.done}/{s.total} étapes réussies</p>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-paper" aria-hidden>
              <div className="h-full bg-ok" style={{ width: `${pct}%` }} />
            </div>
            <Link to={`/ile/${s.metier}`} className="mt-1 inline-block text-sm font-bold text-pen-dark underline">Aller sur l’île</Link>
        </>
      </div>
    </li>
  );
}
