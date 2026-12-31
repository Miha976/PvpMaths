import { useCallback, useState } from 'react';
import type { GuideStep, Schema } from '../../models/types';
import { Guided } from './Guided';
import { BarModel } from './BarModel';
import { PEDAGOGIE } from '../../features';

/** Hors mode pédagogique, l'explication tient en quelques lignes : les dernières, qui donnent le calcul ou le fait. */
const GAME_LINES = 3;

interface Props {
  correct: boolean;
  expected: string;
  unit?: string | null;
  explanation: string[];
  title?: string;
  showSteps?: boolean;
  /** Réponse fausse : ce qui s'est sans doute passé. Réponse juste écrite autrement : une remarque (« 1 h 30, c'est 90 min »). */
  diagnostic?: string | null;
  /** Schéma en barres complet, montré avec la méthode. */
  schema?: Schema | null;
  schemaUnit?: string | null;
  /** Problème en plusieurs calculs : on propose de le refaire ensemble, étape par étape. */
  guide?: GuideStep[] | null;
}

/** Correction au stylo rouge (ou vert) : la bonne réponse et la méthode pas à pas. */
export function Correction({ correct, expected, unit, explanation: lines, title, showSteps = true, diagnostic: note, schema: bars, schemaUnit, guide: steps }: Props) {
  const guide = PEDAGOGIE ? steps : null;
  const schema = PEDAGOGIE ? bars : null;
  // la remarque sur une réponse juste écrite autrement reste ; l'explication d'une erreur est pédagogique
  const diagnostic = PEDAGOGIE || correct ? note : null;
  const explanation = PEDAGOGIE ? lines : lines.slice(-GAME_LINES);
  // offer : on propose de le faire ensemble ; guiding : étape par étape ; done : correction complète
  const [mode, setMode] = useState<'offer' | 'guiding' | 'done'>(!correct && guide && showSteps ? 'offer' : 'done');
  const [guided, setGuided] = useState(false);
  const finishGuide = useCallback(() => {
    setGuided(true);
    setMode('done');
  }, []);
  return (
    <div className="pop-in flex flex-col gap-3" role="status">
      <p className={`font-display text-2xl font-extrabold ${correct ? 'text-ok' : 'text-redpen'}`}>
        {title ?? (correct ? 'Bravo, c’est juste !' : 'Pas tout à fait…')}
      </p>
      {diagnostic && (
        <p className={`flex gap-2 rounded-xl  px-3 py-2 text-base font-bold leading-snug ${correct ? 'bg-ok/10' : 'bg-marker-soft'}`}>
          <span aria-hidden>{correct ? '✅' : '💡'}</span>
          <span>{diagnostic}</span>
        </p>
      )}
      {mode === 'offer' && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" className="btn btn-marker flex-1" onClick={() => setMode('guiding')}>
            🤝 On le fait ensemble ?
          </button>
          <button type="button" className="btn btn-paper flex-1 text-base" onClick={() => setMode('done')}>
            Voir la correction
          </button>
        </div>
      )}
      {mode !== 'done' && guide && mode === 'guiding' && <Guided steps={guide} onDone={finishGuide} />}
      {guided && <p className="font-bold text-ok">🤝 Bravo, tu as refait tout le problème ! Voici le résumé.</p>}
      {mode === 'done' && !correct && (
        <p className="text-lg">
          La bonne réponse est{' '}
          <span className="marker marker-green whitespace-nowrap font-display text-2xl font-bold">
            {expected}
            {unit ? ` ${unit}` : ''}
          </span>
        </p>
      )}
      {mode === 'done' && showSteps && explanation.length > 0 && (
        <ol className="flex flex-col gap-1.5 border-l-4 border-redpen/70 pl-4 text-base leading-snug">
          {explanation.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      )}
      {mode === 'done' && showSteps && !correct && schema && <BarModel schema={schema} unit={schemaUnit ?? null} solved />}
    </div>
  );
}
