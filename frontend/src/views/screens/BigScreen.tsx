import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DUEL_SKILLS, THEMES, clampLevel, isCulture, levelOptions, SKILL_FIELD } from '../../models/catalog';
import { topicLevels, useSkillTopics } from '../../viewmodels/useSkillTopics';
import { JEU_A_PLUSIEURS } from '../../features';
import type { DuelPlayer, DuelSettings, RankingEntry, ThemeKey } from '../../models/types';
import { sfx } from '../../services/sfx';
import { useScreenVM, type ScreenVM } from '../../viewmodels/useScreenVM';
import { FondLagon } from '../components/Lagon';
import { QrCode } from '../components/QrCode';
import { QuestionView } from '../components/QuestionView';
import { TimeBar } from '../components/TimeBar';

const MAX_PLAYERS = 12;

/**
 * La partie sur grand écran (PC, TV) : on rejoint avec son téléphone, tout le monde regarde l'écran.
 * Toute l'app est dimensionnée en `rem` : ici le `rem` suit la taille de l'écran, pour rester lisible de loin.
 */
export function BigScreen() {
  const vm = useScreenVM();
  const navigate = useNavigate();
  useScreenSize();
  const status = vm.room?.status;
  const playing = status === 'countdown' || status === 'question' || status === 'reveal';
  useAwake(playing);

  const quit = async () => {
    if (vm.room?.players.length && !window.confirm('Arrêter la partie pour tout le monde ?')) return;
    await vm.close();
    if (document.fullscreenElement) void document.exitFullscreen();
    navigate('/');
  };

  return (
    <main className="big-screen">
      <FondLagon />
      <header className="flex items-center justify-between gap-4">
        <p className="font-display text-2xl font-extrabold">Anli<span className="marker">Quiz</span></p>
        {vm.round && playing && <p className="font-display text-xl font-bold">Question {vm.round.index} / {vm.round.total}</p>}
        <div className="flex items-center gap-2">
          {vm.room && status !== 'lobby' && <span className="tag bg-marker-soft text-ink">Partie {vm.room.code}</span>}
          <SoundButton />
          <FullscreenButton />
          <button type="button" className="btn btn-ghost big-tool" onClick={() => void quit()}>Quitter</button>
        </div>
      </header>
      {!vm.connected && vm.room && <p className="rounded-xl bg-marker px-4 py-1 text-center font-bold" role="status">Connexion perdue, je reviens dans la partie…</p>}
      {vm.error && <p className="rounded-xl bg-redpen-light px-4 py-1 text-center font-bold text-redpen" role="alert">{vm.error}</p>}
      <div className="big-body">
        {!vm.room && <p className="m-auto text-xl text-ink-soft">Je prépare la partie…</p>}
        {vm.room && status === 'lobby' && <Lobby vm={vm} />}
        {status === 'countdown' && (
          <div className="m-auto text-center" aria-live="assertive">
            <p className="text-2xl font-bold">Prêts ? Regardez l’écran !</p>
            <p key={Math.ceil(vm.countdownRemaining / 1000)} className="pop-in font-display text-[11rem] font-extrabold leading-none">
              <span className="marker">{Math.max(1, Math.ceil(vm.countdownRemaining / 1000))}</span>
            </p>
          </div>
        )}
        {status === 'question' && vm.round && <Question vm={vm} />}
        {status === 'reveal' && vm.reveal && <Reveal vm={vm} />}
        {status === 'finished' && <Podium vm={vm} />}
      </div>
    </main>
  );
}

