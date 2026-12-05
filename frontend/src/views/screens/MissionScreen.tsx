import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMediaQuery, WIDE } from '../../viewmodels/useMediaQuery';
import { useMissionVM, type MissionVM } from '../../viewmodels/useMissionVM';
import { AnswerDisplay } from '../components/AnswerDisplay';
import { ChoicePad } from '../components/ChoicePad';
import { Correction } from '../components/Correction';
import { extraKey, Keypad } from '../components/Keypad';
import { SeaRace } from '../components/SeaRace';
import { QuestionView } from '../components/QuestionView';
import { ErrorNote, Screen } from '../components/Screen';
import { Stars } from '../components/Stars';
import { SoundToggle } from '../components/SoundToggle';
import { TopBar } from '../components/TopBar';
import { HintLabel, Hints } from '../components/Hints';
import { NumberLine } from '../components/NumberLine';

const BOAT_LABELS = { barque: '🛶 Barque', voilier: '⛵ Voilier', 'hors-bord': '🚤 Hors-bord' } as const;
const BOAT_ICONS = { barque: '🛶', voilier: '⛵', 'hors-bord': '🚤' } as const;

/**
 * Une étape de mission : le contexte du métier, puis la course en mer vers l'île, question par question.
 *
 * Grand écran : la scène, la question et le pavé sont visibles ensemble, sur deux colonnes.
 * Téléphone : une chose à la fois. Pendant la question, une bande de course d'une ligne remplace
 * la scène ; la scène revient après la réponse, avec l'annonce et la correction, et le bouton
 * principal reste fixé en bas de l'écran.
 */
export function MissionScreen() {
  const { metier = '', mission = '', etape = '' } = useParams();
  const vm = useMissionVM(`${metier}/${mission}/${etape}`);
  const wide = useMediaQuery(WIDE);

  // téléphone : chaque phase commence en haut de l'écran (question, puis scène et correction)
  useEffect(() => {
    if (!wide) window.scrollTo({ top: 0 });
  }, [wide, vm.phase, vm.question?.id]);

  return (
    <Screen wide>
      <TopBar
        title={vm.info ? `${vm.info.metierIcone} ${vm.info.etapeTitre}` : 'Mission'}
        back={`/ile/${metier}?etape=${metier}/${mission}/${etape}`}
        onBack={() => void vm.quit()}
        right={
          <div className="flex items-center gap-3">
            {vm.race && vm.phase !== 'done' && wide && <RaceInfo vm={vm} />}
            <SoundToggle />
          </div>
        }
      />

      {vm.phase === 'error' && (
        <div className="mt-6">
          <ErrorNote message={vm.error ?? 'Erreur'} action={<Link to={`/ile/${metier}`} className="btn btn-paper self-start">Retour à l’île</Link>} />
        </div>
      )}
      {vm.phase === 'loading' && <p className="mt-10 text-center text-ink-soft">Préparation de la mission…</p>}
      {vm.phase === 'briefing' && <Briefing vm={vm} wide={wide} />}
      {(vm.phase === 'question' || vm.phase === 'feedback') && vm.question && <Crossing vm={vm} wide={wide} />}
      {vm.phase === 'done' && <MissionSummary vm={vm} />}
    </Screen>
  );
}

function RaceInfo({ vm }: { vm: MissionVM }) {
  const r = vm.race!;
  return (
    <span className="flex items-center gap-2 font-bold">
      {r.boat && <span className="tag bg-pen-light">{BOAT_LABELS[r.boat]}</span>}
      <span className="tabular-nums" aria-label={`Bouée ${Math.min(r.position + 1, r.length)} sur ${r.length}`}>
        🛟 {Math.min(r.position + 1, r.length)} / {r.length}
      </span>
    </span>
  );
}

/** Avance sur le poursuivant, en pastilles : lisible même sans regarder la scène. */
function GapDots({ gap, max }: { gap: number; max: number }) {
  return (
    <span aria-label={`Avance : ${gap} sur ${max}`} className="tracking-widest">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < gap ? 'text-ok' : 'text-ink-faint'}>●</span>
      ))}
    </span>
  );
}

function GapMeter({ vm }: { vm: MissionVM }) {
  const r = vm.race!;
  const rival = vm.info!.poursuivant;
  return (
    <p className="flex flex-wrap items-center justify-center gap-2 text-sm font-bold text-ink-soft">
      {r.phase === 'relance' ? (
        <span className="text-redpen">
          {rival.icone} {rival.nom} te rattrape : encore {r.relanceLeft} question{r.relanceLeft > 1 ? 's' : ''} pour repartir
        </span>
      ) : (
        <>
          <span>{rival.icone} Ton avance</span>
          <GapDots gap={r.gap} max={r.maxGap} />
        </>
      )}
    </p>
  );
}

