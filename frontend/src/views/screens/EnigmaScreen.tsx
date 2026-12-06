import { Link, useParams } from 'react-router-dom';
import type { EnigmaStep } from '../../models/types';
import { useEnigmaVM, type EnigmaVM } from '../../viewmodels/useEnigmaVM';
import { ReadAloud } from '../components/ReadAloud';
import { RiddleStep, StepDots } from '../components/RiddleStep';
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

function Step({ vm, step }: { vm: EnigmaVM; step: EnigmaStep }) {
  const e = vm.enigma!;
  const q = step.question;
  const last = vm.step === e.etapes.length - 1;
  const who = e.aide && step.par === e.aide.metier ? e.aide : e.membre;
  return (
    <div className="flex flex-col gap-4">
      <StepDots total={e.etapes.length} current={vm.step} done={!!vm.result} />
      <RiddleStep
        step={step}
        who={who}
        result={vm.result}
        retry={vm.retry}
        shown={vm.given ?? vm.input.value}
        picked={q.choices && vm.given !== null ? Number(vm.given) : null}
        sending={vm.sending}
        canAnswer={vm.canAnswer}
        onKey={vm.input.press}
        onPick={vm.pick}
        onNext={vm.next}
        nextLabel={last ? '🗝️ Ouvrir le coffret' : 'Étape suivante'}
      />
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
