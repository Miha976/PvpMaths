import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { FinaleReward, FinaleStep, FriendCard } from '../../models/types';
import { profileService } from '../../services/profileService';
import { useApp } from '../../viewmodels/AppViewModel';
import { useExpeditionVM, type ExpeditionVM } from '../../viewmodels/useExpeditionVM';
import { useFinaleVM, type FinaleVM } from '../../viewmodels/useFinaleVM';
import { ReadAloud } from '../components/ReadAloud';
import { RiddleStep, StepDots } from '../components/RiddleStep';
import { ErrorNote, Screen } from '../components/Screen';
import { Parchment, StoryText } from '../components/StoryText';
import { useHideTabBar } from '../components/TabBar';
import { TopBar } from '../components/TopBar';

/** Les pastilles d'avancement de la finale : le secret du brouillard repris à chaque étape. */
const dotLabels = (etapes: FinaleStep[]) => etapes.map((s) => s.secret || '🏝️');

/** L'arrivée devant l'Île Oubliée : la mer d'huile, la pleine lune, tout l'équipage sur le pont. */
function Arrival({ text, coco, children }: { text: string; coco: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2">
        <StoryText text={text} className="flex-1 text-lg" />
        <ReadAloud text={text} />
      </div>
      {coco && <p className="text-center italic text-ink-soft">🦜 {coco}</p>}
      {children}
    </div>
  );
}

/** L'île dit son nom : le texte de l'arrivée, la récompense et la page du journal écrite par l'équipage. */
function Treasure({ reward, note, gain }: {
  reward: FinaleReward; note?: React.ReactNode; gain?: { xp: number; or: number; trouvee: boolean } | null;
}) {
  const or = gain ? gain.or : reward.or;
  const badge = gain ? gain.trouvee : true;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-center font-display text-3xl font-extrabold">🏝️ {reward.nom.charAt(0).toUpperCase() + reward.nom.slice(1)}</p>
      <div className="flex items-start gap-2">
        <StoryText text={reward.texte} className="flex-1 text-lg" />
        <ReadAloud text={reward.texte} />
      </div>
      <ul className="flex flex-wrap justify-center gap-2 font-bold" aria-label="Récompenses">
        {badge && <li className="tag bg-marker-soft">🏝️ Badge Retrouvailles</li>}
        {or > 0 && <li className="tag bg-marker-soft">+{or} 🪙</li>}
        <li className="tag bg-pen-light text-pen-dark">+{gain?.xp ?? reward.xp} XP</li>
      </ul>
      {note}
      <Parchment title={reward.journal.titre} text={reward.journal.texte}>
        <div className="mt-2 flex justify-end"><ReadAloud text={reward.journal.texte} /></div>
      </Parchment>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link className="btn btn-paper flex-1" to="/journal">📖 Le journal d’Odile</Link>
        <Link className="btn btn-primary flex-1" to="/monde">⛵ Retour en mer</Link>
      </div>
    </div>
  );
}

// ======================================================================== seul
/** L'Île Oubliée, avec son équipage (sans ami connecté). */
export function FinaleScreen() {
  const vm = useFinaleVM();
  useHideTabBar(vm.phase === 'step');
  const f = vm.finale;
  return (
    <Screen>
      <TopBar title={<>🏝️ L’Île Oubliée</>} back="/monde" />
      {vm.error && <ErrorNote message={vm.error} action={<Link className="btn btn-paper self-start" to="/monde">Retour en mer</Link>} />}
      {!f && !vm.error && <p className="text-ink-soft">Le brouillard s’écarte…</p>}
      {f && vm.phase === 'intro' && (
        <Arrival text={f.arrivee} coco={f.coco}>
          <button type="button" className="btn btn-primary" onClick={vm.start} autoFocus>⛵ En avant, tous ensemble !</button>
          <Link className="btn btn-paper" to="/ile-oubliee/ami">🤝 Plutôt y aller avec un ami</Link>
        </Arrival>
      )}
      {f && vm.phase === 'step' && vm.current && <SoloStep vm={vm} />}
      {f && vm.phase === 'treasure' && vm.reward && <Treasure reward={vm.reward} />}
    </Screen>
  );
}

