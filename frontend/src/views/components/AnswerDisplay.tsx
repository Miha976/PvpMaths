import { formatInput } from '../../models/catalog';

interface Props {
  value: string;
  unit?: string | null;
  state?: 'idle' | 'correct' | 'wrong' | 'sent';
}

/** Zone de réponse : la saisie apparaît en très grand, sur une ligne du cahier. */
export function AnswerDisplay({ value, unit, state = 'idle' }: Props) {
  const color =
    state === 'correct' ? 'text-ok' : state === 'wrong' ? 'text-redpen line-through decoration-4' : 'text-ink';
  return (
    <div
      className="flex min-h-[3.5rem] items-end justify-center gap-3 border-b-4 border-ink/80 px-2 pb-1 sm:min-h-[4.5rem]"
      aria-live="polite"
      aria-label={`Ta réponse : ${value || 'vide'}`}
    >
      <span className={`font-display text-4xl font-bold tabular-nums sm:text-5xl ${color}`}>
        {value ? formatInput(value) : <span className="text-ink-faint/60">?</span>}
      </span>
      {unit && <span className="pb-2 text-lg font-bold text-ink-soft">{unit}</span>}
    </div>
  );
}