/** Téléphone : toute la course sur une ligne (bateau, bouées franchies, avance ou relance). */
function RaceStrip({ vm }: { vm: MissionVM }) {
  const r = vm.race!;
  const rival = vm.info!.poursuivant;
  const caught = r.phase === 'relance';
  return (
    <div className={`race-strip ${caught ? 'is-caught' : ''}`} role="status">
      <span className="text-xl" aria-label={r.boat ? BOAT_LABELS[r.boat] : 'Sur le quai'}>{r.boat ? BOAT_ICONS[r.boat] : '⚓'}</span>
      <span className="track" aria-label={`Bouée ${Math.min(r.position + 1, r.length)} sur ${r.length}`}>
        <span style={{ width: `${(100 * r.position) / r.length}%` }} />
      </span>
      <span className="tabular-nums">{Math.min(r.position + 1, r.length)}/{r.length}</span>
      {caught ? (
        <span className="whitespace-nowrap">{rival.icone} Relance : {r.relanceLeft}</span>
      ) : (
        <span className="whitespace-nowrap">{rival.icone} <GapDots gap={r.gap} max={r.maxGap} /></span>
      )}
    </div>
  );
}

const RULES = (
  <ul className="flex flex-col gap-2 text-base">
    <li>🚤 Bonne réponse au départ : tu montes dans le <strong>hors-bord</strong>.</li>
    <li>🔥 2 bonnes réponses d’affilée : tu passes dans un bateau plus rapide.</li>
    <li>🛟 Rattrapé ? 2 questions plus faciles, et tu repars. Tu arrives toujours au bout !</li>
  </ul>
);

function Briefing({ vm, wide }: { vm: MissionVM; wide: boolean }) {
  const info = vm.info!;
  return (
    <div className="mt-2 grid gap-4 lg:grid-cols-[1.3fr_1fr] lg:items-start lg:gap-5">
      <div className="flex flex-col">
        <SeaRace race={vm.race!} info={info} compact={!wide} />
        <section className="panneau flex flex-col gap-2 p-4 sm:gap-3 sm:p-6">
          <p className="text-sm font-bold uppercase tracking-wide text-pen-dark">{info.missionTitre}</p>
          <h2 className="text-xl sm:text-2xl">{info.etapeTitre}</h2>
          <p className="text-base leading-relaxed sm:text-lg">{info.contexte}</p>
        </section>
      </div>
      <section className={wide ? 'sheet flex flex-col gap-4 p-5' : 'flex flex-col gap-3'}>
        <p className="flex items-start gap-3 rounded-xl bg-redpen-light p-3">
          <span className="text-3xl" aria-hidden>{info.poursuivant.icone}</span>
          <span><strong>{info.poursuivant.nom}</strong> : {info.poursuivant.texte}</span>
        </p>
        {wide ? RULES : (
          <details className="rounded-xl border-2 border-ink bg-white px-4 py-2">
            <summary className="cursor-pointer font-bold">Comment ça marche ?</summary>
            <div className="pt-2">{RULES}</div>
          </details>
        )}
        <div className="action-dock">
          <button type="button" className="btn btn-primary w-full text-xl" onClick={() => void vm.go()} autoFocus={wide}>
            C’est parti !
          </button>
        </div>
        <div className="action-dock-space" aria-hidden />
      </section>
    </div>
  );
}

