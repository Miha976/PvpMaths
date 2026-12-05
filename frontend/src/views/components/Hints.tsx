import type { Question } from '../../models/types';
import { BarModel } from './BarModel';

/** Nombre de coups de pouce d'une question : ses indices, puis son schéma en barres s'il en a un. */
export function hintCount(q: Question | null): number {
  return q ? q.hints.length + (q.schema ? 1 : 0) : 0;
}

/** Le prochain coup de pouce est-il le schéma ? (pour le texte du bouton) */
export function nextIsSchema(q: Question, shown: number): boolean {
  return !!q.schema && shown === q.hints.length;
}

/** Les coups de pouce déjà demandés : les indices en texte, puis le schéma (sans la valeur cherchée). */
export function Hints({ question, shown }: { question: Question; shown: number }) {
  if (shown <= 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {question.hints.slice(0, shown).map((h, i) => (
        <li key={i} className="rounded-xl bg-marker-soft px-4 py-2">💡 {h}</li>
      ))}
      {question.schema && shown > question.hints.length && (
        <li className="rounded-xl border-2 border-dashed border-ink/30 bg-white px-2 pb-3">
          <BarModel schema={question.schema} unit={question.unit} />
        </li>
      )}
    </ul>
  );
}

/** Texte du bouton de coup de pouce. */
/** Le bouton d'indice en une touche, à côté de « Valider » (pont du bateau sur la mer). */
export function HintKey({ question, shown, onClick }: { question: Question; shown: number; onClick: () => void }) {
  const schema = nextIsSchema(question, shown);
  const label = schema ? 'Faire un schéma (moins d’XP)' : 'Un indice (moins d’XP)';
  return (
    <button type="button" className="key key-extra text-2xl" onClick={onClick} aria-label={label} title={label}>
      {schema ? '📊' : '💡'}
    </button>
  );
}

export function HintLabel({ question, shown }: { question: Question; shown: number }) {
  return nextIsSchema(question, shown)
    ? <>📊 Faire un schéma ? <span className="font-normal">(moins d’XP)</span></>
    : <>💡 Un indice ? <span className="font-normal">(moins d’XP)</span></>;
}
