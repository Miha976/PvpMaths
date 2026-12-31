import { useEffect, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MAYOTTE, MAYOTTE_LABEL, REAL_LIFE, REAL_LIFE_LABEL, SKILL_LABELS, levelName } from '../../models/catalog';
import { AVENTURE, BATEAUX, MATHS, PEDAGOGIE } from '../../features';
import type { PracticeMode, ReviewInfo, SessionSummary, SkillKey } from '../../models/types';
import { WeekStrip } from '../components/DailyCard';
import { sfx } from '../../services/sfx';
import { usePracticeVM, type PracticeVM } from '../../viewmodels/usePracticeVM';
import { AnswerDisplay } from '../components/AnswerDisplay';
import { ChoicePad } from '../components/ChoicePad';
import { OrderPad } from '../components/OrderPad';
import { Correction } from '../components/Correction';
import { ReviewNote } from '../components/ReviewNote';
import { extraKey, Keypad } from '../components/Keypad';
import { QuestionView } from '../components/QuestionView';
import { ErrorNote } from '../components/Screen';
import { SeaLayout } from '../components/SeaLayout';
import { SeaRace } from '../components/SeaRace';
import { ROOMY, useMediaQuery, WIDE } from '../../viewmodels/useMediaQuery';
import { usePracticeSea } from '../../viewmodels/usePracticeSea';
import { TimeBar } from '../components/TimeBar';
import { TopBar } from '../components/TopBar';
import { HintKey, HintLabel, Hints } from '../components/Hints';
import { NumberLine } from '../components/NumberLine';

const TITLES: Record<PracticeMode, string> = {
  training: 'Entraînement',
  chrono: 'Défi chrono',
  review: 'Cahier d’erreurs',
  daily: 'Défi du jour',
  epave: 'Une épave',
  carnet: 'Carnet de bord',
  placement: 'Test de niveau',
};

export function PracticeScreen() {
  const { mode = 'training', skill } = useParams<{ mode: PracticeMode; skill?: string }>();
  const vm = usePracticeVM(mode as PracticeMode, skill);
  const sea = usePracticeSea(vm, skill);
  const wide = useMediaQuery(WIDE);
  const roomy = useMediaQuery(ROOMY);
  const skillLabel = skill === MAYOTTE ? MAYOTTE_LABEL : skill === REAL_LIFE ? REAL_LIFE_LABEL : skill && skill !== 'auto' ? SKILL_LABELS[skill as SkillKey]?.label : null;
  const answering = (vm.phase === 'question' || vm.phase === 'feedback') && !!vm.question;
  const chrono = vm.mode === 'chrono' && !!vm.durationMs;
  // chrono : la nuit tombe avec le temps qui passe (et seulement avec lui)
  const pressure = chrono && vm.phase !== 'done'
    ? 1 - (vm.remainingMs || (vm.phase === 'loading' ? vm.durationMs! : 0)) / vm.durationMs!
    : null;

  const header = (
    <>
      <TopBar
        title={skillLabel ?? TITLES[vm.mode]}
        back={vm.mode === 'carnet' ? `/monde?ile=${skill?.split(':')[1] ?? ''}` : vm.mode === 'epave' ? '/monde' : vm.mode === 'daily' || vm.mode === 'placement' ? '/' : MATHS ? '/entrainement' : '/themes'}
        fromHistory={vm.mode !== 'carnet' && vm.mode !== 'epave'}
        onBack={() => void vm.quit()}
        right={<ProgressInfo vm={vm} />}
      />
      {chrono && vm.phase !== 'done' && (
        <div className="pb-2">
          <TimeBar remaining={vm.remainingMs || (vm.phase === 'loading' ? vm.durationMs! : 0)} total={vm.durationMs!} />
        </div>
      )}
    </>
  );
  const toast = vm.phase === 'feedback' && vm.result?.correct === false && sea?.race.phase === 'relance' && sea.rival && (
    <p key={vm.question?.id} className="lake-announce pop-in tone-bad" role="status">
      {sea.rival.icone} {sea.rival.nom} te rattrape… ce n’est pas grave, on continue !
    </p>
  );

  let panel: ReactNode = null;
  let deck: ReactNode = null;
  if (vm.phase === 'error') {
    panel = <ErrorNote message={vm.error ?? 'Erreur'} action={<Link to="/" className="btn btn-paper self-start">Retour à l’accueil</Link>} />;
  } else if (vm.phase === 'loading') {
    panel = <p className="page-card p-5 text-center text-ink-soft">Je prépare ta question…</p>;
  } else if (vm.phase === 'done') {
    panel = <Summary vm={vm} />;
  } else if (answering) {
    [panel, deck] = boardParts(vm, roomy);
  }

  return (
    <SeaLayout
      wide={wide}
      scene={BATEAUX ? (insets) => sea && (
        <SeaRace
          race={sea.race}
          island={sea.island}
          rival={sea.rival}
          sceneKey={sea.sceneKey}
          label={sea.label}
          insets={insets}
          pressure={pressure}
        />
      ) : undefined}
      header={header}
      toast={toast}
      panel={panel}
      deck={deck}
      layoutKey={`${vm.phase}:${vm.question?.id ?? ''}`}
    />
  );
}