// ------------------------------------------------------------------- salon
function Lobby({ vm }: { vm: ScreenVM }) {
  const room = vm.room!;
  const link = `${window.location.origin}${window.location.pathname}#/duel/${room.code}`;
  const n = room.players.length;
  const missing = 2 - n;
  return (
    <div className="grid flex-1 grid-cols-[auto_minmax(0,1fr)] gap-8">
      <section className="sheet flex flex-col items-center justify-center gap-2 p-4 text-center">
        <h1 className="text-2xl">Rejoins la partie</h1>
        <QrCode text={link} size={240} className="h-[13rem] w-[13rem]" label={`QR code pour rejoindre la partie ${room.code}`} />
        <p>Scanne avec ton téléphone, ou va sur<br /><strong>{window.location.host}</strong>, puis « {JEU_A_PLUSIEURS} »</p>
        <p className="font-display text-5xl font-extrabold tracking-[0.2em]"><span className="marker">{room.code}</span></p>
      </section>
      <section className="flex min-w-0 flex-col gap-4">
        <h2 className="text-xl">{n === 0 ? 'En attente des joueurs…' : `${n} joueur${n > 1 ? 's' : ''} sur ${MAX_PLAYERS}`}</h2>
        <ul className="grid flex-1 grid-cols-4 content-start gap-2">
          {room.players.map((p) => (
            <li key={p.id} className="pop-in relative flex min-w-0 flex-col items-center rounded-xl bg-white px-2 pb-1">
              <span className={n > 8 ? 'text-2xl' : 'text-3xl'} aria-hidden>{p.avatar}</span>
              <span className="max-w-full truncate font-bold">{p.pseudo}</span>
              <Cheer vm={vm} id={p.id} />
            </li>
          ))}
        </ul>
        <Rules settings={room.settings} onChange={(s) => void vm.updateSettings(s)} />
        <button type="button" className="btn btn-primary text-xl" disabled={missing > 0 || !vm.connected} onClick={() => void vm.start()}>
          {missing > 0 ? `Il manque ${missing} joueur${missing > 1 ? 's' : ''}` : 'Lancer la partie'}
        </button>
      </section>
    </div>
  );
}

function Rules({ settings, onChange }: { settings: DuelSettings; onChange: (s: Partial<DuelSettings>) => void }) {
  const themes = (Object.keys(THEMES) as ThemeKey[]).filter((k) => k !== 'iles');
  // la colonne « Thème » propose d'abord les sous-thèmes de la notion (« s:clé »), puis les thèmes de situations
  const topicsOf = useSkillTopics();
  const topics = isCulture(settings.skill) ? [] : topicsOf(settings.skill);
  const levels = settings.theme ? null : topicLevels(topics, settings.topic);
  const themeValue = settings.theme ?? (settings.topic ? `s:${settings.topic}` : '');
  const pickTheme = (v: string) => {
    if (v.startsWith('s:')) {
      const topic = v.slice(2);
      onChange({ topic, theme: null, level: clampLevel(settings.skill, settings.level, topicLevels(topics, topic)) });
    } else onChange({ theme: (v || null) as ThemeKey | null, topic: null });
  };
  return (
    <div className="grid grid-cols-[1.7fr_1.4fr_1.3fr_1fr] gap-2">
      <Pick label={SKILL_FIELD} value={settings.skill} options={DUEL_SKILLS.map((s) => [s.key, s.label])} onPick={(v) => onChange({ skill: v as DuelSettings['skill'], topic: null })} />
      <Pick
        label="Thème"
        value={isCulture(settings.skill) ? '' : themeValue}
        options={isCulture(settings.skill) ? [['', 'Mayotte']] : [
          ['', 'Tous'],
          ...topics.map((t): [string, string] => [`s:${t.key}`, t.label]),
          ...themes.map((k): [string, string] => [k, `Situations : ${THEMES[k].label}`]),
        ]}
        onPick={pickTheme}
      />
      <Pick label="Difficulté" value={clampLevel(settings.skill, settings.level, levels)} options={levelOptions(settings.skill, levels)} onPick={(v) => onChange({ level: Number(v) })} />
      <Pick label="Questions" value={settings.rounds} options={[5, 10, 15, 20].map((r) => [r, String(r)])} onPick={(v) => onChange({ rounds: Number(v) })} />
    </div>
  );
}

