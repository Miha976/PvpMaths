import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DUEL_SKILLS, clampLevel, levelName, levelOptions } from '../../models/catalog';
import { BATEAUX, MENUS } from '../../features';
import type { Challenge, DuelSettings } from '../../models/types';
import { profileService } from '../../services/profileService';
import { useApp } from '../../viewmodels/AppViewModel';
import { useChallengeVM, type ChallengeVM } from '../../viewmodels/useChallengeVM';
import { ROOMY, useMediaQuery, WIDE } from '../../viewmodels/useMediaQuery';
import { AnswerDisplay } from '../components/AnswerDisplay';
import { ChoicePad } from '../components/ChoicePad';
import { Correction } from '../components/Correction';
import { DuelSea } from '../components/DuelSea';
import { Keypad, extraKey } from '../components/Keypad';
import { topicLevels, useSkillTopics } from '../../viewmodels/useSkillTopics';
import { QuestionView } from '../components/QuestionView';
import { ErrorNote, Screen } from '../components/Screen';
import { SeaLayout } from '../components/SeaLayout';
import { useHideTabBar } from '../components/TabBar';
import { TimeBar } from '../components/TimeBar';
import { TopBar } from '../components/TopBar';

/** « Tables de multiplication · Facile · 10 questions » */
export function challengeLabel(s: DuelSettings): string {
  const skill = DUEL_SKILLS.find((d) => d.key === s.skill)?.label ?? s.skill;
  return `${skill} · ${levelName(s.skill, s.level)} · ${s.rounds} questions`;
}