function Crossing({ vm, wide }: { vm: MissionVM; wide: boolean }) {
  const q = vm.question!;
  const r = vm.result;
  const info = vm.info!;
  const answering = vm.phase === 'question';
  const state = r ? (r.correct ? 'correct' : 'wrong') : 'idle';
  const nextLabel = vm.race?.phase === 'arrivee' ? 'Accoster' : 'Continuer';
  // sur téléphone, la scène n'apparaît qu'après la réponse : c'est là que la course bouge
  const showScene = wide || !answering;

  return (
    <div className="mt-2 grid gap-4 lg:grid-cols-[1.3fr_1fr] lg:items-start lg:gap-8">
      <div className="flex flex-col gap-3 lg:gap-0">
        {!wide && answering && <RaceStrip vm={vm} />}
        {/* la scène reste montée sur téléphone pendant la question (cachée) : la course s'anime à la réponse */}
        <div className={showScene ? 'relative' : 'hidden'}>
          <SeaRace race={vm.race!} info={info} compact={!wide} visible={showScene} />
          {vm.phase === 'feedback' && vm.announcement && (
            <p key={vm.announcement.id} className={`lake-announce pop-in tone-${vm.announcement.tone}`} role="status">
              {vm.announcement.text}
            </p>
          )}
        </div>
        <section className={`${showScene ? 'panneau' : 'sheet'} flex flex-col gap-4 p-4 sm:gap-5 sm:p-7`} aria-live="polite">
          {vm.relance && answering && (
            <p className="self-center rounded-full bg-redpen-light px-4 py-1 text-sm font-bold text-redpen">
              Question de relance : plus facile !
            </p>
          )}
          <QuestionView question={q} size={wide ? 'normal' : answering ? 'compact' : 'muted'} />
          {q.visual?.kind === 'droite' ? (
          <NumberLine key={q.id} visual={q.visual} onSubmit={(v) => void vm.submit(v)} disabled={!answering} answer={r?.value} />
        ) : !q.choices && <AnswerDisplay value={vm.input.value} unit={q.unit} state={state} />}
          {answering && <Hints question={q} shown={vm.hintsShown} />}
          {r && <Correction correct={r.correct} expected={r.expected} unit={r.unit} explanation={r.explanation} diagnostic={r.diagnostic} schema={r.schema} schemaUnit={q.unit} guide={r.guide} />}
        </section>
      </div>

      <section className="flex flex-col gap-3">
        {wide && <GapMeter vm={vm} />}
        {q.choices && (
          <ChoicePad choices={q.choices} onPick={vm.pick} disabled={!answering} picked={vm.picked} correct={vm.correctIndex} />
        )}
        {!q.choices && q.visual?.kind !== 'droite' && answering && <Keypad onKey={vm.input.press} allowComma={q.decimals > 0} extra={extraKey(q)} />}
        {answering && vm.canShowHint && (
          <button type="button" className="btn btn-ghost min-h-0 self-center py-1 text-base" onClick={vm.showHint}>
            <HintLabel question={q} shown={vm.hintsShown} />
          </button>
        )}
        {!answering && (
          <div className="action-dock">
            <button type="button" className="btn btn-primary w-full text-xl" onClick={() => void vm.next()} autoFocus>
              {nextLabel}
            </button>
          </div>
        )}
        {!answering && <div className="action-dock-space" aria-hidden />}
      </section>
    </div>
  );
}

function MissionSummary({ vm }: { vm: MissionVM }) {
  const navigate = useNavigate();
  const s = vm.summary;
  const info = vm.info!;
  const stars = s?.stars ?? 0;
  const message = stars === 3 ? 'Traversée parfaite !' : stars === 2 ? 'Bien joué, traversée réussie !' : 'Traversée terminée, bravo !';
  return (
    <section className="sheet pop-in mx-auto mt-6 flex w-full max-w-xl flex-col items-center gap-4 p-6 text-center sm:mt-8 sm:gap-5 sm:p-8">
      <p className="text-sm font-bold uppercase tracking-wide text-pen-dark">{info.missionTitre}</p>
      <h2 className="text-2xl sm:text-3xl">{message}</h2>
      <Stars count={stars} max={3} size="text-5xl" />
      <p className="text-base text-ink-soft sm:text-lg">
        {s ? `${s.correct} bonne${s.correct > 1 ? 's' : ''} réponse${s.correct > 1 ? 's' : ''} sur ${s.answered}` : ''}
        {s?.penalties ? ` · ${s.penalties} rattrapage${s.penalties > 1 ? 's' : ''}` : ' · aucun rattrapage'}
      </p>
      {s?.recrue && (
        <div className="pop-in flex w-full items-center gap-3 rounded-note border-2 border-ink bg-ok-light p-4 text-left" role="status">
          <span className="text-5xl" aria-hidden>{s.recrue.icone}</span>
          <div>
            <p className="font-bold">Île terminée ! {s.recrue.nom}, rejoint ton équipage.</p>
            <p className="text-sm text-ink-soft">{s.recrue.nom.split(',')[0]} {s.recrue.role}. +{s.recrue.gold} 🪙</p>
            <Link to="/equipage" className="text-sm font-bold text-pen-dark underline">Voir mon équipage</Link>
          </div>
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <span className="tag text-base">+{s?.xp ?? 0} XP</span>
        {!!s?.gold && <span className="tag bg-marker text-base text-ink">🪙 +{s.gold} pièces d’or</span>}
        {s?.newRecord && <span className="tag bg-marker text-base text-ink">Nouveau record</span>}
      </div>
      <div className="flex w-full flex-col gap-3 sm:flex-row">
        {s?.next ? (
          <button type="button" className="btn btn-primary flex-1" onClick={() => navigate(`/mission/${s.next}`)} autoFocus>
            Étape suivante
          </button>
        ) : null}
        <button type="button" className={`btn flex-1 ${s?.next ? 'btn-paper' : 'btn-primary'}`} onClick={() => void vm.restart()}>
          Rejouer
        </button>
        <Link to={`/ile/${info.metier}?etape=${info.etape}`} className="btn btn-paper flex-1">Retour à l’île</Link>
      </div>
    </section>
  );
}
