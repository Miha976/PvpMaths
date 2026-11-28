import { useEffect } from 'react';

interface Props {
  choices: string[];
  onPick: (index: number) => void;
  disabled?: boolean;
  /** Choix de l'enfant (pour l'afficher pendant l'attente ou la correction). */
  picked?: number | null;
  /** Bonne réponse, connue après la correction. */
  correct?: number | null;
}

/** Réponses à choix : grands boutons, touches 1, 2, 3… au clavier. */
export function ChoicePad({ choices, onPick, disabled, picked = null, correct = null }: Props) {
  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= choices.length) {
        e.preventDefault();
        onPick(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choices.length, disabled, onPick]);

  return (
    <div className="flex flex-col gap-3" role="group" aria-label="Choisis ta réponse">
      {choices.map((label, i) => {
        const isCorrect = correct === i;
        const isWrongPick = correct !== null && picked === i && !isCorrect;
        const state = isCorrect
          ? 'border-ok bg-ok-light'
          : isWrongPick
            ? 'border-redpen bg-redpen-light line-through decoration-2'
            : picked === i
              ? 'bg-marker'
              : 'bg-white';
        return (
          <button
            key={i}
            type="button"
            disabled={disabled}
            onClick={() => onPick(i)}
            aria-pressed={picked === i}
            className={`key h-auto min-h-[3.6rem] justify-start gap-3 px-4 py-3 text-left font-display text-xl leading-tight disabled:opacity-100 ${state}`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink text-base" aria-hidden>
              {i + 1}
            </span>
            <span>{label}</span>
            {isCorrect && <span className="ml-auto" aria-label="bonne réponse">✓</span>}
          </button>
        );
      })}
    </div>
  );
}
