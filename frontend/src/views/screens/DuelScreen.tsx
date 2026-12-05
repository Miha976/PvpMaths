import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useApp } from '../../viewmodels/AppViewModel';
import { DUEL_SKILLS, LEVEL_NAMES, THEMES } from '../../models/catalog';
import type { DuelPlayer, DuelSettings, ThemeKey } from '../../models/types';
import { useDuelVM, type DuelVM } from '../../viewmodels/useDuelVM';
import { AnswerDisplay } from '../components/AnswerDisplay';
import { ChoicePad } from '../components/ChoicePad';
import { Correction } from '../components/Correction';
import { Keypad } from '../components/Keypad';
import { QuestionView } from '../components/QuestionView';
import { ErrorNote, Screen } from '../components/Screen';
import { TimeBar } from '../components/TimeBar';
import { TopBar } from '../components/TopBar';
import { useHideTabBar } from '../components/TabBar';

export function DuelScreen() {
  const { code = '' } = useParams<{ code?: string }>();
  const vm = useDuelVM(code);
  const status = vm.room?.status;
  // en partie, pas de menu : on ne quitte pas un duel d'un toucher par erreur
  useHideTabBar(!!vm.room);

  return (
    <Screen wide>
      <TopBar
        title={vm.room ? <>Partie <span className="marker tracking-widest">{vm.room.code}</span></> : 'Duel en famille'}
        back={vm.room ? '/duel' : false}
        onBack={() => void vm.leave()}
        right={
          <span className={`tag ${vm.connected ? 'bg-ok-light text-ok' : 'bg-redpen-light text-redpen'}`}>
            {vm.connected ? 'Connecté' : 'Hors ligne'}
          </span>
        }
      />
      {vm.error && (
        <div className="mb-4">
          <ErrorNote message={vm.error} action={<button className="btn btn-paper self-start" onClick={vm.clearError}>OK</button>} />
        </div>
      )}

      {!vm.room && <Entrance vm={vm} />}
      {status === 'lobby' && <Lobby vm={vm} />}
      {status === 'countdown' && <Countdown seconds={Math.ceil(vm.countdownRemaining / 1000)} />}
      {(status === 'question' || status === 'reveal') && vm.round && <Round vm={vm} />}
      {status === 'finished' && <Podium vm={vm} />}
    </Screen>
  );
}