function ProgressInfo({ vm }: { vm: PracticeVM }) {
  if (vm.mode === 'chrono') {
    return (
      <span className="font-display text-2xl font-bold tabular-nums" aria-label="Score">
        {vm.stats.correct} pt{vm.stats.correct > 1 ? 's' : ''}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-3 font-bold">
      {vm.stats.streak >= 3 && <span className="tag bg-marker-soft text-ink">🔥 {vm.stats.streak}</span>}
      {vm.total ? <span className="tabular-nums">{Math.min(vm.index, vm.total)} / {vm.total}</span> : null}
    </span>
  );
}

/** La question (une page qui flotte) et le pont (pavé, choix, bouton suivant). */
function boardParts(vm: PracticeVM, roomy: boolean): [ReactNode, ReactNode] {
  const q = vm.question!;
  const r = vm.result;
  const answering = vm.phase === 'question';
  const state = r ? (r.correct ? 'correct' : 'wrong') : 'idle';

  const panel = (
    <>
      <section key={q.id} className="page-card float-in flex flex-col gap-3 p-3 sm:gap-5 sm:p-6 [@media(max-height:760px)]:gap-3 [@media(max-height:760px)]:p-4" aria-live="polite">
        <QuestionView question={q} size={answering ? (roomy ? 'normal' : 'compact') : 'muted'} />
        {q.visual?.kind === 'droite' ? (
          <NumberLine key={q.id} visual={q.visual} onSubmit={(v) => void vm.submit(v)} disabled={!answering} answer={r?.value} />
        ) : !q.choices && !q.order && <AnswerDisplay value={vm.input.value} unit={q.unit} state={state} />}

        {PEDAGOGIE && answering && <Hints question={q} shown={vm.hintsShown} />}

        {r && (
          <>
            {PEDAGOGIE && (r.leveledUp || r.leveledDown || r.starGained) && (
              <p className={`pop-in rounded-xl px-4 py-2 font-bold ${r.leveledDown ? 'bg-pen-light text-pen-dark' : 'bg-marker'}`}>
                {r.starGained && '⭐ Nouvelle étoile ! '}
                {r.leveledUp && 'Tu passes au niveau supérieur.'}
                {r.leveledDown && 'On revient un peu en arrière pour bien consolider.'}
              </p>
            )}
            {r.review && vm.mode !== 'epave' && <ReviewNote review={r.review} />}
            <Correction
              correct={r.correct}
              expected={r.expected}
              unit={r.unit}
              explanation={r.explanation}
              diagnostic={r.diagnostic}
              schema={r.schema} schemaUnit={q.unit} guide={r.guide}
              title={r.late ? 'Temps écoulé\u00a0!' : undefined}
              showSteps={vm.mode !== 'chrono' || !r.correct}
            />
          </>
        )}
      </section>
      {/* les choix restent visibles après la réponse : on y voit la bonne */}
      {q.choices && !answering && (
        <ChoicePad choices={q.choices} onPick={vm.pick} disabled picked={vm.picked} correct={vm.correctIndex} />
      )}
      {q.order && !answering && (
        <OrderPad items={q.order} onSubmit={() => undefined} disabled given={vm.picked != null ? String(vm.picked) : null} expected={vm.result?.expected ?? null} />
      )}
    </>
  );

  const deck = answering ? (
    <div className="flex flex-col gap-2">
      {q.choices && <ChoicePad choices={q.choices} onPick={vm.pick} disabled={false} picked={vm.picked} correct={vm.correctIndex} />}
      {q.order && <OrderPad items={q.order} onSubmit={(a) => void vm.submit(a)} />}
      {!q.choices && !q.order && q.visual?.kind !== 'droite' && (
        <Keypad
          onKey={vm.input.press} allowComma={q.decimals > 0} extra={extraKey(q)} compact
          side={vm.canShowHint && <HintKey question={q} shown={vm.hintsShown} onClick={vm.showHint} />}
        />
      )}
      {vm.canShowHint && (q.choices || q.order || q.visual?.kind === 'droite') && (
        <button type="button" className="btn btn-ghost min-h-0 self-center py-1 text-base text-white" onClick={vm.showHint}>
          <HintLabel question={q} shown={vm.hintsShown} />
        </button>
      )}
    </div>
  ) : vm.mode !== 'chrono' ? (
    <button type="button" className="btn btn-primary w-full text-xl" onClick={() => void vm.next()} autoFocus>
      Question suivante
    </button>
  ) : null;
  return [panel, deck];
}

/** Fin du défi du jour : la série qui grandit, la semaine, le bonus. */
function DailyReward({ daily }: { daily: NonNullable<SessionSummary['daily']> }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-note bg-marker-soft px-5 py-4">
      <p className="font-display text-2xl font-extrabold">
        🔥 {daily.streak} jour{daily.streak > 1 ? 's' : ''} de suite{'\u00a0'}!
      </p>
      <WeekStrip week={daily.week} />
      <p className="text-base">
        Bonus du défi : <strong>+{daily.bonus} XP</strong>{BATEAUX && <> et <strong>🪙 +{daily.gold}</strong></>}
        {daily.streak < 7 ? ' (il grandit chaque jour de la série)' : ''}
      </p>
    </div>
  );
}

