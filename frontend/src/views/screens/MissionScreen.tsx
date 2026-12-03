import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMissionVM, type MissionVM } from '../../viewmodels/useMissionVM';
import { AnswerDisplay } from '../components/AnswerDisplay';
import { ChoicePad } from '../components/ChoicePad';
import { Correction } from '../components/Correction';
import { Keypad } from '../components/Keypad';
import { LakeScene } from '../components/LakeScene';
import { QuestionView } from '../components/QuestionView';
import { ErrorNote, Screen } from '../components/Screen';
import { Stars } from '../components/Stars';
import { TopBar } from '../components/TopBar';

const BOAT_LABELS = { barque: '🛶 Barque', voilier: '⛵ Voilier', 'hors-bord': '🚤 Hors-bord' } as const;

/** Une étape de mission : le contexte du métier, puis la traversée du lac question par question. */
export function MissionScreen() {
  const { metier = '', mission = '', etape = '' } = useParams();
  const vm = useMissionVM(`${metier}/${mission}/${etape}`);

  return (
    <Screen wide>
      <TopBar
        title={vm.info ? `${vm.info.metierIcone} ${vm.info.etapeTitre}` : 'Mission'}
        back="/metiers"
        onBack={() => void vm.quit()}
        right={vm.race && vm.phase !== 'done' ? <RaceInfo vm={vm} /> : null}
      />

      {vm.phase === 'error' && (
        <div className="mt-6">
          <ErrorNote message={vm.error ?? 'Erreur'} action={<Link to="/metiers" className="btn btn-paper self-start">Retour aux missions</Link>} />
        </div>
      )}
      {vm.phase === 'loading' && <p className="mt-10 text-center text-ink-soft">Préparation de la mission…</p>}
      {vm.phase === 'briefing' && <Briefing vm={vm} />}
      {(vm.phase === 'question' || vm.phase === 'feedback') && vm.question && <Crossing vm={vm} />}
      {vm.phase === 'done' && <MissionSummary vm={vm} />}
    </Screen>
  );
}

function RaceInfo({ vm }: { vm: MissionVM }) {
  const r = vm.race!;
  return (
    <span className="flex items-center gap-2 font-bold">
      {r.boat && <span className="tag hidden bg-pen-light sm:inline-flex">{BOAT_LABELS[r.boat]}</span>}
      <span className="tabular-nums" aria-label={`Bouée ${Math.min(r.position + 1, r.length)} sur ${r.length}`}>
        🛟 {Math.min(r.position + 1, r.length)} / {r.length}
      </span>
    </span>
  );
}

/** Avance sur le poursuivant, en pastilles : lisible même sans regarder la scène. */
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
          <span aria-label={`${r.gap} sur ${r.maxGap}`} className="tracking-widest">
            {Array.from({ length: r.maxGap }, (_, i) => (
              <span key={i} className={i < r.gap ? 'text-ok' : 'text-ink-faint'}>●</span>
            ))}
          </span>
        </>
      )}
    </p>
  );
}

function Briefing({ vm }: { vm: MissionVM }) {
  const info = vm.info!;
  return (
    <div className="mt-2 grid gap-5 lg:grid-cols-[1.3fr_1fr] lg:items-start">
      <div className="flex flex-col">
        <LakeScene race={vm.race!} decor={info.decor} rival={info.poursuivant} />
        <section className="panneau flex flex-col gap-3 p-5 sm:p-6">
          <p className="text-sm font-bold uppercase tracking-wide text-pen-dark">
            {info.metierTitre} · {info.missionTitre}
          </p>
          <h2 className="text-2xl">{info.etapeTitre}</h2>
          <p className="text-lg leading-relaxed">{info.contexte}</p>
        </section>
      </div>
      <section className="sheet flex flex-col gap-4 p-5">
        <p className="flex items-start gap-3 rounded-xl bg-redpen-light p-3">
          <span className="text-3xl" aria-hidden>{info.poursuivant.icone}</span>
          <span><strong>{info.poursuivant.nom}</strong> : {info.poursuivant.texte}</span>
        </p>
        <ul className="flex flex-col gap-2 text-base">
          <li>🚤 Bonne réponse au départ : tu montes dans le <strong>hors-bord</strong>.</li>
          <li>🔥 2 bonnes réponses d’affilée : tu passes dans un bateau plus rapide.</li>
          <li>🛟 Rattrapé ? 2 questions plus faciles, et tu repars. Tu arrives toujours au bout !</li>
        </ul>
        <button type="button" className="btn btn-primary w-full text-xl" onClick={() => void vm.go()} autoFocus>
          C’est parti !
        </button>
      </section>
    </div>
  );
}

