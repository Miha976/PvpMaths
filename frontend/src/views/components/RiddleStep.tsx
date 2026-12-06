import type { ReactNode } from 'react';
import type { CrewMemberInfo, EnigmaResult, EnigmaStep } from '../../models/types';
import type { Key } from '../../viewmodels/useAnswerInput';
import { AnswerDisplay } from './AnswerDisplay';
import { ChoicePad } from './ChoicePad';
import { Correction } from './Correction';
import { Keypad } from './Keypad';
import { QuestionView } from './QuestionView';
import { ReadAloud } from './ReadAloud';
import { StoryText } from './StoryText';

/** Ce que dit un membre d'équipage, dans une bulle (bouteilles à la mer, Île Oubliée). */
export function Bubble({ membre, text, children }: { membre: CrewMemberInfo; text: string; children?: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white text-3xl" aria-hidden>{membre.icone}</span>
      <div className="sheet min-w-0 flex-1 p-3 sm:p-4">
        <p className="mb-1 flex items-center justify-between gap-2 text-sm font-bold text-pen-dark">
          {membre.nom}
          <ReadAloud text={text} />
        </p>
        <StoryText text={text} />
        {children}
      </div>
    </div>
  );
}

/** Le tableau d'une étape (horaires, mesures…). */
export function RiddleTable({ t }: { t: NonNullable<EnigmaStep['tableau']> }) {
  // un tableau large tient mal sur un téléphone : on le lit alors de haut en bas
  if (t.lignes.length === 1 && t.entetes.length > 4) {
    return (
      <table className="mt-3 border-collapse text-sm sm:text-base">
        {t.titre && <caption className="mb-1 text-left font-bold">{t.titre}</caption>}
        <tbody>
          {t.entetes.map((h, i) => (
            <tr key={i}>
              <th scope="row" className="border-2 border-ink/30 bg-pen-light px-3 py-1 text-left">{h}</th>
              <td className="whitespace-nowrap border-2 border-ink/30 bg-white px-3 py-1 text-center font-bold">{t.lignes[0][i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full border-collapse text-center text-sm sm:text-base">
        {t.titre && <caption className="mb-1 text-left font-bold">{t.titre}</caption>}
        <thead>
          <tr>{t.entetes.map((h, i) => <th key={i} className="border-2 border-ink/30 bg-pen-light px-2 py-1">{h}</th>)}</tr>
        </thead>
        <tbody>
          {t.lignes.map((row, i) => (
            <tr key={i}>{row.map((c, j) => <td key={j} className="whitespace-nowrap border-2 border-ink/30 bg-white px-2 py-1 font-bold">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Les pastilles d'avancement : faites (vert), en cours (jaune), à venir. */
export function StepDots({ total, current, done, labels }: { total: number; current: number; done: boolean; labels?: string[] }) {
  return (
    <ol className="flex items-center justify-center gap-2" aria-label={`Étape ${current + 1} sur ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <li
          key={i}
          className={`flex items-center justify-center rounded-full border-2 border-ink text-sm ${labels ? 'h-8 w-11' : 'h-3 w-10'} ${i < current || (i === current && done) ? 'bg-ok' : i === current ? 'bg-marker' : 'bg-white'}`}
          aria-hidden
        >
          {labels?.[i] ?? ''}
        </li>
      ))}
    </ol>
  );
}

interface Props {
  step: EnigmaStep;
  who: CrewMemberInfo;
  /** Correction de l'étape (juste, ou donnée après deux essais). */
  result: EnigmaResult | null;
  /** Premier essai raté : la piste, et la réponse qui était fausse. */
  retry: (EnigmaResult & { given: string | null }) | null;
  /** Réponse affichée (envoyée, ou en cours de saisie). */
  shown: string;
  /** Choix cliqué, pour une question à choix. */
  picked: number | null;
  sending: boolean;
  /** Peut-on répondre (sinon : pas de pavé, par exemple quand c'est le tour de l'ami) ? */
  canAnswer: boolean;
  onKey: (k: Key) => void;
  onPick: (i: number) => void;
  onNext: () => void;
  nextLabel: string;
  /** Message à la place du pavé quand on ne peut pas répondre (le tour de l'ami…). */
  waiting?: ReactNode;
}

/** Une étape d'énigme : l'explication du membre d'équipage, la question, la piste ou la correction, le pavé. */
export function RiddleStep({ step, who, result: r, retry, shown, picked, sending, canAnswer, onKey, onPick, onNext, nextLabel, waiting }: Props) {
  const q = step.question;
  const state = r ? (r.correct ? 'correct' : 'wrong') : sending ? 'sent' : 'idle';
  const correctIndex = r && q.choices ? q.choices.indexOf(r.expected!) : null;
  return (
    <>
      <Bubble membre={who} text={step.culture}>{step.tableau && <RiddleTable t={step.tableau} />}</Bubble>

      <section className="page-card flex flex-col gap-4 p-4 sm:p-6">
        <QuestionView question={q} size={r ? 'muted' : 'normal'} />
        {!q.choices && <AnswerDisplay value={shown} unit={q.unit} state={state} />}
        {retry && !r && (
          <div className="rounded-xl bg-marker-soft px-3 py-2" role="status">
            <p className="font-bold">
              {retry.diagnostic ?? `${q.choices ? `« ${q.choices[Number(retry.given)]} »` : retry.given} : ce n’est pas ça.`}
            </p>
            {retry.hint && <p>💡 {retry.hint}</p>}
            <p className="text-sm text-ink-soft">Essaie encore !</p>
          </div>
        )}
        {r && (
          <>
            <Correction
              correct={r.correct}
              expected={r.expected!}
              unit={r.unit}
              explanation={r.explanation ?? []}
              diagnostic={r.diagnostic}
              title={r.correct ? 'Bien vu !' : 'On regarde ensemble :'}
            />
            <button type="button" className="btn btn-primary" onClick={onNext} autoFocus>{nextLabel}</button>
          </>
        )}
      </section>

      {!r && !canAnswer && waiting}
      {q.choices ? (
        (canAnswer || r) && <ChoicePad choices={q.choices} onPick={onPick} disabled={!canAnswer} picked={picked} correct={correctIndex} />
      ) : canAnswer ? (
        <Keypad onKey={onKey} allowComma />
      ) : null}
    </>
  );
}