/** Fin du carnet de bord : la traversée racontée en km, et les pièces d'or. */
function LogbookSummary({ carnet, correct, answered, xp }: {
  carnet: NonNullable<SessionSummary['carnet']>; correct: number; answered: number; xp: number;
}) {
  const to = useParams<{ skill?: string }>().skill?.split(':')[1] ?? '';
  useEffect(() => {
    if (carnet.gold) sfx.play('treasure');
  }, [carnet.gold]);
  return (
    <section className="sheet pop-in mx-auto flex w-full max-w-xl flex-col items-center gap-5 p-8 text-center">
      <span className="text-6xl" aria-hidden>📓</span>
      <h2 className="text-3xl">Carnet de bord rempli{'\u00a0'}!</h2>
      <p className="text-lg">
        Traversée de <strong>{carnet.km}&nbsp;km</strong>. {correct} bonne{correct > 1 ? 's' : ''} réponse{correct > 1 ? 's' : ''} sur {answered}.
      </p>
      <p className="flex flex-wrap justify-center gap-3">
        {carnet.paid && <span className="tag bg-marker text-base">🪙 +{carnet.gold} pièce{carnet.gold > 1 ? 's' : ''} d’or</span>}
        <span className="tag text-base">+{xp} XP</span>
      </p>
      {!carnet.paid && <p className="text-ink-soft">Tu as déjà rempli tes carnets payés aujourd’hui : celui-ci, c’est pour l’honneur.</p>}
      <Link to={`/monde?ile=${to}`} className="btn btn-primary w-full">⛵ Reprendre la mer</Link>
    </section>
  );
}

/** Fin d'une épave : renflouée (trésor) ou pas encore. */
function WreckSummary({ raised, gold, xp, review }: { raised: boolean; gold: number; xp: number; review: ReviewInfo | null }) {
  const mastered = !!review?.mastered;
  useEffect(() => {
    if (raised) sfx.play('treasure');
  }, [raised]);
  return (
    <section className="sheet pop-in mx-auto flex w-full max-w-xl flex-col items-center gap-5 p-8 text-center">
      <span className="text-6xl" aria-hidden>{raised ? '🪙' : '⚓'}</span>
      <h2 className="text-3xl">{raised ? 'Épave renflouée\u00a0!' : 'L’épave résiste encore…'}</h2>
      <p className="text-lg">
        {raised
          ? mastered
            ? 'L’erreur est maîtrisée : elle quitte ton cahier pour de bon. Voici le trésor qui était à bord.'
            : 'Voici le trésor qui était à bord. L’épave coule à nouveau… elle remontera plus tard, au même endroit, pour vérifier que c’est retenu.'
          : 'Elle t’attend au même endroit. Relis la correction : tu la renfloueras la prochaine fois.'}
      </p>
      {review && raised && <ReviewNote review={review} />}
      {raised && (
        <p className="flex gap-3">
          <span className="tag bg-marker text-base">🪙 +{gold} pièces d’or</span>
          <span className="tag text-base">+{xp} XP</span>
        </p>
      )}
      <Link to="/monde" className="btn btn-primary w-full">⛵ Reprendre la mer</Link>
    </section>
  );
}

