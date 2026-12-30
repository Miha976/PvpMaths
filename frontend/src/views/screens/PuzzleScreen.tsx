import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../viewmodels/AppViewModel';
import type { DailyPuzzle, PuzzleDay } from '../../models/types';
import { puzzleService } from '../../services/puzzleService';
import { Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';

/** « 2 min 05 s » */
function duration(s: number): string {
  const m = Math.floor(s / 60);
  return m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}

function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}

// la partie en cours est gardée sur l'appareil (on peut fermer l'appli et revenir) ; le stockage peut manquer
const saveKey = (day: string, kind: string) => `anliquiz.grille.${day}.${kind}`;
function loadSaved(day: string, kind: string): { grid: number[][]; elapsed: number; checks: number } | null {
  try {
    const raw = localStorage.getItem(saveKey(day, kind));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function save(day: string, kind: string, value: { grid: number[][]; elapsed: number; checks: number } | null) {
  try {
    if (value) localStorage.setItem(saveKey(day, kind), JSON.stringify(value));
    else localStorage.removeItem(saveKey(day, kind));
  } catch {
    /* pas de stockage : tant pis, la partie ne sera pas reprise */
  }
}

/** Les cases qui enfreignent une règle visible (doublon, signe) : l'appli le voit sans connaître la solution. */
function conflicts(p: DailyPuzzle, g: number[][]): Set<string> {
  const bad = new Set<string>();
  const n = p.size;
  const groups: [number, number][][] = [];
  for (let i = 0; i < n; i++) {
    groups.push(Array.from({ length: n }, (_, j) => [i, j]));
    groups.push(Array.from({ length: n }, (_, j) => [j, i]));
  }
  if (p.box) {
    const [br, bc] = p.box;
    for (let r0 = 0; r0 < n; r0 += br) {
      for (let c0 = 0; c0 < n; c0 += bc) {
        const cells: [number, number][] = [];
        for (let r = r0; r < r0 + br; r++) for (let c = c0; c < c0 + bc; c++) cells.push([r, c]);
        groups.push(cells);
      }
    }
  }
  for (const cells of groups) {
    const seen = new Map<number, [number, number][]>();
    for (const [r, c] of cells) {
      const v = g[r][c];
      if (v) seen.set(v, [...(seen.get(v) ?? []), [r, c]]);
    }
    for (const list of seen.values()) if (list.length > 1) list.forEach(([r, c]) => bad.add(`${r}-${c}`));
  }
  for (const [[ar, ac], [br, bc]] of p.less) {
    const a = g[ar][ac];
    const b = g[br][bc];
    if (a && b && !(a < b)) {
      bad.add(`${ar}-${ac}`);
      bad.add(`${br}-${bc}`);
    }
  }
  return bad;
}

function Board({ puzzle, grid, selected, onSelect, bad }: {
  puzzle: DailyPuzzle; grid: number[][]; selected: [number, number] | null;
  onSelect: (cell: [number, number]) => void; bad: Set<string>;
}) {
  const n = puzzle.size;
  const futo = !puzzle.box;
  const sign = (a: [number, number], b: [number, number]): string | null => {
    for (const [x, y] of puzzle.less) {
      if (x[0] === a[0] && x[1] === a[1] && y[0] === b[0] && y[1] === b[1]) return b[0] === a[0] ? '<' : '∧';
      if (x[0] === b[0] && x[1] === b[1] && y[0] === a[0] && y[1] === a[1]) return b[0] === a[0] ? '>' : '∨';
    }
    return null;
  };
  const cellSize = n <= 4 ? 'h-14 w-14 text-3xl sm:h-16 sm:w-16' : 'h-11 w-11 text-2xl sm:h-14 sm:w-14';
  const cell = (r: number, c: number) => {
    const given = puzzle.givens[r][c] > 0;
    const v = grid[r][c];
    const isSel = selected?.[0] === r && selected?.[1] === c;
    // sudoku : traits épais entre les blocs
    const edges = puzzle.box
      ? `${c % puzzle.box[1] === 0 ? 'border-l-[3px]' : 'border-l'} ${r % puzzle.box[0] === 0 ? 'border-t-[3px]' : 'border-t'} ${c === n - 1 ? 'border-r-[3px]' : ''} ${r === n - 1 ? 'border-b-[3px]' : ''}`
      : 'rounded-lg border-[3px]';
    return (
      <button
        key={`${r}-${c}`}
        type="button"
        className={`flex items-center justify-center border-ink font-display font-extrabold tabular-nums ${cellSize} ${edges} ${isSel ? 'bg-marker' : given ? 'bg-pen-light' : 'bg-white'} ${bad.has(`${r}-${c}`) ? 'text-redpen' : given ? 'text-ink' : 'text-pen-dark'}`}
        aria-label={`Ligne ${r + 1}, colonne ${c + 1} : ${v || 'vide'}${given ? ', donnée' : ''}`}
        aria-pressed={isSel}
        disabled={given}
        onClick={() => onSelect([r, c])}
      >
        {v || ''}
      </button>
    );
  };
  if (!futo) {
    return <div className="inline-grid" style={{ gridTemplateColumns: `repeat(${n}, auto)` }}>{grid.flatMap((row, r) => row.map((_, c) => cell(r, c)))}</div>;
  }
  // futoshiki : une grille de 2n − 1 colonnes, les signes entre les cases
  const items = [];
  for (let R = 0; R < 2 * n - 1; R++) {
    for (let C = 0; C < 2 * n - 1; C++) {
      const r = Math.floor(R / 2);
      const c = Math.floor(C / 2);
      if (R % 2 === 0 && C % 2 === 0) items.push(cell(r, c));
      else if (R % 2 === 0) items.push(<span key={`h${R}-${C}`} className="flex w-6 items-center justify-center font-display text-2xl font-extrabold text-pen-dark" aria-hidden>{sign([r, c], [r, c + 1]) ?? ''}</span>);
      else if (C % 2 === 0) items.push(<span key={`v${R}-${C}`} className="flex h-6 items-center justify-center font-display text-2xl font-extrabold leading-none text-pen-dark" aria-hidden>{sign([r, c], [r + 1, c]) ?? ''}</span>);
      else items.push(<span key={`x${R}-${C}`} />);
    }
  }
  return <div className="inline-grid" style={{ gridTemplateColumns: Array.from({ length: 2 * n - 1 }, (_, i) => (i % 2 ? 'auto' : 'auto')).join(' ') }}>{items}</div>;
}

function Play({ day, puzzle, streak, onBack, onSolved }: {
  day: string; puzzle: DailyPuzzle; streak: number; onBack: () => void;
  onSolved: (result: { seconds: number; checks: number }, streak: number) => void;
}) {
  const { profileId } = useApp();
  const saved = useMemo(() => loadSaved(day, puzzle.kind), [day, puzzle.kind]);
  const [grid, setGrid] = useState<number[][]>(() => saved?.grid ?? puzzle.givens.map((row) => [...row]));
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [checks, setChecks] = useState(saved?.checks ?? 0);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState(puzzle.done);
  const [elapsed, setElapsed] = useState(saved?.elapsed ?? 0);
  const startedAt = useRef(Date.now() - (saved?.elapsed ?? 0) * 1000);
  const n = puzzle.size;
  const bad = conflicts(puzzle, grid);
  const full = grid.every((row) => row.every((v) => v > 0));

  useEffect(() => {
    if (result) return;
    const t = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)), 1000);
    return () => window.clearInterval(t);
  }, [result]);
  useEffect(() => {
    if (!result) save(day, puzzle.kind, { grid, elapsed, checks });
  }, [day, puzzle.kind, grid, elapsed, checks, result]);

  const put = useCallback((v: number) => {
    if (!selected || result) return;
    const [r, c] = selected;
    if (puzzle.givens[r][c]) return;
    setMessage(null);
    setGrid((g) => g.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
  }, [selected, result, puzzle.givens]);

  const check = async () => {
    if (!full || profileId === null) return;
    const answer = grid.map((row) => row.join('')).join('');
    const seconds = Math.max(1, Math.floor((Date.now() - startedAt.current) / 1000));
    try {
      const r = await puzzleService.submit(profileId, day, puzzle.kind, answer, seconds, checks);
      if (r.correct && r.result) {
        setResult(r.result);
        save(day, puzzle.kind, null);
        onSolved(r.result, r.streak ?? streak);
      } else {
        setChecks((x) => x + 1);
        setMessage(bad.size ? 'Il y a des cases en rouge : une règle n’est pas respectée.' : 'Pas encore : au moins une case est fausse. Cherche bien !');
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Impossible de vérifier pour l’instant.');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const d = Number(e.key);
      if (Number.isInteger(d) && d >= 1 && d <= n) put(d);
      else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') put(0);
      else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const [r, c] = selected ?? [0, 0];
        const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key] ?? [0, 0];
        setSelected([(r + move[0] + n) % n, (c + move[1] + n) % n]);
      } else if (e.key === 'Enter') void check();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const share = async () => {
    const text = `AnliQuiz · casse-tête du ${dayLabel(day)} · ${puzzle.label} : résolu en ${duration(result!.seconds)} 🧩`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setMessage('Résultat copié : colle-le dans un message.');
      }
    } catch {
      /* partage annulé */
    }
  };

  return (
    <div className="mt-2 flex flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between">
        <button type="button" className="btn btn-paper min-h-0 px-3 py-1 text-sm" onClick={onBack}>← Les grilles</button>
        <span className="font-display text-lg font-bold tabular-nums" aria-live="off">⏱️ {duration(result?.seconds ?? elapsed)}</span>
      </div>
      <p className="max-w-[40ch] text-center text-sm text-ink-soft">{puzzle.rules}</p>
      <Board puzzle={puzzle} grid={grid} selected={selected} onSelect={setSelected} bad={bad} />
      {result ? (
        <div className="sheet flex w-full max-w-sm flex-col items-center gap-2 p-4 text-center" role="status">
          <p className="font-display text-2xl font-extrabold">🎉 Grille résolue !</p>
          <p>En {duration(result.seconds)}{result.checks ? `, avec ${result.checks} vérification${result.checks > 1 ? 's' : ''} ratée${result.checks > 1 ? 's' : ''}` : ', du premier coup'}.</p>
          <button type="button" className="btn btn-primary" onClick={() => void share()}>Partager mon temps</button>
        </div>
      ) : (
        <>
          <div className="grid w-full max-w-sm gap-2" style={{ gridTemplateColumns: `repeat(${n + 1}, minmax(0, 1fr))` }}>
            {Array.from({ length: n }, (_, i) => (
              <button key={i} type="button" className="key h-12 text-2xl" disabled={!selected} onClick={() => put(i + 1)}>{i + 1}</button>
            ))}
            <button type="button" className="key h-12 text-xl" disabled={!selected} onClick={() => put(0)} aria-label="Effacer la case">⌫</button>
          </div>
          <button type="button" className="btn btn-primary w-full max-w-sm" disabled={!full} onClick={() => void check()}>
            {full ? 'Vérifier ma grille' : 'Remplis toutes les cases'}
          </button>
        </>
      )}
      {message && <p className="text-center font-bold text-pen-dark" role="alert">{message}</p>}
    </div>
  );
}