function SoloStep({ vm }: { vm: FinaleVM }) {
  const f = vm.finale!;
  const step = vm.current!;
  const q = step.question;
  return (
    <div className="flex flex-col gap-4">
      <StepDots total={f.etapes.length} current={vm.step} done={!!vm.result} labels={dotLabels(f.etapes)} />
      <RiddleStep
        step={step}
        who={step.membre}
        result={vm.result}
        retry={vm.retry}
        shown={vm.given ?? vm.input.value}
        picked={q.choices && vm.given !== null ? Number(vm.given) : null}
        sending={vm.sending}
        canAnswer={vm.canAnswer}
        onKey={vm.input.press}
        onPick={vm.pick}
        onNext={vm.next}
        nextLabel={vm.step === f.etapes.length - 1 ? '🏝️ Écouter l’île' : 'Étape suivante'}
      />
    </div>
  );
}

// =============================================================== choisir un ami
/** Choisir l'ami avec qui aborder l'Île Oubliée. */
export function FinaleFriendScreen() {
  const { profileId } = useApp();
  const navigate = useNavigate();
  const [amis, setAmis] = useState<FriendCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (profileId === null) return;
    profileService.friends(profileId).then((s) => setAmis(s.amis)).catch((e: Error) => setError(e.message));
  }, [profileId]);

  const go = async (fid: number) => {
    if (profileId === null || busy) return;
    setBusy(true);
    try {
      const x = await profileService.createExpedition(profileId, fid);
      navigate(`/expedition/${x.id}`, { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen>
      <TopBar title="Aborder l’île à deux" back="/ile-oubliee" />
      <p className="text-ink-soft">
        Odile l’a écrit : « Elle s’ouvre quand on arrive ensemble. » Choisis l’ami qui monte à bord. Vous jouerez chacun
        sur votre appareil, à tour de rôle : tu réponds aux étapes 1, 3 et 5, ton ami aux étapes 2, 4 et 6.
        Celui qui attend peut aider !
      </p>
      {error && <ErrorNote message={error} />}
      {amis && amis.length === 0 && (
        <p className="rounded-xl bg-marker-soft px-4 py-3">
          Tu n’as pas encore d’ami dans le jeu. <Link className="font-bold underline" to="/amis">Ajouter un ami</Link>
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {amis?.map((a) => (
          <li key={a.id}>
            <button type="button" className="sheet flex w-full items-center gap-3 p-3 text-left hover:bg-marker-soft disabled:opacity-60" onClick={() => void go(a.id)} disabled={busy}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-white text-3xl" aria-hidden>{a.avatar}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{a.pseudo}</span>
                <span className="text-sm text-ink-soft">Niveau {a.level}</span>
              </span>
              <span className="font-bold text-pen-dark">🤝 Inviter</span>
            </button>
          </li>
        ))}
      </ul>
    </Screen>
  );
}

// ============================================================== l'expédition
/** L'Île Oubliée à deux : chacun son tour, chacun sur son appareil. */
export function ExpeditionScreen() {
  const { id = '0' } = useParams<{ id: string }>();
  const vm = useExpeditionVM(Number(id));
  const navigate = useNavigate();
  useHideTabBar(vm.started && !vm.done);
  const x = vm.x;
  const friend = vm.friend;

  return (
    <Screen>
      <TopBar title={<>🏝️ L’Île Oubliée{friend && <> · avec {friend.avatar} {friend.pseudo}</>}</>} back="/monde" />
      {vm.error && <ErrorNote message={vm.error} action={<Link className="btn btn-paper self-start" to="/monde">Retour en mer</Link>} />}
      {!x && !vm.error && <p className="text-ink-soft">On largue les amarres…</p>}
      {x && !x.aBord && (
        <div className="sheet flex flex-col items-center gap-3 p-5 text-center" role="status">
          <span className="text-5xl" aria-hidden>{friend?.avatar}</span>
          <p className="font-display text-xl font-bold">On attend {friend?.pseudo}…</p>
          <p className="text-ink-soft">
            Dis-lui d’ouvrir le jeu : l’invitation l’attend dans « Moi » et « Mes amis ». Dès qu’il monte à bord, on part !
          </p>
          <button type="button" className="btn btn-paper" onClick={() => void vm.cancel().then(() => navigate('/ile-oubliee'))}>Annuler l’expédition</button>
        </div>
      )}
      {x && x.aBord && !vm.started && (
        <Arrival text={x.finale.arrivee} coco={x.finale.coco}>
          <p className="rounded-xl bg-marker-soft px-4 py-3 text-center font-bold">
            {vm.me?.avatar} {x.role === 'capitaine' ? 'Tu es le capitaine : tu réponds aux étapes 1, 3 et 5.' : 'Tu es le matelot : tu réponds aux étapes 2, 4 et 6.'}
            {' '}{friend?.avatar} {friend?.pseudo} répond aux autres.
          </p>
          <button type="button" className="btn btn-primary" onClick={vm.start} autoFocus>⛵ En avant, ensemble !</button>
        </Arrival>
      )}
      {x && x.aBord && vm.started && !vm.done && vm.step && <DuoStep vm={vm} />}
      {x && vm.done && x.recompense && (
        <Treasure
          reward={x.recompense}
          gain={x.gain}
          note={(
            <>
              <p className="text-center font-bold">{vm.me?.avatar} {friend?.avatar} Vous avez abordé l’île ensemble, {vm.me?.pseudo} et {friend?.pseudo} !</p>
              {x.gain && !x.gain.trouvee && !x.gain.dejaTrouvee && (
                <p className="rounded-xl bg-marker-soft px-4 py-3 text-center text-sm">
                  Tu as vu l’île avec {friend?.pseudo}. Pour qu’elle sorte du brouillard sur ta propre carte (et gagner son badge et son or),
                  il te faut toute la carte d’Odile et les cinq secrets du brouillard.
                </p>
              )}
            </>
          )}
        />
      )}
    </Screen>
  );
}

function DuoStep({ vm }: { vm: ExpeditionVM }) {
  const x = vm.x!;
  const step = vm.step!;
  const q = step.question;
  const turnIsMine = x.tour === x.role;
  const who = vm.answeredBy;
  return (
    <div className="flex flex-col gap-4">
      <StepDots total={vm.total} current={vm.shownIndex} done={!!vm.result} labels={dotLabels(x.finale.etapes)} />
      <p className={`rounded-xl px-4 py-2 text-center font-bold ${vm.result ? 'bg-paper' : turnIsMine ? 'bg-marker-soft' : 'bg-pen-light text-pen-dark'}`} role="status">
        {vm.result
          ? `${who?.avatar ?? ''} ${who?.pseudo ?? ''} a répondu.`
          : turnIsMine
            ? `${vm.me?.avatar} À toi de répondre !`
            : `${vm.friend?.avatar} C’est à ${vm.friend?.pseudo} de répondre. Lisez l’étape ensemble : tu peux l’aider !`}
      </p>
      <RiddleStep
        step={step}
        who={step.membre}
        result={vm.result}
        retry={vm.retry}
        shown={vm.shownAnswer ?? vm.given ?? (vm.canAnswer ? vm.input.value : '')}
        picked={q.choices && (vm.shownAnswer ?? vm.given) !== null ? Number(vm.shownAnswer ?? vm.given) : null}
        sending={vm.sending}
        canAnswer={vm.canAnswer}
        onKey={vm.input.press}
        onPick={vm.pick}
        onNext={vm.next}
        nextLabel={vm.shownIndex === vm.total - 1 ? '🏝️ Écouter l’île' : 'Étape suivante'}
        waiting={<p className="text-center text-ink-soft">⏳ {vm.friend?.pseudo} réfléchit…</p>}
      />
    </div>
  );
}