/** Fin du test de placement : le niveau de départ trouvé. */
function PlacementSummary({ grade, correct, answered }: { grade: string; correct: number; answered: number }) {
  return (
    <section className="sheet pop-in mx-auto flex w-full max-w-xl flex-col items-center gap-5 p-8 text-center">
      <span className="text-6xl" aria-hidden>🧭</span>
      <h2 className="text-3xl">Ton niveau de départ : {grade}</h2>
      <p className="text-lg">
        {correct} bonnes réponses sur {answered}. Chaque notion de maths commence à ce niveau, puis s’ajuste toute seule
        selon tes réponses. Tu peux refaire le test quand tu veux, depuis « Moi ».
      </p>
      <div className="flex w-full flex-col gap-3">
        <Link to="/practice/training/auto" className="btn btn-primary flex-1">Commencer les maths du jour</Link>
        <Link to="/" className="btn btn-paper flex-1">Accueil</Link>
      </div>
    </section>
  );
}

function Summary({ vm }: { vm: PracticeVM }) {
  const s = vm.summary ?? { ...vm.stats, mode: vm.mode, newRecord: false };
  if (s.placement) return <PlacementSummary grade={levelName('addition', s.placement.level).toLowerCase()} correct={s.correct} answered={s.answered} />;
  if (s.epave) return <WreckSummary raised={s.epave.raised} gold={s.epave.gold} xp={s.xp} review={s.epave.review ?? null} />;
  if (s.carnet) return <LogbookSummary carnet={s.carnet} correct={s.correct} answered={s.answered} xp={s.xp} />;
  const ratio = s.answered ? s.correct / s.answered : 0;
  const message =
    vm.mode === 'chrono'
      ? s.newRecord ? 'Nouveau record\u00a0!' : 'Temps écoulé\u00a0!'
      : ratio >= 0.8 ? 'Excellent travail\u00a0!' : ratio >= 0.5 ? 'Bien joué, continue comme ça\u00a0!' : PEDAGOGIE ? 'Chaque erreur t’aide à progresser.' : 'La prochaine sera la bonne\u00a0!';
  return (
    <section className="sheet pop-in mx-auto flex w-full max-w-xl flex-col items-center gap-5 p-8 text-center">
      <h2 className="text-3xl">{message}</h2>
      <p className="font-display text-5xl font-extrabold tabular-nums">
        <span className="marker">{s.correct}</span>
        {vm.mode !== 'chrono' && <span className="text-ink-faint"> / {s.answered}</span>}
      </p>
      <p className="text-lg text-ink-soft">
        {vm.mode === 'chrono' ? 'bonnes réponses en 1 minute' : 'bonnes réponses'}
        {s.bestStreak >= 3 ? `, meilleure série : ${s.bestStreak}` : ''}
      </p>
      {s.daily && <DailyReward daily={s.daily} />}
      <p className="tag text-base">+{s.xp} XP</p>
      {vm.mode === 'daily' ? (
        <div className="flex w-full flex-col gap-3">
          {AVENTURE
            ? <Link to="/monde" className="btn btn-primary flex-1">⛵ Prendre la mer</Link>
            : <Link to="/entrainement" className="btn btn-primary flex-1">{PEDAGOGIE ? 'Continuer à m’entraîner' : 'Jouer encore'}</Link>}
          <Link to="/" className="btn btn-paper flex-1">Accueil</Link>
        </div>
      ) : (
      <div className="flex w-full flex-col gap-3">
        <button type="button" className="btn btn-primary flex-1" onClick={() => void vm.restart()}>
          {vm.mode === 'review' ? 'Continuer à réviser' : 'Rejouer'}
        </button>
        <Link to="/" className="btn btn-paper flex-1">Accueil</Link>
      </div>
      )}
    </section>
  );
}
