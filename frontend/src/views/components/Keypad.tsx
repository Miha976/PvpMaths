import type { Key } from '../../viewmodels/useAnswerInput';

const KEYS: Key[] = ['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', 'back'];

interface Props {
  onKey: (k: Key) => void;
  disabled?: boolean;
  allowComma?: boolean;
  submitLabel?: string;
}

/** Pavé numérique géant, pensé pour des doigts d'enfant. */
export function Keypad({ onKey, disabled, allowComma = true, submitLabel = 'Valider' }: Props) {
  return (
    <div className="flex flex-col gap-2 sm:gap-3">
      <div className="keypad" role="group" aria-label="Pavé numérique">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            className="key"
            disabled={disabled || (k === ',' && !allowComma)}
            onClick={() => onKey(k)}
            aria-label={k === 'back' ? 'Effacer' : k === ',' ? 'Virgule' : k}
          >
            {k === 'back' ? '⌫' : k}
          </button>
        ))}
      </div>
      <button type="button" className="key key-enter text-xl" disabled={disabled} onClick={() => onKey('enter')}>
        {submitLabel}
      </button>
    </div>
  );
}
