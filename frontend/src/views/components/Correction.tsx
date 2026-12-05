import type { Schema } from '../../models/types';
import { BarModel } from './BarModel';

interface Props {
  correct: boolean;
  expected: string;
  unit?: string | null;
  explanation: string[];
  title?: string;
  showSteps?: boolean;
  /** Ce qui s'est sans doute passé, quand le serveur reconnaît l'erreur. */
  diagnostic?: string | null;
  /** Schéma en barres complet, montré avec la méthode. */
  schema?: Schema | null;
  schemaUnit?: string | null;
}

/** Correction au stylo rouge (ou vert) : la bonne réponse et la méthode pas à pas. */
export function Correction({ correct, expected, unit, explanation, title, showSteps = true, diagnostic, schema, schemaUnit }: Props) {
  return (
    <div className="pop-in flex flex-col gap-3" role="status">
      <p className={`font-display text-2xl font-extrabold ${correct ? 'text-ok' : 'text-redpen'}`}>
        {title ?? (correct ? 'Bravo, c’est juste !' : 'Pas tout à fait…')}
      </p>
      {!correct && diagnostic && (
        <p className="flex gap-2 rounded-xl border-2 border-ink bg-marker-soft px-3 py-2 text-base font-bold leading-snug">
          <span aria-hidden>💡</span>
          <span>{diagnostic}</span>
        </p>
      )}
      {!correct && (
        <p className="text-lg">
          La bonne réponse est{' '}
          <span className="marker marker-green font-display text-2xl font-bold">
            {expected}
            {unit ? ` ${unit}` : ''}
          </span>
        </p>
      )}
      {showSteps && explanation.length > 0 && (
        <ol className="flex flex-col gap-1.5 border-l-4 border-redpen/70 pl-4 text-base leading-snug">
          {explanation.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      )}
      {showSteps && !correct && schema && <BarModel schema={schema} unit={schemaUnit ?? null} solved />}
    </div>
  );
}
