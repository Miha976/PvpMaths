import type { ReactNode } from 'react';
import type { Question } from '../../models/types';
import type { ExtraKey, Key } from '../../viewmodels/useAnswerInput';

const DIGITS: Key[] = ['7', '8', '9', '4', '5', '6', '1', '2', '3'];

interface Props {
  onKey: (k: Key) => void;
  disabled?: boolean;
  allowComma?: boolean;
  /** Touche en plus : « / » (fraction) ou « h » (durée). */
  extra?: ExtraKey | null;
  submitLabel?: string;
  /** Pont du bateau sur téléphone : 3 rangées de 4 touches, pour laisser de la place à la question et à la mer. */
  compact?: boolean;
  /** En compact : une touche de plus à côté de « Valider » (l'indice). */
  side?: ReactNode;
}

const NEGATIVE_SKILLS = ['relatifs', 'equations', 'litteral', 'puissances'];

/** La touche en plus qui a du sens pour cette question. */
export function extraKey(q: Question | null): ExtraKey | null {
  if (!q || q.choices || q.visual?.kind === 'droite') return null;
  if (q.skill === 'fractions' && !q.unit) return '/'; // une fraction, pas un nombre de cases
  if (q.unit === 'min') return 'h';
  if (NEGATIVE_SKILLS.includes(q.skill)) return '±'; // la réponse peut être négative
  return null;
}

const LABELS: Record<string, string> = { back: 'Effacer', ',': 'Virgule', '/': 'Barre de fraction', h: 'heures', '±': 'Changer le signe' };

/** Pavé numérique géant, pensé pour des doigts d'enfant. */
export function Keypad({ onKey, disabled, allowComma = true, extra = null, submitLabel = 'Valider', compact = false, side = null }: Props) {
  // dernière rangée : la touche en plus prend la place de la virgule si elle ne sert pas, sinon on l'ajoute
  const last: Key[] = extra ? (allowComma ? [extra, ',', '0', 'back'] : [extra, '0', 'back']) : [',', '0', 'back'];
  const key = (k: Key) => (
    <button
      key={k}
      type="button"
      className={`key ${k === '/' || k === 'h' || k === '±' ? 'key-extra' : ''}`}
      disabled={disabled || (k === ',' && !allowComma)}
      onClick={() => onKey(k)}
      aria-label={LABELS[k] ?? k}
    >
      {k === 'back' ? '⌫' : k}
    </button>
  );
  const enter = (
    <button type="button" className="key key-enter text-xl" disabled={disabled} onClick={() => onKey('enter')}>
      {submitLabel}
    </button>
  );
  if (compact) {
    // 7 8 9 ⌫ / 4 5 6 , / 1 2 3 0 ; la touche en plus prend la place de la virgule, ou va à côté de Valider
    const second: Key = allowComma || !extra ? ',' : extra;
    const spare = extra && second !== extra ? extra : null;
    const grid: Key[] = ['7', '8', '9', 'back', '4', '5', '6', second, '1', '2', '3', '0'];
    return (
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Pavé numérique">{grid.map(key)}</div>
        {spare || side ? (
          <div className="grid grid-cols-4 gap-2">
            {spare && key(spare)}
            {side}
            <div className={`grid ${spare && side ? 'col-span-2' : 'col-span-3'}`}>{enter}</div>
          </div>
        ) : enter}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 sm:gap-3">
      <div className="flex flex-col gap-2 sm:gap-3" role="group" aria-label="Pavé numérique">
        <div className="keypad">{DIGITS.map(key)}</div>
        <div className="keypad" style={{ gridTemplateColumns: `repeat(${last.length}, minmax(0, 1fr))` }}>{last.map(key)}</div>
      </div>
      {enter}
    </div>
  );
}
