import { useEffect, useState } from 'react';

interface Props {
  /** Les éléments, dans l'ordre affiché (mélangé par le serveur). */
  items: string[];
  /** La réponse : les positions affichées (1 à 9), dans l'ordre choisi, écrites à la suite (« 3142 »). */
  onSubmit: (answer: string) => void;
  disabled?: boolean;
  /** Bon ordre, connu après la correction (« A → B → C ») : chaque élément montre alors sa bonne place. */
  expected?: string | null;
  /** Réponse déjà donnée (« 3142 »), pour la montrer pendant l'attente ou la correction. */
  given?: string | null;
}

/**
 * « Remettre dans l'ordre » : on touche les éléments dans l'ordre voulu, ils se numérotent ; on retouche un élément
 * pour l'enlever. Au clavier : les touches 1, 2, 3…, Retour arrière, Entrée.
 * C'est le premier format interactif : les suivants (grilles…) suivront le même principe (réponse = une chaîne courte).
 */
export function OrderPad({ items, onSubmit, disabled, expected = null, given = null }: Props) {
  const fromGiven = () => (given ? [...given].map((d) => Number(d) - 1).filter((i) => i >= 0 && i < items.length) : []);
  const [picked, setPicked] = useState<number[]>(fromGiven);
  const key = items.join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setPicked(fromGiven()), [key, given]);

  const complete = picked.length === items.length;
  const toggle = (i: number) => {
    if (disabled) return;
    setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  };
  const submit = () => {
    if (!disabled && complete) onSubmit(picked.map((i) => i + 1).join(''));
  };

  useEffect(() => {
    if (disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= items.length) {
        e.preventDefault();
        toggle(n - 1);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setPicked((p) => p.slice(0, -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // après la correction : la bonne place de chaque élément
  const rightOrder = expected ? expected.split(' → ') : null;
  const longest = Math.max(...items.map((t) => t.length));
  const size = longest > 32 ? 'text-base' : longest > 18 ? 'text-lg' : 'text-xl';

  return (
    <div className="flex flex-col gap-3" role="group" aria-label="Touche les réponses dans l’ordre">
      <ol className="flex flex-col gap-2">
        {items.map((label, i) => {
          const rank = picked.indexOf(i);
          const right = rightOrder ? rightOrder.indexOf(label) : -1;
          const ok = rightOrder && rank === right;
          const state = !rightOrder ? (rank >= 0 ? 'bg-marker' : 'bg-pen-light')
            : ok ? 'border-ok bg-ok-light' : 'border-redpen bg-redpen-light';
          return (
            <li key={i}>
              <button
                type="button"
                className={`key key-choice w-full justify-start gap-3 px-4 py-3 text-left font-display ${size} leading-tight disabled:opacity-100 ${state}`}
                disabled={disabled}
                aria-pressed={rank >= 0}
                onClick={() => toggle(i)}
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base ${rank >= 0 ? 'bg-pen text-white' : 'border-2 border-dashed border-ink-faint text-transparent'}`} aria-hidden>
                  {rank >= 0 ? rank + 1 : '·'}
                </span>
                <span className="min-w-0 flex-1 break-words">{label}</span>
                {rightOrder && right >= 0 && <span className="shrink-0 text-sm font-bold text-ink-soft">{ok ? '✓' : `→ ${right + 1}`}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {!disabled && (
        <div className="grid grid-cols-[auto_1fr] gap-2">
          <button type="button" className="btn btn-paper" disabled={!picked.length} onClick={() => setPicked([])}>Effacer</button>
          <button type="button" className="btn btn-primary" disabled={!complete} onClick={submit}>
            {complete ? 'Valider' : `Encore ${items.length - picked.length}`}
          </button>
        </div>
      )}
    </div>
  );
}
