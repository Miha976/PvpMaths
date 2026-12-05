import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMediaQuery, WIDE } from '../../viewmodels/useMediaQuery';
import { useMissionVM, type MissionVM } from '../../viewmodels/useMissionVM';
import { AnswerDisplay } from '../components/AnswerDisplay';
import { ChoicePad } from '../components/ChoicePad';
import { Correction } from '../components/Correction';
import { extraKey, Keypad } from '../components/Keypad';
import { SeaRace } from '../components/SeaRace';
import { QuestionView } from '../components/QuestionView';
import { ErrorNote } from '../components/Screen';
import type { Insets } from '../../game/RaceScene';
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
 * La course occupe tout l'écran : la question est une page du cahier qui flotte sur l'eau, et le pavé
 * de réponse est le pont du bateau. Téléphone : la mer en haut, la page puis le pont en bas.
 * Grand écran : la mer à gauche, la page et le pont dans une colonne à droite.
 * La caméra cadre le bateau et le poursuivant dans la partie de mer laissée libre.
 */
export function MissionScreen() {
  const { metier = '', mission = '', etape = '' } = useParams();
  const vm = useMissionVM(`${metier}/${mission}/${etape}`);
  const wide = useMediaQuery(WIDE);
  const crossing = (vm.phase === 'question' || vm.phase === 'feedback') && !!vm.question;

  const header = (
    <>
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
      {!wide && crossing && vm.phase === 'question' && <RaceStrip vm={vm} />}
    </>
  );
  const toast = vm.phase === 'feedback' && vm.announcement && (
    <p key={vm.announcement.id} className={`lake-announce pop-in tone-${vm.announcement.tone}`} role="status">
      {vm.announcement.text}
    </p>
  );

  let panel: ReactNode = null;
  let deck: ReactNode = null;
  if (vm.phase === 'error') {
    panel = <ErrorNote message={vm.error ?? 'Erreur'} action={<Link to={`/ile/${metier}`} className="btn btn-paper self-start">Retour à l’île</Link>} />;
  } else if (vm.phase === 'loading') {
    panel = <p className="page-card p-5 text-center text-ink-soft">Préparation de la mission…</p>;
  } else if (vm.phase === 'briefing') {
    [panel, deck] = briefing(vm, wide);
  } else if (crossing) {
    [panel, deck] = crossingParts(vm, wide);
  } else if (vm.phase === 'done') {
    panel = <MissionSummary vm={vm} />;
  }

  return (
    <SeaLayout
      wide={wide}
      scene={(insets) => vm.race && vm.info && <SeaRace race={vm.race} info={vm.info} insets={insets} />}
      header={header}
      toast={toast}
      panel={panel}
      deck={deck}
      layoutKey={`${vm.phase}:${vm.question?.id ?? ''}`}
    />
  );
}

/**
 * Mise en page sur la mer : la scène en fond, l'en-tête en haut, la page (et le pont) devant.
 * Les bords couverts par l'interface sont mesurés et donnés à la scène, qui cadre la course à côté.
 */
function SeaLayout({ wide, scene, header, toast, panel, deck, layoutKey }: {
  wide: boolean;
  scene: (insets: Insets | undefined) => ReactNode;
  header: ReactNode;
  toast: ReactNode;
  panel: ReactNode;
  deck: ReactNode;
  layoutKey: string;
}) {
  const top = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const insets = useSeaInsets(top, side, scroller, wide, layoutKey);

  // chaque nouvelle question repart du haut (téléphone : la mer, puis la page)
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [layoutKey]);

  if (wide) {
    return (
      <div className="sea-stage">
        {scene(insets)}
        <div ref={top} className="sea-top absolute left-0 top-0 px-4" style={{ right: 'var(--sea-side)' }}>{header}</div>
        <div className="pointer-events-none absolute left-4 top-20 z-10" style={{ right: 'calc(var(--sea-side) + 1rem)' }}>{toast}</div>
        <aside ref={side} className="sea-side">
          <div ref={scroller} className="flex min-h-full flex-col justify-center gap-4 p-5">
            {panel}
            {deck && <div className="deck">{deck}</div>}
          </div>
        </aside>
      </div>
    );
  }
  return (
    <div className="sea-stage">
      {scene(insets)}
      <div ref={scroller} className="sea-ui">
        <div ref={top} className="sea-top px-3">{header}</div>
        <div className="relative min-h-[9rem] flex-1">
          <div className="absolute inset-x-0 top-1">{toast}</div>
        </div>
        <div ref={side} className="flex flex-col gap-3 px-3 pb-3">{panel}</div>
        {deck && <div className="deck sticky bottom-0">{deck}</div>}
      </div>
    </div>
  );
}

