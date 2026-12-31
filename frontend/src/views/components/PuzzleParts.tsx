import { duration, type PuzzleResult } from '../../viewmodels/usePuzzleRun';

/** En haut d'un casse-tête : retour à la liste et temps écoulé. */
export function PuzzleHeader({ elapsed, onBack }: { elapsed: number; onBack: () => void }) {
  return (
    <div className="flex w-full items-center justify-between">
      <button type="button" className="btn btn-paper min-h-0 px-3 py-1 text-sm" onClick={onBack}>← Les casse-têtes</button>
      <span className="font-display text-lg font-bold tabular-nums" aria-live="off">⏱️ {duration(elapsed)}</span>
    </div>
  );
}

/** Le casse-tête est résolu : temps, vérifications ratées, partage. */
export function PuzzleSolved({ result, title, onShare }: { result: PuzzleResult; title: string; onShare: () => void }) {
  return (
    <div className="sheet flex w-full max-w-sm flex-col items-center gap-2 p-4 text-center" role="status">
      <p className="font-display text-2xl font-extrabold">🎉 {title}</p>
      <p>En {duration(result.seconds)}{result.checks ? `, avec ${result.checks} vérification${result.checks > 1 ? 's' : ''} ratée${result.checks > 1 ? 's' : ''}` : ', du premier coup'}.</p>
      <button type="button" className="btn btn-primary" onClick={onShare}>Partager mon temps</button>
    </div>
  );
}