// ---------------------------------------------------------------- lancer
/** Défier un ami : la notion et les réglages, comme pour un duel. */
export function ChallengeNewScreen() {
  const { fid = '' } = useParams<{ fid: string }>();
  const { profileId } = useApp();
  const navigate = useNavigate();
  const [s, setS] = useState({ skill: 'mayotte' as DuelSettings['skill'], level: 2, topic: null as string | null, rounds: 10, roundTime: 20 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => setS({ ...s, [k]: v });
  const topicsOf = useSkillTopics();
  const topics = topicsOf(s.skill);
  const levels = topicLevels(topics, s.topic);

  const launch = async () => {
    if (profileId === null || busy) return;
    setBusy(true);
    try {
      const c = await profileService.createChallenge(profileId, Number(fid), s);
      navigate(`/defi/${c.id}`, { replace: true });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Screen>
      <TopBar title="Lancer un défi" back={`/amis/${fid}`} fromHistory />
      <form
        className="sheet flex flex-col gap-4 p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void launch();
        }}
      >
        <p>
          Ton ami reçoit le défi tout de suite, avec <strong>les mêmes questions</strong>. Il peut te rejoindre
          pendant que tu joues{BATEAUX && ' (vos deux bateaux naviguent côte à côte)'}, ou jouer plus tard contre
          <strong> {BATEAUX ? 'ton bateau fantôme' : 'tes réponses'}</strong>.
        </p>
        <label className="flex flex-col gap-1">
          <span className="font-bold">Notion</span>
          <select className="field" value={s.skill} onChange={(e) => setS({ ...s, skill: e.target.value as DuelSettings['skill'], topic: null })}>
            {DUEL_SKILLS.map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
        </label>
        {topics.length > 0 && <label className="flex flex-col gap-1">
          <span className="font-bold">Sous-thème</span>
          <select
            className="field"
            value={s.topic ?? ''}
            onChange={(e) => {
              const topic = e.target.value || null;
              setS({ ...s, topic, level: clampLevel(s.skill, s.level, topicLevels(topics, topic)) });
            }}
          >
            <option value="">Tous les sous-thèmes</option>
            {topics.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </label>}
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-bold">Difficulté</span>
            <select className="field" value={clampLevel(s.skill, s.level, levels)} onChange={(e) => set('level', Number(e.target.value))}>
              {levelOptions(s.skill, levels).map(([l, name]) => <option key={l} value={l}>{name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-bold">Questions</span>
            <select className="field" value={s.rounds} onChange={(e) => set('rounds', Number(e.target.value))}>
              {[5, 10, 15].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <label className="flex flex-col gap-1">
          <span className="font-bold">Temps par question</span>
          <select className="field" value={s.roundTime} onChange={(e) => set('roundTime', Number(e.target.value))}>
            {[10, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n} secondes</option>)}
          </select>
        </label>
        {error && <p className="font-bold text-redpen" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>⚔️ C’est parti !</button>
      </form>
    </Screen>
  );
}

// ----------------------------------------------------------------- jouer
/** La course d'un défi : la régate du duel, avec le bateau de l'ami (en direct, ou son fantôme s'il a déjà joué). */
export function ChallengeScreen() {
  const { id = '' } = useParams<{ id: string }>();
  // une revanche ouvre un nouveau défi : on repart de zéro
  return <ChallengeRun key={id} cid={Number(id)} />;
}

function ChallengeRun({ cid }: { cid: number }) {
  const vm = useChallengeVM(cid);
  const wide = useMediaQuery(WIDE);
  const roomy = useMediaQuery(ROOMY);
  const atSea = vm.phase !== 'intro' || !!vm.detail?.moi.fini;
  // en mer, pas de menu : on ne quitte pas une course d'un toucher par erreur (le bouton retour reste là)
  useHideTabBar(true);
  const d = vm.detail;

  const header = <TopBar title={d ? <>⚔️ Défi contre {d.ami.avatar} {d.ami.pseudo}</> : 'Défi'} back="/amis" />;
  if (vm.error && !d) {
    return <Screen>{header}<ErrorNote message={vm.error} action={<Link className="btn btn-paper self-start" to="/amis">Mes amis</Link>} /></Screen>;
  }
  if (!d) return <Screen>{header}<p className="text-ink-soft">Chargement…</p></Screen>;

  let panel: ReactNode = null;
  let deck: ReactNode = null;
  if (!atSea) panel = <Intro vm={vm} />;
  else if (vm.phase === 'countdown') panel = <Countdown seconds={Math.ceil(vm.countdownRemaining / 1000)} />;
  else if (vm.phase === 'done') panel = <Result vm={vm} />;
  else if (vm.round) [panel, deck] = roundParts(vm, roomy);

  return (
    <SeaLayout
      wide={wide}
      scene={BATEAUX ? (insets) => <DuelSea sailors={vm.sailors} rounds={d.total} sceneKey={`defi:${d.id}`} insets={insets} /> : undefined}
      header={header}
      toast={vm.error && <ErrorNote message={vm.error} />}
      panel={panel}
      deck={deck}
      layoutKey={`${vm.phase}:${vm.round?.index ?? ''}`}
    />
  );
}

function Intro({ vm }: { vm: ChallengeVM }) {
  const d = vm.detail!;
  const resuming = d.moi.answered > 0;
  return (
    <section className="sheet pop-in flex flex-col gap-3 p-5">
      <h2 className="text-2xl">{d.role === 'from' ? `Ta course contre ${d.ami.pseudo}` : `${d.ami.pseudo} te défie !`}</h2>
      <p className="font-bold">{challengeLabel(d.reglages)} · {d.reglages.roundTime} s par question</p>
      <p>{introText(d)}</p>
      <p className="text-sm text-ink-soft">{BATEAUX && 'Une bonne réponse, une bouée. '}Le plus de bonnes réponses gagne ; à égalité, la rapidité départage.</p>
      <button type="button" className="btn btn-primary" onClick={vm.start} autoFocus>
        {resuming ? `Reprendre (question ${d.moi.answered + 1})` : `${BATEAUX ? '⛵ ' : ''}Je suis prêt !`}
      </button>
    </section>
  );
}

/** Avant de partir : où en est l'ami ? */
function introText(d: Challenge): ReactNode {
  const { ami, adversaire } = d;
  if (adversaire.fini) {
    return BATEAUX
      ? <>{ami.pseudo} a déjà joué : <strong>son bateau fantôme 👻</strong> navigue à côté du tien, à son rythme.</>
      : <>{ami.pseudo} a déjà joué : <strong>à toi de faire mieux</strong> !</>;
  }
  if (adversaire.enDirect) {
    return <>🟢 <strong>{ami.pseudo} joue en ce moment</strong> (question {Math.min(adversaire.answered + 1, d.total)} / {d.total}) ! Lance-toi{BATEAUX ? ' : vos deux bateaux naviguent côte à côte.' : ' !'}</>;
  }
  if (adversaire.answered > 0) {
    return <>{ami.pseudo} a commencé sa course ({adversaire.answered} question{adversaire.answered > 1 ? 's' : ''} sur {d.total}).{BATEAUX && ' Son bateau t’attend là où il s’est arrêté.'}</>;
  }
  return BATEAUX
    ? <>Pars quand tu veux. Si {ami.pseudo} te rejoint pendant ta course, tu verras son bateau arriver ; sinon, il jouera plus tard contre <strong>ton bateau fantôme</strong>.</>
    : <>Commence quand tu veux. {ami.pseudo} peut te rejoindre maintenant, ou jouer plus tard avec les mêmes questions.</>;
}

/** Ma course est finie, pas celle de l'ami. */
function waitingText(d: Challenge): string {
  const { ami, adversaire } = d;
  if (d.statut === 'expire') return `${ami.pseudo} n’a pas fini le défi à temps.`;
  if (adversaire.enDirect) return `🟢 ${ami.pseudo} est en train de jouer (question ${Math.min(adversaire.answered + 1, d.total)} / ${d.total}). Reste là pour voir le résultat !`;
  if (adversaire.answered > 0) return `${ami.pseudo} a joué ${adversaire.answered} question${adversaire.answered > 1 ? 's' : ''} sur ${d.total}. Tu verras qui a gagné quand il aura fini (il a 7 jours).`;
  return `${ami.pseudo} le trouvera dans Mes amis. Tu verras qui a gagné quand il aura joué (il a 7 jours).`;
}

function Countdown({ seconds }: { seconds: number }) {
  return (
    <div className="page-card flex flex-col items-center justify-center gap-2 p-6" aria-live="assertive">
      <p className="text-xl font-bold">Prêt ?</p>
      <p key={seconds} className="pop-in font-display text-[8rem] font-extrabold leading-none">
        <span className="marker">{Math.max(1, seconds)}</span>
      </p>
    </div>
  );
}

function roundParts(vm: ChallengeVM, roomy: boolean): [ReactNode, ReactNode] {
  const round = vm.round!;
  const d = vm.detail!;
  const reveal = vm.phase === 'reveal' ? vm.reveal : null;
  const q = round.question;
  const shown = vm.given ?? vm.input.value;
  const state = reveal ? (reveal.correct ? 'correct' : 'wrong') : vm.given !== null ? 'sent' : 'idle';
  const ghost = vm.here;

  const panel = (
    <>
      <section key={round.index} className="page-card float-in flex flex-col gap-4 p-4 sm:p-6">
        <div className="flex items-center justify-between font-bold">
          <span>Question {round.index + 1} / {round.total}</span>
          {!reveal && <span className="tabular-nums">{Math.ceil(vm.remaining / 1000)} s</span>}
        </div>
        {!reveal && <TimeBar remaining={vm.remaining} total={round.durationMs} />}
        <QuestionView question={q} size={reveal ? 'muted' : roomy ? 'normal' : 'compact'} />
        {!q.choices && <AnswerDisplay value={shown} unit={q.unit} state={state} />}
        {!reveal && vm.ghostAnswered && (
          <p className="text-center text-sm font-bold text-pen-dark" role="status">{BATEAUX ? '⛵' : '⏱️'} {d.ami.pseudo} avait déjà répondu ici…</p>
        )}
        {!reveal && !vm.ghostAnswered && d.adversaire.enDirect && (
          <p className="text-center text-sm font-bold text-ok" role="status">
            🟢 {d.ami.pseudo} joue en même temps que toi{d.adversaire.answered < round.total ? ` (question ${d.adversaire.answered + 1})` : ''}
          </p>
        )}
        {reveal && (
          <>
            <Correction
              correct={reveal.correct}
              expected={reveal.expected}
              unit={reveal.unit}
              explanation={reveal.explanation}
              title={reveal.correct ? `Juste ! +${reveal.gained} points` : vm.given === null || reveal.late ? 'Pas de réponse à temps' : 'Raté !'}
            />
            {ghost && (
              <p className="text-center font-bold text-pen-dark">
                {BATEAUX && '⛵ '}{d.ami.pseudo} {ghost.correct ? `avait trouvé, en ${Math.round(ghost.ms / 100) / 10} s` : 'n’avait pas trouvé'}.
              </p>
            )}
            <button type="button" className="btn btn-primary" onClick={vm.next} autoFocus>
              {reveal.fin ? (BATEAUX ? '🏁 Voir l’arrivée' : '🏁 Voir le résultat') : 'Question suivante'}
            </button>
          </>
        )}
      </section>
      {!BATEAUX && (
        <ul className="page-card grid grid-cols-2 gap-2 p-3" aria-label="Bonnes réponses">
          {vm.sailors.map((s) => (
            <li key={s.id} className="flex min-w-0 items-center gap-2">
              <span className="text-2xl" aria-hidden>{s.avatar}</span>
              <span className="min-w-0 flex-1 truncate font-bold">{s.me ? 'Toi' : s.pseudo}</span>
              <span className="whitespace-nowrap font-display text-lg font-bold tabular-nums">{s.correct} juste{s.correct > 1 ? 's' : ''}</span>
            </li>
          ))}
        </ul>
      )}
      {q.choices && !vm.canAnswer && (
        <ChoicePad
          choices={q.choices}
          onPick={() => undefined}
          disabled
          picked={vm.given !== null ? Number(vm.given) : null}
          correct={reveal ? q.choices.indexOf(reveal.expected) : null}
        />
      )}
    </>
  );
  const deck = vm.canAnswer ? (
    q.choices
      ? <ChoicePad choices={q.choices} onPick={vm.pick} disabled={false} picked={null} correct={null} />
      : <Keypad onKey={vm.input.press} allowComma={q.decimals > 0} extra={extraKey(q)} compact />
  ) : null;
  return [panel, deck];
}

function Result({ vm }: { vm: ChallengeVM }) {
  const d = vm.detail!;
  const navigate = useNavigate();
  const { profileId } = useApp();
  const [error, setError] = useState<string | null>(null);
  const ranking = d.classement;
  const winner = ranking?.find((r) => r.winner);
  const rematch = async () => {
    if (profileId === null) return;
    try {
      const { skill, level, rounds, roundTime, theme } = d.reglages;
      const c = await profileService.createChallenge(profileId, d.ami.id, { skill, level, rounds, roundTime, theme });
      navigate(`/defi/${c.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="sheet pop-in mx-auto flex w-full max-w-xl flex-col gap-4 p-6">
      {ranking ? (
        <>
          <h2 className="text-center text-3xl">
            {winner ? (winner.id === d.ami.id ? <><span className="marker">{winner.pseudo}</span> gagne le défi !</> : <>Tu gagnes le défi{' '}! 🏆</>) : 'Égalité parfaite !'}
          </h2>
          <ol className="flex flex-col gap-2">
            {ranking.map((r) => (
              <li key={r.id} className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 ${r.winner ? 'border-marker bg-marker-soft' : 'border-ink/15 bg-white'}`}>
                <span className="w-8 shrink-0 text-xl">{r.winner ? '🏆' : ''}</span>
                <span className="text-2xl" aria-hidden>{r.avatar}</span>
                <span className="min-w-0 flex-1 truncate font-bold">{r.id === d.ami.id ? r.pseudo : 'Toi'}</span>
                <span className="flex shrink-0 flex-col items-end leading-tight">
                  <span className="whitespace-nowrap font-display text-xl font-bold">{r.correct} juste{r.correct > 1 ? 's' : ''}</span>
                  <span className="whitespace-nowrap text-sm tabular-nums text-ink-soft">{r.score} pts</span>
                </span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <>
          <h2 className="text-center text-2xl">Ta course est finie !</h2>
          <p className="text-center font-display text-xl font-bold">{vm.mine.correct} juste{vm.mine.correct > 1 ? 's' : ''} sur {d.total} · {vm.mine.score} pts</p>
          <p className="text-center" role="status">{waitingText(d)}</p>
        </>
      )}
      {MENUS.erreurs && <p className="text-center text-sm text-ink-soft">Les questions ratées sont dans ton cahier d’erreurs.</p>}
      {error && <p className="text-center font-bold text-redpen" role="alert">{error}</p>}
      <div className="flex flex-col gap-3 sm:flex-row">
        {ranking && <button type="button" className="btn btn-primary flex-1" onClick={() => void rematch()}>🔁 Revanche</button>}
        <Link className="btn btn-paper flex-1" to="/amis">Mes amis</Link>
      </div>
    </section>
  );
}
