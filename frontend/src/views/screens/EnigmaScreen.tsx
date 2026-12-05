import { Link, useParams } from 'react-router-dom';
import type { CrewMemberInfo, EnigmaStep } from '../../models/types';
import { useEnigmaVM, type EnigmaVM } from '../../viewmodels/useEnigmaVM';
import { AnswerDisplay } from '../components/AnswerDisplay';
import { ChoicePad } from '../components/ChoicePad';
import { Correction } from '../components/Correction';
import { Keypad } from '../components/Keypad';
import { QuestionView } from '../components/QuestionView';
import { ReadAloud } from '../components/ReadAloud';
import { ErrorNote, Screen } from '../components/Screen';
import { Parchment, StoryText } from '../components/StoryText';
import { useHideTabBar } from '../components/TabBar';
import { TopBar } from '../components/TopBar';

/** Une bouteille à la mer : le message d'Odile Brouillon, que le membre d'équipage aide à déchiffrer. */
export function EnigmaScreen() {
  const { id = '' } = useParams<{ id: string }>();
  const vm = useEnigmaVM(id);
  useHideTabBar(vm.phase === 'step');
  const e = vm.enigma;

  return (
    <Screen>
      <TopBar title={e ? <>{e.icone} {e.titre}</> : 'Bouteille à la mer'} back="/monde" />
      {vm.error && <ErrorNote message={vm.error} action={<Link className="btn btn-paper self-start" to="/monde">Retour en mer</Link>} />}
      {!e && !vm.error && <p className="text-ink-soft">On débouche la bouteille…</p>}
      {e && vm.phase === 'intro' && <Intro vm={vm} />}
      {e && vm.phase === 'step' && vm.current && <Step vm={vm} step={vm.current} />}
      {e && vm.phase === 'treasure' && <Treasure vm={vm} />}
    </Screen>
  );
}

/** Ce que dit le membre d'équipage, dans une bulle. */
function Bubble({ membre, text, children }: { membre: CrewMemberInfo; text: string; children?: React.ReactNode }) {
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

/** « Gwen, la matelote » → « Gwen ». */
const short = (nom: string) => nom.split(',')[0];

/** Qui lit la bouteille : un membre d'équipage, ou deux pour une bouteille à deux bouchons. */
function readers(e: NonNullable<EnigmaVM['enigma']>) {
  return e.aide ? `${short(e.membre.nom)} et ${short(e.aide.nom)}` : short(e.membre.nom);
}

function Intro({ vm }: { vm: EnigmaVM }) {
  const e = vm.enigma!;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2">
        <StoryText text={e.decouverte} className="flex-1 text-lg" />
        <ReadAloud text={e.decouverte} />
      </div>
      <Parchment text={e.message}>
        <p className="mt-2 text-right text-sm">— Capitaine Odile Brouillon</p>
      </Parchment>
      {e.coco && <p className="text-center italic text-ink-soft">🦜 {e.coco}</p>}
      <button type="button" className="btn btn-primary" onClick={vm.start} autoFocus>
        {e.membre.icone}{e.aide?.icone} {readers(e)}, {e.aide ? 'aidez' : 'aide'}-moi à comprendre !
      </button>
    </div>
  );
}

function Table({ t }: { t: NonNullable<EnigmaStep['tableau']> }) {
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

function Step({ vm, step }: { vm: EnigmaVM; step: EnigmaStep }) {
  const e = vm.enigma!;
  const q = step.question;
  const r = vm.result;
  const shown = vm.given ?? vm.input.value;
  const state = r ? (r.correct ? 'correct' : 'wrong') : vm.sending ? 'sent' : 'idle';
  const picked = q.choices && vm.given !== null ? Number(vm.given) : null;
  const correctIndex = r && q.choices ? q.choices.indexOf(r.expected!) : null;
  const last = vm.step === e.etapes.length - 1;
  const who = e.aide && step.par === e.aide.metier ? e.aide : e.membre;

  return (
    <div className="flex flex-col gap-4">
      <ol className="flex items-center justify-center gap-2" aria-label={`Étape ${vm.step + 1} sur ${e.etapes.length}`}>
        {e.etapes.map((s, i) => (
          <li key={s.id} className={`h-3 w-10 rounded-full border-2 border-ink ${i < vm.step || (i === vm.step && r) ? 'bg-ok' : i === vm.step ? 'bg-marker' : 'bg-white'}`} />
        ))}
      </ol>
      <Bubble membre={who} text={step.culture}>{step.tableau && <Table t={step.tableau} />}</Bubble>

      <section className="page-card flex flex-col gap-4 p-4 sm:p-6">
        <QuestionView question={q} size={r ? 'muted' : 'normal'} />
        {!q.choices && <AnswerDisplay value={shown} unit={q.unit} state={state} />}
        {vm.retry && !r && (
          <div className="rounded-xl bg-marker-soft px-3 py-2" role="status">
            <p className="font-bold">
              {vm.retry.diagnostic ?? `${q.choices ? `« ${q.choices[Number(vm.retry.given)]} »` : vm.retry.given} : ce n’est pas ça.`}
            </p>
            {vm.retry.hint && <p>💡 {vm.retry.hint}</p>}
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
            <button type="button" className="btn btn-primary" onClick={vm.next} autoFocus>
              {last ? '🗝️ Ouvrir le coffret' : 'Étape suivante'}
            </button>
          </>
        )}
      </section>

      {q.choices ? (
        <ChoicePad choices={q.choices} onPick={vm.pick} disabled={!vm.canAnswer} picked={picked} correct={correctIndex} />
      ) : vm.canAnswer ? (
        <Keypad onKey={vm.input.press} allowComma />
      ) : null}
    </div>
  );
}

function Treasure({ vm }: { vm: EnigmaVM }) {
  const e = vm.enigma!;
  const reward = vm.reward;
  return (
    <div className="flex flex-col gap-4">
      {reward && <StoryText text={reward.texte} className="text-lg" />}
      <ul className="flex flex-wrap justify-center gap-2 font-bold" aria-label="Récompenses">
        {reward?.secret ? (
          <li className="tag bg-marker-soft">{reward.secret.icone} Secret du brouillard{vm.secrets && <> {vm.secrets.trouves} / {vm.secrets.total}</>}</li>
        ) : (
          vm.fragments && <li className="tag bg-marker-soft">🗺️ Morceau de carte {vm.fragments.trouves} / {vm.fragments.total}</li>
        )}
        {reward && reward.or > 0 && <li className="tag bg-marker-soft">+{reward.or} 🪙</li>}
        {reward && <li className="tag bg-pen-light text-pen-dark">+{reward.xp} XP</li>}
      </ul>
      {reward && (
        <Parchment title={reward.journal.titre} text={reward.journal.texte}>
          <div className="mt-2 flex justify-end"><ReadAloud text={reward.journal.texte} /></div>
        </Parchment>
      )}
      {reward?.secret && <p className="text-center font-bold">{reward.secret.icone} Nouveau secret : {reward.secret.nom}. Il servira pour aborder l’Île Oubliée.</p>}
      <p className="text-center text-ink-soft">
        {e.membre.icone}{e.aide?.icone} {readers(e)} {e.aide ? 'rangent' : 'range'} la page dans le journal du bord.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link className="btn btn-paper flex-1" to="/journal">📖 Le journal d’Odile</Link>
        <Link className="btn btn-primary flex-1" to="/monde">⛵ Retour en mer</Link>
      </div>
    </div>
  );
}