/** Le casse-tête du jour : trois grilles (facile, moyen, difficile), sans chrono imposé. */
export function PuzzleScreen() {
  const { profileId } = useApp();
  const [data, setData] = useState<PuzzleDay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (profileId === null) return;
    puzzleService.ofDay(profileId).then(setData).catch((e) => setError(e instanceof Error ? e.message : 'Erreur'));
  }, [profileId]);

  const puzzle = data?.puzzles.find((p) => p.kind === open) ?? null;
  return (
    <Screen>
      <TopBar title="Casse-tête du jour" back="/entrainement" />
      {error && <p className="mt-4 font-bold text-redpen" role="alert">{error}</p>}
      {!data && !error && <p className="mt-6 text-ink-soft">Chargement…</p>}
      {data && puzzle && (
        <Play
          key={puzzle.kind}
          day={data.day}
          puzzle={puzzle}
          streak={data.streak}
          onBack={() => setOpen(null)}
          onSolved={(done, streak) => setData({ ...data, streak, puzzles: data.puzzles.map((p) => (p.kind === puzzle.kind ? { ...p, done } : p)) })}
        />
      )}
      {data && !puzzle && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-ink-soft">
            Trois grilles par jour, les mêmes pour tout le monde. Prends ton temps : il n’y a pas de chrono imposé.
            {data.streak > 0 && <> <strong className="text-ink">🔥 Série : {data.streak} jour{data.streak > 1 ? 's' : ''}</strong></>}
          </p>
          {data.puzzles.map((p) => (
            <button key={p.kind} type="button" className="sheet flex items-center gap-3 p-4 text-left transition-transform active:translate-y-1" onClick={() => setOpen(p.kind)}>
              <span className="text-4xl" aria-hidden>{p.box ? '🔢' : '⚖️'}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-display text-lg font-extrabold leading-tight">{p.label}</span>
                <span className="text-sm text-ink-soft">{p.difficulty}{p.done ? ` · ✓ résolu en ${duration(p.done.seconds)}` : ''}</span>
              </span>
              <span className="text-2xl" aria-hidden>{p.done ? '✅' : '›'}</span>
            </button>
          ))}
        </div>
      )}
    </Screen>
  );
}