function Crossing({ vm }: { vm: MissionVM }) {
  const q = vm.question!;
  const r = vm.result;
  const info = vm.info!;
  const answering = vm.phase === 'question';
  const state = r ? (r.correct ? 'correct' : 'wrong') : 'idle';
  const nextLabel = vm.race?.phase === 'arrivee' ? 'Accoster' : 'Continuer';

  return (
    <div className="mt-2 grid gap-5 lg:grid-cols-[1.3fr_1fr] lg:items-start lg:gap-8">
      <div className="flex flex-col">
        <div className="relative">
          <LakeScene race={vm.race!} decor={info.decor} rival={info.poursuivant} />
          {vm.phase === 'feedback' && vm.announcement && (
            <p key={vm.announcement.id} className={`lake-announce pop-in tone-${vm.announcement.tone}`} role="status">
              {vm.announcement.text}
            </p>
          )}
        </div>
        <section className="panneau flex flex-col gap-5 p-5 sm:p-7" aria-live="polite">
          {vm.relance && (
            <p className="self-center rounded-full bg-redpen-light px-4 py-1 text-sm font-bold text-redpen">
              Question de relance : plus facile, pour repartir !
            </p>
          )}
          <QuestionView question={q} />
          {!q.choices && <AnswerDisplay value={vm.input.value} unit={q.unit} state={state} />}
          {answering && vm.hintsShown > 0 && (
            <ul className="flex flex-col gap-2">
              {q.hints.slice(0, vm.hintsShown).map((h, i) => (
                <li key={i} className="rounded-xl bg-marker-soft px-4 py-2">💡 {h}</li>
              ))}
            </ul>
          )}
          {r && <Correction correct={r.correct} expected={r.expected} unit={r.unit} explanation={r.explanation} />}
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <GapMeter vm={vm} />
        {q.choices && (
          <ChoicePad choices={q.choices} onPick={vm.pick} disabled={!answering} picked={vm.picked} correct={vm.correctIndex} />
        )}
        {!q.choices && answering && <Keypad onKey={vm.input.press} allowComma={q.decimals > 0} />}
        {answering && vm.canShowHint && (
          <button type="button" className="btn btn-ghost self-center text-base" onClick={vm.showHint}>
            💡 Un indice ? <span className="font-normal">(moins d’XP)</span>
          </button>
        )}
        {!answering && (
          <button type="button" className="btn btn-primary w-full text-xl" onClick={() => void vm.next()} autoFocus>
            {nextLabel}
          </button>
        )}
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
    <section className="sheet pop-in mx-auto mt-8 flex w-full max-w-xl flex-col items-center gap-5 p-8 text-center">
      <p className="text-sm font-bold uppercase tracking-wide text-pen-dark">{info.missionTitre}</p>
      <h2 className="text-3xl">{message}</h2>
      <Stars count={stars} max={3} size="text-5xl" />
      <p className="text-lg text-ink-soft">
        {s ? `${s.correct} bonne${s.correct > 1 ? 's' : ''} réponse${s.correct > 1 ? 's' : ''} sur ${s.answered}` : ''}
        {s?.penalties ? ` · ${s.penalties} rattrapage${s.penalties > 1 ? 's' : ''}` : ' · aucun rattrapage'}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <span className="tag text-base">+{s?.xp ?? 0} XP</span>
        {s?.newRecord && <span className="tag bg-marker text-base text-ink">Nouveau record pour cette étape</span>}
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
        <Link to="/metiers" className="btn btn-paper flex-1">Missions</Link>
      </div>
    </section>
  );
}