// ------------------------------------------------------------------ entrée
function SettingsForm({ value, onChange, disabled }: { value: DuelSettings; onChange: (s: DuelSettings) => void; disabled?: boolean }) {
  const set = <K extends keyof DuelSettings>(k: K, v: DuelSettings[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className="font-bold">Notion</span>
        <select className="field" disabled={disabled} value={value.skill} onChange={(e) => set('skill', e.target.value as DuelSettings['skill'])}>
          {DUEL_SKILLS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className="font-bold">Thème</span>
        <select
          className="field"
          disabled={disabled}
          value={value.theme ?? ''}
          onChange={(e) => set('theme', (e.target.value || null) as ThemeKey | null)}
        >
          <option value="">Tous les thèmes</option>
          {(Object.keys(THEMES) as ThemeKey[]).map((k) => (
            <option key={k} value={k}>{THEMES[k].icon} {THEMES[k].label}</option>
          ))}
        </select>
        {value.theme && <span className="text-sm text-ink-soft">Uniquement des situations de ce thème, toutes notions confondues.</span>}
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-bold">Difficulté</span>
        <select className="field" disabled={disabled} value={value.level} onChange={(e) => set('level', Number(e.target.value))}>
          {[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>{l} – {LEVEL_NAMES[l]}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-bold">Questions</span>
        <select className="field" disabled={disabled} value={value.rounds} onChange={(e) => set('rounds', Number(e.target.value))}>
          {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 sm:col-span-2">
        <span className="font-bold">Temps par question</span>
        <select className="field" disabled={disabled} value={value.roundTime} onChange={(e) => set('roundTime', Number(e.target.value))}>
          {[10, 15, 20, 30, 45, 60].map((n) => <option key={n} value={n}>{n} secondes</option>)}
        </select>
      </label>
    </div>
  );
}

function Entrance({ vm }: { vm: DuelVM }) {
  const [settings, setSettings] = useState<DuelSettings>({ skill: 'mental', level: 2, rounds: 10, roundTime: 20, theme: null });
  return (
    <div className="mt-2 grid gap-6 lg:grid-cols-2">
      <section className="sheet flex flex-col gap-4 p-5 sm:p-6">
        <h2 className="text-2xl">Créer une partie</h2>
        <p className="text-ink-soft">Tu choisis les règles, les autres te rejoignent avec le code.</p>
        <SettingsForm value={settings} onChange={setSettings} />
        <p className="text-sm text-ink-soft">Astuce : pour les problèmes, prévois 45 secondes ou plus.</p>
        <button className="btn btn-primary" disabled={!vm.connected} onClick={() => void vm.create(settings)}>
          Créer la partie
        </button>
      </section>
      <section className="sheet flex flex-col gap-4 self-start p-5 sm:p-6">
        <h2 className="text-2xl">Rejoindre une partie</h2>
        <p className="text-ink-soft">Demande le code à 4 caractères affiché sur l’écran de l’hôte.</p>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void vm.join();
          }}
        >
          <input
            className="field text-center font-display text-4xl font-bold uppercase tracking-[0.4em]"
            value={vm.joinCode}
            onChange={(e) => vm.setJoinCode(e.target.value)}
            placeholder="CODE"
            aria-label="Code de la partie"
            autoCapitalize="characters"
            autoComplete="off"
          />
          <button type="submit" className="btn btn-marker" disabled={!vm.connected || vm.joinCode.length !== 4}>
            Rejoindre
          </button>
        </form>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------- salon
function PlayerList({ players, showAnswered = false, compact = false }: { players: DuelPlayer[]; showAnswered?: boolean; compact?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {players.map((p) => (
        <li key={p.id} className={`flex items-center gap-3 rounded-xl border-2 border-ink/15 bg-white px-3 ${compact ? 'py-1.5' : 'py-2.5'} ${p.connected ? '' : 'opacity-50'}`}>
          <span className="text-2xl" aria-hidden>{p.avatar}</span>
          <span className="min-w-0 flex-1 truncate font-bold">
            {p.pseudo}
            {p.isHost && <span className="ml-2 text-sm font-normal text-ink-soft">(hôte)</span>}
            {!p.connected && <span className="ml-2 text-sm font-normal text-redpen">déconnecté</span>}
          </span>
          {showAnswered && <span aria-label={p.hasAnswered ? 'a répondu' : 'réfléchit'}>{p.hasAnswered ? '✅' : '🤔'}</span>}
          <span className="font-display text-xl font-bold tabular-nums">{p.score}</span>
        </li>
      ))}
    </ul>
  );
}

function shareLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/duel/${code}`;
}

function ShareButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = shareLink(code);
  return (
    <button
      type="button"
      className="btn btn-marker"
      onClick={async () => {
        const text = `Viens jouer à PvpMaths avec moi ! Code de la partie : ${code}`;
        if (navigator.share) {
          await navigator.share({ title: 'PvpMaths', text, url: link }).catch(() => undefined);
        } else {
          await navigator.clipboard?.writeText(`${text}\n${link}`).catch(() => undefined);
          setCopied(true);
        }
      }}
    >
      {copied ? 'Lien copié !' : 'Inviter quelqu’un'}
    </button>
  );
}

function Lobby({ vm }: { vm: DuelVM }) {
  const room = vm.room!;
  const { publicMode } = useApp();
  const otherUrl = vm.serverInfo?.urls[0];
  const online = publicMode;
  return (
    <div className="mt-2 grid gap-6 lg:grid-cols-2">
      <section className="sheet flex flex-col items-center gap-3 p-6 text-center">
        <p className="text-lg">Code de la partie</p>
        <p className="font-display text-5xl font-extrabold tracking-[0.3em] sm:text-[5.5rem] sm:leading-none">
          <span className="marker">{room.code}</span>
        </p>
        {online ? (
          <>
            <p className="max-w-[36ch] text-ink-soft">
              Envoie le lien à tes adversaires, ou donne-leur le code : dans PvpMaths, « Duel » puis « Rejoindre ».
            </p>
            <ShareButton code={room.code} />
          </>
        ) : (
          <p className="max-w-[36ch] text-ink-soft">
            Sur l’autre appareil, ouvre PvpMaths{otherUrl ? <> (ou <strong className="text-ink">{otherUrl}</strong> dans un navigateur)</> : null}, choisis
            {' '}« Duel » puis « Rejoindre ».
          </p>
        )}
        <h2 className="mt-4 self-start text-xl">Joueurs ({room.players.length})</h2>
        <div className="w-full text-left"><PlayerList players={room.players} /></div>
      </section>
      <section className="sheet flex flex-col gap-4 self-start p-5 sm:p-6">
        <h2 className="text-xl">Règles</h2>
        <SettingsForm value={room.settings} disabled={!vm.isHost} onChange={(s) => void vm.updateSettings(s)} />
        <p className="text-sm text-ink-soft">
          Bonne réponse : 100 points, plus un bonus si tu réponds vite. Trois bonnes réponses de suite : +20.
        </p>
        {vm.isHost ? (
          <button className="btn btn-primary" disabled={room.players.length < 2} onClick={() => void vm.start()}>
            {room.players.length < 2 ? 'En attente d’un autre joueur…' : 'Lancer le duel'}
          </button>
        ) : (
          <p className="rounded-xl bg-pen-light px-4 py-3 font-bold text-pen-dark">L’hôte va lancer la partie…</p>
        )}
      </section>
    </div>
  );
}

function Countdown({ seconds }: { seconds: number }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4" aria-live="assertive">
      <p className="text-xl font-bold">Prêts ?</p>
      <p key={seconds} className="pop-in font-display text-[8rem] font-extrabold leading-none">
        <span className="marker">{Math.max(1, seconds)}</span>
      </p>
    </div>
  );
}

// ------------------------------------------------------------------- manche
function Round({ vm }: { vm: DuelVM }) {
  const round = vm.round!;
  const room = vm.room!;
  const reveal = vm.reveal;
  const mine = vm.myResult;
  const shownValue = vm.myAnswer ?? vm.input.value;
  const state = reveal ? (mine?.correct ? 'correct' : 'wrong') : vm.myAnswer !== null ? 'sent' : 'idle';

  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr] lg:items-start lg:gap-8">
      <section className="sheet flex flex-col gap-5 p-5 sm:p-8">
        <div className="flex items-center justify-between font-bold">
          <span>Question {round.index} / {round.total}</span>
          {!reveal && <span className="tabular-nums">{Math.ceil(vm.roundRemaining / 1000)} s</span>}
        </div>
        {!reveal && <TimeBar remaining={vm.roundRemaining} total={round.durationMs} />}
        <QuestionView question={round.question} />
        {!round.question.choices && <AnswerDisplay value={shownValue} unit={round.question.unit} state={state} />}
        {!reveal && vm.myAnswer !== null && (
          <p className="text-center font-bold text-pen-dark">Réponse envoyée, on attend les autres…</p>
        )}
        {reveal && (
          <Correction
            correct={!!mine?.correct}
            expected={reveal.expected}
            unit={reveal.unit}
            explanation={reveal.explanation}
            title={mine?.correct ? `Juste ! +${mine.gained} points` : mine?.answer ? 'Raté !' : 'Pas de réponse à temps'}
          />
        )}
      </section>

      <section className="flex flex-col gap-4">
        {round.question.choices ? (
          <ChoicePad
            choices={round.question.choices}
            onPick={(i) => void vm.answer(String(i))}
            disabled={!vm.canAnswer}
            picked={vm.myAnswer !== null ? Number(vm.myAnswer) : null}
            correct={reveal ? round.question.choices.indexOf(reveal.expected) : null}
          />
        ) : (
          vm.canAnswer && <Keypad onKey={vm.input.press} allowComma={round.question.decimals > 0} />
        )}
        <div className="sheet p-4">
          <h2 className="mb-3 text-lg">Scores</h2>
          <PlayerList players={room.players} showAnswered={!reveal} compact />
        </div>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ podium
function Podium({ vm }: { vm: DuelVM }) {
  const ranking = vm.ranking ?? vm.room?.ranking ?? [];
  const winners = ranking.filter((r) => r.winner);
  return (
    <section className="sheet pop-in mx-auto mt-4 flex w-full max-w-xl flex-col gap-5 p-6 sm:p-8">
      <h2 className="text-center text-3xl">
        {winners.length === 1 ? <><span className="marker">{winners[0].pseudo}</span> gagne le duel !</> : winners.length > 1 ? 'Égalité au sommet !' : 'Partie terminée'}
      </h2>
      <ol className="flex flex-col gap-2">
        {ranking.map((r) => (
          <li key={r.id} className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 ${r.winner ? 'border-ink bg-marker-soft' : 'border-ink/15 bg-white'}`}>
            <span className="w-12 shrink-0 font-display text-xl font-extrabold">{r.winner ? '🏆' : r.rank === 1 ? '1er' : `${r.rank}e`}</span>
            <span className="text-2xl" aria-hidden>{r.avatar}</span>
            <span className="flex-1 font-bold">{r.pseudo}</span>
            <span className="text-sm text-ink-soft">{r.correctCount} juste{r.correctCount > 1 ? 's' : ''}</span>
            <span className="font-display text-2xl font-bold tabular-nums">{r.score}</span>
          </li>
        ))}
      </ol>
      <p className="text-center text-ink-soft">Les questions ratées ont été ajoutées à ton cahier d’erreurs.</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        {vm.isHost ? (
          <button className="btn btn-primary flex-1" onClick={() => void vm.rematch()}>Revanche</button>
        ) : (
          <p className="flex-1 self-center text-center font-bold text-pen-dark">L’hôte peut proposer une revanche.</p>
        )}
        <button className="btn btn-paper flex-1" onClick={() => void vm.leave()}>Quitter la partie</button>
      </div>
    </section>
  );
}