/** Les bords de l'écran couverts par l'interface (en-tête, page, pont), en px CSS. */
function useSeaInsets(
  top: RefObject<HTMLElement | null>, side: RefObject<HTMLElement | null>, scroller: RefObject<HTMLElement | null>,
  wide: boolean, layoutKey: string,
): Insets | undefined {
  const [insets, setInsets] = useState<Insets>();
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const t = top.current?.getBoundingClientRect();
        const p = side.current?.getBoundingClientRect();
        const W = window.innerWidth;
        const H = window.innerHeight;
        const next: Insets = wide
          ? { top: t ? t.bottom : 0, right: p ? W - p.left : 0, bottom: 0, left: 0 }
          : { top: t ? Math.max(0, t.bottom) : 0, right: 0, bottom: p ? Math.min(H, Math.max(0, H - p.top)) : 0, left: 0 };
        setInsets((prev) =>
          prev && (Object.keys(next) as (keyof Insets)[]).every((k) => Math.abs(prev[k] - next[k]) < 2) ? prev : next);
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const r of [top, side]) if (r.current) ro.observe(r.current);
    const sc = scroller.current;
    sc?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      sc?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
  }, [top, side, scroller, wide, layoutKey]);
  return insets;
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

function briefing(vm: MissionVM, wide: boolean): [ReactNode, ReactNode] {
  const info = vm.info!;
  const panel = (
    <>
      <section className="page-card float-in flex flex-col gap-2 p-4 sm:gap-3 sm:p-5">
        <p className="text-sm font-bold uppercase tracking-wide text-pen-dark">{info.missionTitre}</p>
        <h2 className="text-xl sm:text-2xl">{info.etapeTitre}</h2>
        <p className="text-base leading-relaxed sm:text-lg">{info.contexte}</p>
        <p className="mt-1 flex items-start gap-3 rounded-xl bg-redpen-light p-3">
          <span className="text-3xl" aria-hidden>{info.poursuivant.icone}</span>
          <span><strong>{info.poursuivant.nom}</strong> : {info.poursuivant.texte}</span>
        </p>
        {wide ? <div className="pt-1">{RULES}</div> : (
          <details className="rounded-xl border-2 border-ink bg-white px-4 py-2">
            <summary className="cursor-pointer font-bold">Comment ça marche ?</summary>
            <div className="pt-2">{RULES}</div>
          </details>
        )}
      </section>
    </>
  );
  const deck = (
    <button type="button" className="btn btn-primary w-full text-xl" onClick={() => void vm.go()} autoFocus={wide}>
      C’est parti !
    </button>
  );
  return [panel, deck];
}

function crossingParts(vm: MissionVM, wide: boolean): [ReactNode, ReactNode] {
  const q = vm.question!;
  const r = vm.result;
  const answering = vm.phase === 'question';
  const state = r ? (r.correct ? 'correct' : 'wrong') : 'idle';
  const nextLabel = vm.race?.phase === 'arrivee' ? 'Accoster' : 'Continuer';

  const panel = (
    <>
      {wide && <div className="page-card px-3 py-2"><GapMeter vm={vm} /></div>}
      <section key={q.id} className="page-card float-in flex flex-col gap-4 p-4 sm:gap-5 sm:p-6" aria-live="polite">
        {vm.relance && answering && (
          <p className="self-center rounded-full bg-redpen-light px-4 py-1 text-sm font-bold text-redpen">
            Question de relance : plus facile !
          </p>
        )}
        <QuestionView question={q} size={answering ? (wide ? 'normal' : 'compact') : 'muted'} />
        {q.visual?.kind === 'droite' ? (
          <NumberLine key={q.id} visual={q.visual} onSubmit={(v) => void vm.submit(v)} disabled={!answering} answer={r?.value} />
        ) : !q.choices && <AnswerDisplay value={vm.input.value} unit={q.unit} state={state} />}
        {answering && <Hints question={q} shown={vm.hintsShown} />}
        {r && <Correction correct={r.correct} expected={r.expected} unit={r.unit} explanation={r.explanation} diagnostic={r.diagnostic} schema={r.schema} schemaUnit={q.unit} guide={r.guide} />}
      </section>
      {/* les choix restent visibles après la réponse : on y voit la bonne */}
      {q.choices && !answering && (
        <ChoicePad choices={q.choices} onPick={vm.pick} disabled picked={vm.picked} correct={vm.correctIndex} />
      )}
    </>
  );

  const deck = answering ? (
    <div className="flex flex-col gap-2">
      {q.choices && <ChoicePad choices={q.choices} onPick={vm.pick} disabled={false} picked={vm.picked} correct={vm.correctIndex} />}
      {!q.choices && q.visual?.kind !== 'droite' && <Keypad onKey={vm.input.press} allowComma={q.decimals > 0} extra={extraKey(q)} />}
      {vm.canShowHint && (
        <button type="button" className="btn btn-ghost min-h-0 self-center py-1 text-base text-white" onClick={vm.showHint}>
          <HintLabel question={q} shown={vm.hintsShown} />
        </button>
      )}
    </div>
  ) : (
    <button type="button" className="btn btn-primary w-full text-xl" onClick={() => void vm.next()} autoFocus>
      {nextLabel}
    </button>
  );
  return [panel, deck];
}

function MissionSummary({ vm }: { vm: MissionVM }) {
  const navigate = useNavigate();
  const s = vm.summary;
  const info = vm.info!;
  const stars = s?.stars ?? 0;
  const message = stars === 3 ? 'Traversée parfaite !' : stars === 2 ? 'Bien joué, traversée réussie !' : 'Traversée terminée, bravo !';
  return (
    <section className="sheet pop-in mx-auto flex w-full max-w-xl flex-col items-center gap-4 p-6 text-center sm:gap-5 sm:p-8">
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
      <div className="flex w-full flex-col gap-3">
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