function Pick({ label, value, options, onPick }: {
  label: string;
  value: string | number;
  options: [string | number, string][];
  onPick: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 flex-col">
      <span className="text-sm font-bold">{label}</span>
      <select className="field min-h-0 w-full px-2 py-1 text-sm" value={value} onChange={(e) => onPick(e.target.value)}>
        {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </label>
  );
}

// ------------------------------------------------------------------- manche
function Question({ vm }: { vm: ScreenVM }) {
  const round = vm.round!;
  const players = [...vm.room!.players].sort((a, b) => a.id - b.id); // ordre fixe : seules les coches bougent
  const seconds = Math.ceil(vm.roundRemaining / 1000);
  const q = round.question;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center gap-4">
        <TimeBar remaining={vm.roundRemaining} total={round.durationMs} />
        <span className={`w-[4ch] shrink-0 text-right font-display text-3xl font-extrabold tabular-nums ${seconds <= 5 ? 'text-redpen' : ''}`}>{seconds}</span>
      </div>
      <section key={round.index} className="sheet pop-in flex flex-1 flex-col items-center justify-center gap-5 p-4">
        <QuestionView question={q} />
        {q.visual?.kind === 'droite' && <p className="text-lg text-ink-soft">La droite graduée est sur ton téléphone.</p>}
        {q.choices && (
          <ol className="flex flex-wrap justify-center gap-4">
            {q.choices.map((c, i) => (
              <li key={i} className="flex max-w-full items-center gap-3 rounded-xl bg-white px-4 py-2 font-display text-xl font-bold">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marker text-lg" aria-hidden>{i + 1}</span>
                <span className="min-w-0 break-words">{c}</span>
              </li>
            ))}
          </ol>
        )}
        {q.order && (
          <>
            <ul className="flex flex-wrap justify-center gap-4">
              {q.order.map((c, i) => (
                <li key={i} className="max-w-full rounded-xl border-2 border-dashed border-ink/30 bg-white px-4 py-2 font-display text-xl font-bold">
                  <span className="break-words">{c}</span>
                </li>
              ))}
            </ul>
            <p className="text-lg text-ink-soft">Range-les dans l’ordre sur ton téléphone.</p>
          </>
        )}
      </section>
      <ul className="flex flex-wrap justify-center gap-2" aria-label="Qui a répondu">
        {players.map((p) => (
          <li key={p.id} className={`relative flex items-center gap-2 rounded-full border-2 px-3 py-1 font-bold ${p.hasAnswered ? 'border-ok bg-ok-light' : 'border-ink/20 bg-white'} ${p.connected ? '' : 'opacity-40'}`}>
            <span aria-hidden>{p.avatar}</span>
            <span className="max-w-[9ch] truncate">{p.pseudo}</span>
            <span aria-label={p.hasAnswered ? 'a répondu' : 'réfléchit'}>{p.hasAnswered ? '✓' : '…'}</span>
            <Cheer vm={vm} id={p.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Reveal({ vm }: { vm: ScreenVM }) {
  const reveal = vm.reveal!;
  const players = vm.room!.players; // déjà classés par le serveur
  const found = reveal.results.filter((r) => r.correct).length;
  return (
    <div className="grid flex-1 grid-cols-2 gap-6">
      <section className="sheet pop-in flex min-w-0 flex-col justify-center gap-4 p-5">
        <p className="text-lg text-ink-soft">{reveal.prompt}</p>
        <p className="text-lg font-bold">La bonne réponse est</p>
        <p className="font-display text-4xl font-extrabold">
          <span className={`mt-1 inline-block rounded-xl bg-ok-light px-3 leading-tight text-ok ${reveal.expected.length > 12 ? 'text-4xl' : ''}`}>{reveal.expected}{reveal.unit ? ` ${reveal.unit}` : ''}</span>
        </p>
        <div className="flex flex-col gap-1 border-t-2 border-ink/10 pt-3">
          {reveal.explanation.slice(0, 4).map((line, i) => <p key={i}>{line}</p>)}
        </div>
      </section>
      <section className="flex min-w-0 flex-col gap-3">
        <h2 className="text-xl">{found === 0 ? 'Personne n’a trouvé' : found === 1 ? 'Un joueur a trouvé !' : `${found} joueurs ont trouvé !`}</h2>
        <ol className={`grid content-start gap-2 ${players.length > 6 ? 'grid-cols-2' : ''}`}>
          {players.map((p) => <ScoreRow key={p.id} p={p} vm={vm} result={reveal.results.find((r) => r.id === p.id)} small={players.length > 6} />)}
        </ol>
      </section>
    </div>
  );
}

function ScoreRow({ p, vm, result, small }: { p: DuelPlayer; vm: ScreenVM; result?: { correct: boolean; gained: number }; small: boolean }) {
  return (
    <li className={`relative flex min-w-0 items-center gap-2 rounded-xl border-2 px-3 py-1 ${result?.correct ? 'border-ok bg-ok-light' : 'border-ink/15 bg-white'} ${p.connected ? '' : 'opacity-50'}`}>
      <span className="text-xl" aria-hidden>{p.avatar}</span>
      <span className="min-w-0 flex-1 truncate font-bold">{p.pseudo}</span>
      {!small && result?.correct && <span className="font-bold text-ok">+{result.gained}</span>}
      <span className="whitespace-nowrap font-display text-lg font-bold tabular-nums">{p.correctCount} juste{p.correctCount > 1 ? 's' : ''}</span>
      <Cheer vm={vm} id={p.id} />
    </li>
  );
}

// ------------------------------------------------------------------ podium
function Podium({ vm }: { vm: ScreenVM }) {
  const ranking = vm.ranking ?? [];
  const winners = ranking.filter((r) => r.winner);
  const top = ranking.slice(0, 3);
  // 2e à gauche, 1er au centre, 3e à droite
  const steps = [top[1], top[0], top[2]].filter((r): r is RankingEntry => !!r);
  const height = ['h-[8rem]', 'h-[5.5rem]', 'h-[4rem]'];
  return (
    <div className="flex flex-1 flex-col gap-4">
      <h1 className="text-center text-3xl">
        {winners.length === 1 ? <><span className="marker">{winners[0].pseudo}</span> gagne la partie !</> : winners.length > 1 ? 'Égalité au sommet !' : 'Partie terminée !'}
      </h1>
      <div className="flex flex-1 items-end justify-center gap-10">
        <ol className="flex items-end gap-3">
          {steps.map((r) => (
            <li key={r.id} className="podium-step relative flex w-[10rem] flex-col items-center text-center">
              <span className="text-5xl" aria-hidden>{r.avatar}</span>
              <span className="max-w-full truncate font-display text-xl font-bold">{r.pseudo}</span>
              <span>{r.correctCount} juste{r.correctCount > 1 ? 's' : ''} · {r.score} pts</span>
              <span className={`mt-1 flex w-full items-start justify-center rounded-t-3xl pt-2 font-display text-4xl font-extrabold ${height[Math.min(r.rank, 3) - 1]} ${r.winner ? 'bg-marker' : 'bg-pen-light'}`}>
                {r.rank}
              </span>
              <Cheer vm={vm} id={r.id} />
            </li>
          ))}
        </ol>
        {ranking.length > 3 && (
          <ol className="flex w-[17rem] flex-col gap-1 self-center text-sm" start={4}>
            {ranking.slice(3).map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-xl border-2 border-ink/15 bg-white px-3">
                <span className="w-[2ch] font-display font-bold">{r.rank}</span>
                <span aria-hidden>{r.avatar}</span>
                <span className="min-w-0 flex-1 truncate font-bold">{r.pseudo}</span>
                <span className="whitespace-nowrap tabular-nums">{r.correctCount} juste{r.correctCount > 1 ? 's' : ''}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <button type="button" className="btn btn-primary mx-auto px-10 text-xl" autoFocus disabled={!vm.connected} onClick={() => void vm.rematch()}>Rejouer</button>
    </div>
  );
}

/** Un encouragement envoyé depuis un téléphone s'envole au-dessus du joueur. */
function Cheer({ vm, id }: { vm: ScreenVM; id: number }) {
  const last = [...vm.cheers].reverse().find((c) => c.id === id);
  if (!last) return null;
  return <span key={last.key} className="cheer-pop absolute -right-2 -top-3 text-2xl" aria-hidden>{last.emoji}</span>;
}

// ------------------------------------------------------------------ l'écran
function SoundButton() {
  const [muted, setMuted] = useState(sfx.muted);
  useEffect(() => sfx.subscribe(setMuted), []);
  return (
    <button type="button" className="btn btn-ghost big-tool" aria-pressed={!muted} onClick={() => sfx.setMuted(!muted)}>
      {muted ? 'Son coupé' : 'Son activé'}
    </button>
  );
}

function FullscreenButton() {
  const [on, setOn] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const update = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  if (!document.fullscreenEnabled) return null;
  return (
    <button type="button" className="btn btn-ghost big-tool" onClick={() => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>
      {on ? 'Quitter le plein écran' : 'Plein écran'}
    </button>
  );
}

/** Le `rem` suit l'écran : 33 px en 1080p, 24 px sur un portable. */
function useScreenSize() {
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.fontSize;
    root.style.fontSize = 'max(12px, min(1.75vw, 3.1vh))';
    return () => {
      root.style.fontSize = before;
    };
  }, []);
}

/** Pas de veille pendant la partie, quand le navigateur sait l'empêcher. */
function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let off = false;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then((l) => {
        if (off) void l.release();
        else lock = l;
      }).catch(() => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      off = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release();
    };
  }, [on]);
}
