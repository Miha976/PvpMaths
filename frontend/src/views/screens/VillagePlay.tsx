import type { VillagePuzzle } from '../../models/types';
import { usePuzzleRun, type PuzzleResult } from '../../viewmodels/usePuzzleRun';
import { PuzzleHeader, PuzzleSolved } from '../components/PuzzleParts';

type State = {
  /** [personne][catégorie] = numéro de l'élément choisi, -1 si rien. */
  pick: number[][];
  /** Les indices que le joueur a barrés (déjà utilisés). */
  struck: number[];
};

/** Le village mystère : on lit les indices, on barre ceux qu'on a utilisés, on choisit pour chacun son village… */
export function VillagePlay({ day, puzzle, onBack, onSolved }: {
  day: string; puzzle: VillagePuzzle; onBack: () => void;
  onSolved: (result: PuzzleResult, streak: number | undefined) => void;
}) {
  const cats = puzzle.categories;
  const run = usePuzzleRun<State>({
    day, kind: puzzle.kind, label: `${puzzle.label} (${puzzle.difficulty.toLowerCase()})`, done: puzzle.done, onSolved,
    initial: () => ({ pick: puzzle.people.map(() => cats.map(() => -1)), struck: [] }),
  });
  const { state, setState, result, message } = run;

  // un même élément choisi pour deux personnes : c'est forcément faux, on le montre
  const twice = (c: number, i: number) => state.pick.filter((row) => row[c] === i).length > 1;
  const clash = cats.some((_, c) => cats[c].items.some((_, i) => twice(c, i)));
  const full = state.pick.every((row) => row.every((i) => i >= 0));

  const choose = (p: number, c: number, i: number) => {
    if (result) return;
    setState((s) => ({ ...s, pick: s.pick.map((row, a) => (a === p ? row.map((x, b) => (b === c ? (x === i ? -1 : i) : x)) : row)) }));
  };
  const strike = (k: number) => setState((s) => ({ ...s, struck: s.struck.includes(k) ? s.struck.filter((x) => x !== k) : [...s.struck, k] }));
  const check = () => {
    if (!full) return;
    void run.submit(state.pick.map((row) => row.map((i) => i + 1).join('')).join(''),
      clash ? 'Deux personnes ont le même choix (en rouge) : chacun a le sien.' : 'Pas encore : au moins un choix ne respecte pas les indices. Relis-les !');
  };

  return (
    <div className="mt-2 flex flex-col items-center gap-4">
      <PuzzleHeader elapsed={run.elapsed} onBack={onBack} />
      <p className="max-w-[44ch] text-center text-sm text-ink-soft">{puzzle.rules}</p>

      <section className="sheet w-full max-w-md p-4" aria-labelledby="indices">
        <h2 id="indices" className="font-display text-lg font-extrabold">Les indices</h2>
        <p className="text-xs text-ink-soft">Touche un indice pour le barrer quand tu l’as utilisé.</p>
        <ol className="mt-2 flex flex-col gap-1.5">
          {puzzle.clues.map((clue, k) => {
            const done = state.struck.includes(k);
            return (
              <li key={k}>
                <button type="button" aria-pressed={done} onClick={() => strike(k)}
                  className={`flex w-full gap-2 rounded-lg px-2 py-1 text-left ${done ? 'text-ink-soft line-through' : 'hover:bg-pen-light'}`}>
                  <span className="font-bold tabular-nums">{k + 1}.</span><span>{clue}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <details className="mt-3 rounded-lg bg-pen-light px-3 py-2 text-sm">
          <summary className="cursor-pointer font-bold">📍 Dans quelle commune est chaque village ?</summary>
          <ul className="mt-1">
            {puzzle.villages.map((v) => <li key={v.name}><strong>{v.name}</strong> : commune {/^[aeiouyéèh]/i.test(v.commune) ? 'd’' : 'de '}{v.commune}</li>)}
          </ul>
        </details>
      </section>

      <div className="flex w-full max-w-md flex-col gap-3">
        {puzzle.people.map((name, p) => (
          <section key={name} className="sheet p-3" aria-label={name}>
            <h3 className="font-display text-lg font-extrabold">{name}</h3>
            {cats.map((cat, c) => (
              <div key={cat.label} className="mt-1.5">
                <p className="text-xs font-bold text-ink-soft">{cat.label}</p>
                <div className="mt-0.5 flex flex-wrap gap-1.5" role="group" aria-label={`${cat.label} de ${name}`}>
                  {cat.items.map((item, i) => {
                    const mine = state.pick[p][c] === i;
                    const taken = !mine && state.pick.some((row, q) => q !== p && row[c] === i);
                    return (
                      <button key={item} type="button" aria-pressed={mine} disabled={!!result} onClick={() => choose(p, c, i)}
                        className={`rounded-full border-2 px-3 py-1 text-sm font-bold transition-colors ${
                          mine ? (twice(c, i) ? 'border-redpen bg-redpen text-white' : 'border-pen-dark bg-pen-dark text-white')
                            : taken ? 'border-ink/15 bg-white text-ink/40' : 'border-ink/25 bg-white text-ink'}`}>
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>

      {result ? (
        <PuzzleSolved result={result} title="Mystère résolu !" onShare={() => void run.share()} />
      ) : (
        <button type="button" className="btn btn-primary w-full max-w-md" disabled={!full} onClick={check}>
          {full ? 'Vérifier mes réponses' : 'Fais un choix pour chacun'}
        </button>
      )}
      {message && <p className="text-center font-bold text-pen-dark" role="alert">{message}</p>}
    </div>
  );
}
