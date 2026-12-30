import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ROOMY, useMediaQuery, WIDE, WIDE_SHORT } from '../../viewmodels/useMediaQuery';
import { useMissionVM, type MissionVM } from '../../viewmodels/useMissionVM';
import { AnswerDisplay } from '../components/AnswerDisplay';
import { ChoicePad } from '../components/ChoicePad';
import { OrderPad } from '../components/OrderPad';
import { Correction } from '../components/Correction';
import { extraKey, Keypad } from '../components/Keypad';
import { SeaRace } from '../components/SeaRace';
import { QuestionView } from '../components/QuestionView';
import { ErrorNote } from '../components/Screen';
import { SeaLayout } from '../components/SeaLayout';
import type { MissionInfo } from '../../models/types';
import type { WorldIsland } from '../../game/world';
import { Stars } from '../components/Stars';
import { SoundToggle } from '../components/SoundToggle';
import { TopBar } from '../components/TopBar';
import { HintKey, HintLabel, Hints } from '../components/Hints';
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
  // en-tête étroit (téléphone à l'horizontale) : la bande de course compacte, comme sur téléphone
  const wideShort = useMediaQuery(WIDE_SHORT);
  const roomyHeader = wide && !wideShort;
  const roomy = useMediaQuery(ROOMY);
  const crossing = (vm.phase === 'question' || vm.phase === 'feedback') && !!vm.question;

  const header = (
    <>
      <TopBar
        // téléphone, pendant la question : la course remplace le titre (une ligne de moins à l'écran)
        title={!roomyHeader && crossing && vm.phase === 'question' ? <RaceStrip vm={vm} /> : vm.info ? `${vm.info.metierIcone} ${vm.info.etapeTitre}` : 'Mission'}
        back={`/ile/${metier}?etape=${metier}/${mission}/${etape}`}
        onBack={() => void vm.quit()}
        right={
          <div className="flex items-center gap-3">
            {vm.race && vm.phase !== 'done' && roomyHeader && <RaceInfo vm={vm} />}
            <SoundToggle />
          </div>
        }
      />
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
    [panel, deck] = crossingParts(vm, roomy);
  } else if (vm.phase === 'done') {
    panel = <MissionSummary vm={vm} />;
  }

  return (
    <SeaLayout
      wide={wide}
      scene={(insets) => vm.race && vm.info && (
        <SeaRace
          race={vm.race}
          island={islandOf(vm.info)}
          rival={vm.info.poursuivant}
          sceneKey={vm.info.etape}
          label={`Course en mer vers ${vm.info.ile.nom} : bouée ${Math.min(vm.race.position + 1, vm.race.length)} sur ${vm.race.length}, poursuivi par ${vm.info.poursuivant.nom}.`}
          insets={insets}
        />
      )}
      header={header}
      toast={toast}
      panel={panel}
      deck={deck}
      layoutKey={`${vm.phase}:${vm.question?.id ?? ''}`}
    />
  );
}

/** L'île d'arrivée de la mission, telle que la scène la dessine. */
function islandOf(info: MissionInfo): WorldIsland {
  return {
    key: info.metier, nom: info.ile.nom, titre: info.metierTitre, icone: info.metierIcone,
    biome: info.ile.biome, climat: info.ile.climat, x: info.ile.x, y: info.ile.y,
    etoiles: info.ile.etoiles, unlocked: true, stars: 0, maxStars: 0,
  };
}

function RaceInfo({ vm }: { vm: MissionVM }) {
  const r = vm.race!;
  return (
    <span className="flex items-center gap-2 font-bold">
      {r.boat && <span className="tag bg-pen-light">{BOAT_LABELS[r.boat]}</span>}
      <span className="tabular-nums" aria-label={`Bouée ${Math.min(r.position + 1, r.length)} sur ${r.length}`}>
        🛟 {Math.min(r.position + 1, r.length)} / {r.length}
      </span>
      <GapMeter vm={vm} />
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
    <span className="flex items-center gap-2 text-sm font-bold text-ink-soft">
      {r.phase === 'relance' ? (
        <span className="text-redpen">
          {rival.icone} Relance : encore {r.relanceLeft}
        </span>
      ) : (
        <>
          <span>{rival.icone} Ton avance</span>
          <GapDots gap={r.gap} max={r.maxGap} />
        </>
      )}
    </span>
  );
}

/** Téléphone : toute la course sur une ligne (bateau, bouées franchies, avance ou relance). */
function RaceStrip({ vm }: { vm: MissionVM }) {
  const r = vm.race!;
  const rival = vm.info!.poursuivant;
  const caught = r.phase === 'relance';
  return (
    <div className={`race-strip gap-2 px-2 py-1 ${caught ? 'is-caught' : ''}`} role="status">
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
          <details className="rounded-xl bg-white px-4 py-2">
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

function crossingParts(vm: MissionVM, roomy: boolean): [ReactNode, ReactNode] {
  const q = vm.question!;
  const r = vm.result;
  const answering = vm.phase === 'question';
  const state = r ? (r.correct ? 'correct' : 'wrong') : 'idle';
  const nextLabel = vm.race?.phase === 'arrivee' ? 'Accoster' : 'Continuer';

  const panel = (
    <>
      <section key={q.id} className="page-card float-in flex flex-col gap-3 p-3 sm:gap-5 sm:p-6 [@media(max-height:760px)]:gap-3 [@media(max-height:760px)]:p-4" aria-live="polite">
        {vm.relance && answering && (
          <p className="self-center rounded-full bg-redpen-light px-4 py-1 text-sm font-bold text-redpen">
            Question de relance : plus facile !
          </p>
        )}
        <QuestionView question={q} size={answering ? (roomy ? 'normal' : 'compact') : 'muted'} />
        {q.visual?.kind === 'droite' ? (
          <NumberLine key={q.id} visual={q.visual} onSubmit={(v) => void vm.submit(v)} disabled={!answering} answer={r?.value} />
        ) : !q.choices && !q.order && <AnswerDisplay value={vm.input.value} unit={q.unit} state={state} />}
        {answering && <Hints question={q} shown={vm.hintsShown} />}
        {r && <Correction correct={r.correct} expected={r.expected} unit={r.unit} explanation={r.explanation} diagnostic={r.diagnostic} schema={r.schema} schemaUnit={q.unit} guide={r.guide} />}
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
        <div className="pop-in flex w-full items-center gap-3 rounded-note bg-ok-light p-4 text-left" role="status">
          <span className="text-5xl" aria-hidden>{s.recrue.icone}</span>
          <div>
            <p className="font-bold">Île terminée ! {s.recrue.nom}, rejoint ton équipage.</p>
            <p className="text-sm text-ink-soft">{s.recrue.nom.split(',')[0]} {s.recrue.role}. +{s.recrue.gold} 🪙</p>
            <Link to="/equipage" className="text-sm font-bold text-pen-dark underline">Voir mon équipage</Link>
          </div>
        </div>
      )}
      {s?.ileSuivante && (
        <div className="pop-in flex w-full items-center gap-3 rounded-note bg-marker-soft p-4 text-left" role="status">
          <span className="text-5xl" aria-hidden>🧭</span>
          <div>
            <p className="font-bold">Une nouvelle île est sortie de la brume !</p>
            <p className="text-sm text-ink-soft">Personne ne sait encore ce qu’elle cache. Prends la mer pour la trouver.</p>
            <Link to={`/monde?ile=${info.metier}`} className="text-sm font-bold text-pen-dark underline">⛵ Prendre la mer</Link>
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
