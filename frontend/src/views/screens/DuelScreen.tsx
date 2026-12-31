import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../../viewmodels/AppViewModel';
import { DUEL_SKILLS, THEMES, clampLevel, isCulture, levelName, levelOptions, SKILL_FIELD } from '../../models/catalog';
import { AVENTURE, BATEAUX, JEU_A_PLUSIEURS, MENUS, MATHS } from '../../features';
import type { DuelPlayer, DuelSettings, Metier, ThemeKey } from '../../models/types';
import { useDuelVM, type DuelVM } from '../../viewmodels/useDuelVM';
import { AnswerDisplay } from '../components/AnswerDisplay';
import { ChoicePad } from '../components/ChoicePad';
import { OrderPad } from '../components/OrderPad';
import { Correction } from '../components/Correction';
import { Keypad, extraKey } from '../components/Keypad';
import { topicLevels, useSkillTopics } from '../../viewmodels/useSkillTopics';
import { QrCode } from '../components/QrCode';
import { QrScanner, duelCodeFrom } from '../components/QrScanner';
import { QuestionView } from '../components/QuestionView';
import { ErrorNote, Screen } from '../components/Screen';
import { TimeBar } from '../components/TimeBar';
import { TopBar } from '../components/TopBar';
import { useHideTabBar } from '../components/TabBar';
import { DuelSea } from '../components/DuelSea';
import { SeaLayout } from '../components/SeaLayout';
import { ROOMY, useMediaQuery, WIDE } from '../../viewmodels/useMediaQuery';
import { useCrewSea, useIslands } from '../../viewmodels/useCrewSea';
import { SeaRace } from '../components/SeaRace';

export function DuelScreen() {
  const { code = '' } = useParams<{ code?: string }>();
  const vm = useDuelVM(code);
  const islands = useIslands();
  const status = vm.room?.status;
  // en partie, pas de menu : on ne quitte pas un duel d'un toucher par erreur
  useHideTabBar(!!vm.room);
  // en arrivant dans le salon (après « Créer »), on repart du haut : le code et le QR code d'abord
  const roomCode = vm.room?.code;
  useEffect(() => {
    if (roomCode) window.scrollTo({ top: 0 });
  }, [roomCode]);

  const header = (
    <TopBar
      title={vm.room ? (vm.coop ? 'Équipage' : 'Partie') : 'Jouer à plusieurs'}
      back={vm.room ? '/duel' : false}
      onBack={() => void vm.leave()}
      right={
        <span className={`tag ${vm.connected ? 'bg-ok-light text-ok' : 'bg-redpen-light text-redpen'}`}>
          {vm.connected ? 'Connecté' : 'Hors ligne'}
        </span>
      }
    />
  );
  const errorNote = vm.error && (
    <div className="mb-4">
      <ErrorNote message={vm.error} action={<button className="btn btn-paper self-start" onClick={vm.clearError}>OK</button>} />
    </div>
  );

  // en partie : la régate sur toute la mer
  if (status === 'countdown' || status === 'question' || status === 'reveal' || status === 'finished') {
    return vm.coop
      ? <CrewAtSea vm={vm} metiers={islands.metiers} header={header} errorNote={errorNote} />
      : <DuelAtSea vm={vm} header={header} errorNote={errorNote} />;
  }
  return (
    <Screen wide>
      {header}
      {errorNote}
      {!vm.room && <Entrance vm={vm} islands={islands} />}
      {status === 'lobby' && <Lobby vm={vm} metiers={islands.metiers} />}
    </Screen>
  );
}

/** Le duel en régate : un bateau par joueur, une bouée par bonne réponse. */
function DuelAtSea({ vm, header, errorNote }: { vm: DuelVM; header: ReactNode; errorNote: ReactNode }) {
  const wide = useMediaQuery(WIDE);
  const roomy = useMediaQuery(ROOMY);
  const room = vm.room!;
  const status = room.status;
  const players = room.players;
  const sailors = useMemo(
    () => players.map((p) => ({ id: p.id, pseudo: p.pseudo, avatar: p.avatar, correct: p.correctCount, me: p.id === vm.me?.id })),
    [players, vm.me?.id],
  );
  // une régate par partie (revanche : on repart du ponton)
  const [regatta] = useState(() => `${room.code}:${Date.now()}`);
  const sceneKey = `${regatta}:${room.totalRounds}`;

  let panel: ReactNode = null;
  let deck: ReactNode = null;
  if (status === 'countdown') {
    panel = <Countdown seconds={Math.ceil(vm.countdownRemaining / 1000)} />;
  } else if (status === 'finished') {
    panel = <Podium vm={vm} />;
  } else if (vm.round) {
    [panel, deck] = roundParts(vm, roomy);
  }

  return (
    <SeaLayout
      wide={wide}
      scene={BATEAUX ? (insets) => <DuelSea sailors={sailors} rounds={room.totalRounds} sceneKey={sceneKey} insets={insets} /> : undefined}
      header={header}
      toast={errorNote}
      panel={panel}
      deck={deck}
      layoutKey={`${status}:${vm.round?.index ?? ''}`}
    />
  );
}

/** L'équipage : un seul bateau pour tous, face au poursuivant de l'île. */
function CrewAtSea({ vm, metiers, header, errorNote }: { vm: DuelVM; metiers: Metier[] | null; header: ReactNode; errorNote: ReactNode }) {
  const wide = useMediaQuery(WIDE);
  const roomy = useMediaQuery(ROOMY);
  const room = vm.room!;
  const status = room.status;
  const sea = useCrewSea(vm, metiers);
  const [voyage] = useState(() => `${room.code}:${Date.now()}`);

  let panel: ReactNode = null;
  let deck: ReactNode = null;
  if (status === 'countdown') {
    panel = <Countdown seconds={Math.ceil(vm.countdownRemaining / 1000)} crew={sea ? `Cap sur ${sea.island.nom} ! ${sea.rival ? `${sea.rival.icone} ${sea.rival.nom} est à vos trousses.` : ''}` : undefined} />;
  } else if (status === 'finished') {
    panel = <CrewArrival vm={vm} island={sea?.island.nom ?? 'l’île'} />;
  } else if (vm.round) {
    [panel, deck] = roundParts(vm, roomy);
  }

  return (
    <SeaLayout
      wide={wide}
      scene={BATEAUX ? (insets) => sea && (
        <SeaRace race={sea.race} island={sea.island} rival={sea.rival} sceneKey={`${voyage}:${room.totalRounds}`} label={sea.label} insets={insets} />
      ) : undefined}
      header={header}
      toast={errorNote}
      panel={panel}
      deck={deck}
      layoutKey={`${status}:${vm.round?.index ?? ''}`}
    />
  );
}

/** Ce que la manche change pour l'équipage, dit avec bonne humeur. */
function crewLine(found: number, of: number, move: number, rival?: string): string {
  if (move > 0) return found === of ? `Tout l’équipage a trouvé : on file !` : `${found} sur ${of} ont trouvé : ça suffit pour prendre de l’avance !`;
  if (move < 0) return `Personne n’a trouvé… ${rival ?? 'Le poursuivant'} se rapproche. Pas grave, on continue !`;
  return `${found} sur ${of} ont trouvé : le bateau garde son avance.`;
}

/** Les encouragements : un emoji pour les copains (jamais de texte libre). */
function Cheers({ vm }: { vm: DuelVM }) {
  return (
    <div className="flex items-center justify-center gap-1" role="group" aria-label="Encourager l’équipage">
      {['👏', '💪', '🔥', '😂', '🙌', '🤔'].map((e) => (
        <button key={e} type="button" className="btn btn-paper h-10 min-h-0 w-10 p-0 text-xl" onClick={() => void vm.cheer(e)} aria-label={`Envoyer ${e}`}>
          {e}
        </button>
      ))}
    </div>
  );
}

function CrewArrival({ vm, island }: { vm: DuelVM; island: string }) {
  const crew = vm.room?.crew;
  const rounds = vm.room?.totalRounds ?? 0;
  const sailors = vm.room?.players.length ?? 1;
  const title = !crew ? 'Terre !' : crew.gap > 0 ? `Terre en vue : ${island} !` : `${island}, de justesse !`;
  const detail = !crew
    ? ''
    : crew.caught === 0
      ? `${crew.rival?.nom ?? 'Le poursuivant'} ne vous a jamais rattrapés. Bravo l’équipage !`
      : `${crew.rival?.nom ?? 'Le poursuivant'} vous a rattrapés ${crew.caught === 1 ? 'une fois' : `${crew.caught} fois`}, mais vous êtes arrivés quand même.`;
  return (
    <section className="sheet pop-in mx-auto flex w-full max-w-xl flex-col gap-4 p-6 sm:p-8">
      <h2 className="text-center text-3xl"><span className="marker">{title}</span></h2>
      <p className="text-center">{detail}</p>
      {crew && (
        <p className="text-center font-bold">
          {crew.correct} bonne{crew.correct > 1 ? 's' : ''} réponse{crew.correct > 1 ? 's' : ''} sur {rounds * sailors} pour tout l’équipage
        </p>
      )}
      <ul className="flex flex-wrap justify-center gap-2">
        {(vm.room?.players ?? []).map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-full border-2 border-ink/15 bg-white px-3 py-1">
            <span className="text-xl" aria-hidden>{p.avatar}</span>
            <span className="font-bold">{p.pseudo}</span>
            <CheerBubble vm={vm} id={p.id} />
          </li>
        ))}
      </ul>
      <Cheers vm={vm} />
      <p className="text-center text-sm text-ink-soft">Chacun gagne de l’XP pour ses bonnes réponses, plus le bonus d’arrivée.{MENUS.erreurs && ' Les questions ratées vont dans ton cahier d’erreurs.'}</p>
      <div className="flex flex-col gap-3">
        {vm.isHost ? (
          <button className="btn btn-primary" onClick={() => void vm.rematch()}>Nouvelle traversée</button>
        ) : (
          <p className="self-center text-center font-bold text-pen-dark">L’hôte peut lancer une nouvelle traversée.</p>
        )}
        <button className="btn btn-paper" onClick={() => void vm.leave()}>Quitter l’équipage</button>
      </div>
    </section>
  );
}

/** Le dernier encouragement envoyé par ce joueur, qui s'envole. */
function CheerBubble({ vm, id }: { vm: DuelVM; id: number }) {
  const last = [...vm.cheers].reverse().find((c) => c.id === id);
  if (!last) return null;
  return <span key={last.key} className="cheer-pop text-xl" aria-label={`encouragement ${last.emoji}`}>{last.emoji}</span>;
}

// ------------------------------------------------------------------ entrée
/** Les menus des réglages, plus serrés que les champs ordinaires : tout tient sans faire défiler. */
const FIELD = 'field py-2 text-base';

function SettingsForm({ value, onChange, disabled, metiers }: {
  value: DuelSettings;
  onChange: (s: DuelSettings) => void;
  disabled?: boolean;
  metiers: Metier[] | null;
}) {
  const set = <K extends keyof DuelSettings>(k: K, v: DuelSettings[K]) => onChange({ ...value, [k]: v });
  const topicsOf = useSkillTopics();
  const topics = value.theme || isCulture(value.skill) ? [] : topicsOf(value.skill);
  const levels = topicLevels(topics, value.topic);
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-3">
      {/* l'équipage (un bateau pour tous, face à un poursuivant) n'a de sens qu'avec la course */}
      {BATEAUX && <div className="flex flex-col gap-1 col-span-2">
        <span id="mode-title" className="text-sm font-bold">On joue…</span>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="mode-title">
          {([
            ['duel', '⚔️ Duel', 'Chacun son bateau'],
            ['coop', '🤝 Équipage', 'Tous sur le même bateau'],
          ] as const).map(([k, label, hint]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={value.mode === k}
              disabled={disabled}
              className={`btn flex h-auto flex-col gap-0 px-2 py-2 leading-tight ${value.mode === k ? 'btn-marker' : 'btn-paper'}`}
              onClick={() => set('mode', k)}
            >
              <span>{label}</span>
              <span className="text-sm font-normal">{hint}</span>
            </button>
          ))}
        </div>
      </div>}
      {value.mode === 'coop' && (
        <label className="flex flex-col gap-1 col-span-2">
          <span className="text-sm font-bold">Destination</span>
          <select className={FIELD} disabled={disabled} value={value.island ?? ''} onChange={(e) => set('island', e.target.value || null)}>
            <option value="">Une île au hasard</option>
            {(metiers ?? []).map((m) => <option key={m.key} value={m.key}>{m.icone} {m.ile.nom}</option>)}
          </select>
          <span className="text-sm text-ink-soft">Un des poursuivants de l’île vous prendra en chasse.</span>
        </label>
      )}
      <label className="flex flex-col gap-1 col-span-2">
        <span className="text-sm font-bold">{SKILL_FIELD}</span>
        <select className={FIELD} disabled={disabled} value={value.skill} onChange={(e) => onChange({ ...value, skill: e.target.value as DuelSettings['skill'], topic: null })}>
          {DUEL_SKILLS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
      </label>
      {!isCulture(value.skill) && <label className="flex flex-col gap-1 col-span-2">
        <span className="text-sm font-bold">Thème</span>
        <select
          className={FIELD}
          disabled={disabled}
          value={value.theme ?? ''}
          onChange={(e) => onChange({ ...value, theme: (e.target.value || null) as ThemeKey | null, topic: null })}
        >
          <option value="">Tous les thèmes</option>
          {(Object.keys(THEMES) as ThemeKey[]).filter((k) => AVENTURE || k !== 'iles').map((k) => (
            <option key={k} value={k}>{THEMES[k].icon} {THEMES[k].label}</option>
          ))}
        </select>
        {value.theme && <span className="text-sm text-ink-soft">Uniquement des situations de ce thème, toutes notions confondues.</span>}
      </label>}
      {topics.length > 0 && <label className="flex flex-col gap-1 col-span-2">
        <span className="text-sm font-bold">Sous-thème</span>
        <select
          className={FIELD}
          disabled={disabled}
          value={value.topic ?? ''}
          onChange={(e) => {
            const topic = e.target.value || null;
            onChange({ ...value, topic, level: clampLevel(value.skill, value.level, topicLevels(topics, topic)) });
          }}
        >
          <option value="">Tous les sous-thèmes</option>
          {topics.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        {levels && levels.length < 5 && <span className="text-sm text-ink-soft">Ce sous-thème n’existe qu’à certaines difficultés.</span>}
      </label>}
      <label className="col-span-2 flex flex-col gap-1">
        <span className="text-sm font-bold">Difficulté</span>
        <select className={FIELD} disabled={disabled} value={clampLevel(value.skill, value.level, levels)} onChange={(e) => set('level', Number(e.target.value))}>
          {levelOptions(value.skill, levels).map(([l, name]) => <option key={l} value={l}>{name}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-bold">Questions</span>
        <select className={FIELD} disabled={disabled} value={value.rounds} onChange={(e) => set('rounds', Number(e.target.value))}>
          {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
    </div>
  );
}

function Entrance({ vm, islands }: { vm: DuelVM; islands: ReturnType<typeof useIslands> }) {
  const [settings, setSettings] = useState<DuelSettings>({ skill: 'mayotte', level: 2, rounds: 10, theme: null, mode: 'duel', island: null });
  // en équipage, on part par défaut vers l'île où mon bateau est amarré
  const pick = (s: DuelSettings) => setSettings(s.mode === 'coop' && settings.mode !== 'coop' && !s.island ? { ...s, island: islands.dock } : s);
  // deux onglets : rejoindre (le plus fréquent, et court) d'abord, créer ensuite
  const [tab, setTab] = useState<'join' | 'create'>('join');
  const tabs: ['join' | 'create', string][] = [['join', 'Rejoindre'], ['create', 'Créer']];
  return (
    <div className="mx-auto mt-1 flex w-full max-w-2xl flex-col gap-3">
      <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Jouer à plusieurs">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`panel-${key}`}
            className={`btn min-w-0 px-2 ${tab === key ? 'btn-primary' : 'btn-paper'}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'create' && <section id="panel-create" role="tabpanel" aria-labelledby="tab-create" className="sheet flex flex-col gap-3 p-4 sm:p-6">
        <SettingsForm value={settings} onChange={pick} metiers={islands.metiers} />
        <p className="text-sm text-ink-soft">Le temps de réponse s’adapte à chaque question : {MATHS ? 'plus long pour un problème que pour une table' : 'plus long pour un calcul ou une date à classer que pour un QCM'}.</p>
        <button className="btn btn-primary" disabled={!vm.connected} onClick={() => void vm.create(settings)}>
          {settings.mode === 'coop' ? 'Former l’équipage' : 'Créer la partie'}
        </button>
      </section>}
      {tab === 'join' && <section id="panel-join" role="tabpanel" aria-labelledby="tab-join" className="sheet flex flex-col gap-3 p-4 sm:p-6">
        <p className="text-ink-soft">Le code à 4 caractères est sur l’écran de l’hôte.</p>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void vm.join();
          }}
        >
          <input
            className="field py-2 text-center font-display text-3xl font-bold uppercase tracking-[0.4em]"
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
        <ScanToJoin vm={vm} />
        <div className="border-t-2 border-ink/10 pt-3 text-ink-soft">
          <Link to="/ecran" className="btn btn-paper hidden w-full lg:flex">📺 Diffuser sur cet écran</Link>
          <p className="text-sm lg:hidden">📺 Sur la TV ou l’ordinateur : ouvre <strong className="break-all text-ink">{window.location.host}/#/ecran</strong>, chacun joue avec son téléphone.</p>
        </div>
      </section>}
    </div>
  );
}

// ------------------------------------------------------------------- salon
function PlayerList({ players, showAnswered = false, compact = false, scores = true, vm }: {
  players: DuelPlayer[];
  showAnswered?: boolean;
  compact?: boolean;
  /** En équipage, pas de scores individuels : on avance ensemble. */
  scores?: boolean;
  vm?: DuelVM;
}) {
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
          {vm && <CheerBubble vm={vm} id={p.id} />}
          {showAnswered && <span aria-label={p.hasAnswered ? 'a répondu' : 'réfléchit'}>{p.hasAnswered ? '✅' : '🤔'}</span>}
          {/* c'est le nombre de bonnes réponses qui fait gagner : sans les bateaux pour le montrer, on l'écrit */}
          {scores && !BATEAUX && compact && <span className="whitespace-nowrap text-sm text-ink-soft tabular-nums">{p.correctCount} juste{p.correctCount > 1 ? 's' : ''}</span>}
          {scores && <span className="font-display text-xl font-bold tabular-nums">{p.score}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Rejoindre en scannant le QR code de l'hôte, sans quitter l'appli (et donc sans perdre son profil). */
function ScanToJoin({ vm }: { vm: DuelVM }) {
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn btn-paper" disabled={!vm.connected} onClick={() => { setBad(false); setOpen(true); }}>
        📷 Scanner le QR code
      </button>
    );
  }
  return (
    <>
      <QrScanner
        onClose={() => setOpen(false)}
        onResult={(text) => {
          const code = duelCodeFrom(text);
          setOpen(false);
          if (!code) return setBad(true);
          vm.setJoinCode(code);
          void vm.join(code);
        }}
      />
      {bad && <p className="font-bold text-redpen" role="alert">Ce QR code n’est pas celui d’une partie AnliQuiz.</p>}
    </>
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
        const text = `Viens jouer à AnliQuiz avec moi ! Code de la partie : ${code}`;
        if (navigator.share) {
          await navigator.share({ title: 'AnliQuiz', text, url: link }).catch(() => undefined);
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

function Lobby({ vm, metiers }: { vm: DuelVM; metiers: Metier[] | null }) {
  const room = vm.room!;
  const { publicMode } = useApp();
  const otherUrl = vm.serverInfo?.urls[0];
  const online = publicMode;
  if (vm.onScreen) {
    return (
      <section className="sheet mt-2 flex flex-col items-center gap-4 p-6 text-center">
        <span className="text-5xl" aria-hidden>{vm.me?.avatar}</span>
        <h2 className="text-2xl">Tu es dans la partie !</h2>
        <p className="rounded-xl bg-pen-light px-4 py-3 font-bold text-pen-dark" role="status">
          {room.screen?.connected ? '📺 Regarde le grand écran : elle va bientôt commencer.' : 'Le grand écran est déconnecté, il va revenir…'}
        </p>
        <p className="text-ink-soft">Tu répondras ici, sur ton téléphone. Le plus de bonnes réponses gagne ; à égalité, les plus rapides passent devant.</p>
        <Cheers vm={vm} />
      </section>
    );
  }
  const link = online ? shareLink(room.code) : otherUrl ? `${otherUrl.replace(/\/$/, '')}/#/duel/${room.code}` : null;
  return (
    <div className="mx-auto mt-1 flex w-full max-w-2xl flex-col gap-3">
      <section className="sheet flex flex-col gap-3 p-4 sm:p-6">
        {/* le code et le QR code côte à côte : visibles sans faire défiler, même sur un petit téléphone */}
        <div className="flex items-center gap-4">
          {link && <QrCode text={link} size={140} className="h-32 w-32 shrink-0 sm:h-40 sm:w-40" label={`QR code pour rejoindre la partie ${room.code}`} />}
          <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
            <p className="text-sm text-ink-soft">Code de la partie</p>
            <p className="whitespace-nowrap font-display text-4xl font-extrabold tracking-[0.15em] sm:text-6xl"><span className="marker">{room.code}</span></p>
            {online && <ShareButton code={room.code} />}
          </div>
        </div>
        <p className="text-sm text-ink-soft">
          {online
            ? <>Les autres scannent depuis AnliQuiz (« {JEU_A_PLUSIEURS} » → « 📷 Scanner »), ou tapent le code.</>
            : <>Sur l’autre appareil : AnliQuiz{otherUrl ? <> (ou <strong className="text-ink">{otherUrl}</strong>)</> : null}, « {JEU_A_PLUSIEURS} » → « Rejoindre ».</>}
        </p>
        <h2 className="text-lg">Joueurs ({room.players.length})</h2>
        <PlayerList players={room.players} scores={false} vm={vm} compact />
        <Cheers vm={vm} />
        <RulesPanel vm={vm} metiers={metiers} />
        {vm.isHost ? (
          <button className="btn btn-primary" disabled={room.players.length < 2} onClick={() => void vm.start()}>
            {room.players.length < 2 ? 'En attente d’un autre joueur…' : vm.coop ? 'Larguer les amarres' : 'Lancer la partie'}
          </button>
        ) : (
          <p className="rounded-xl bg-pen-light px-4 py-3 font-bold text-pen-dark">L’hôte va lancer la partie…</p>
        )}
      </section>
    </div>
  );
}

/** Les règles en une ligne ; l'hôte les déplie pour les changer. */
function RulesPanel({ vm, metiers }: { vm: DuelVM; metiers: Metier[] | null }) {
  const room = vm.room!;
  const [open, setOpen] = useState(false);
  const s = room.settings;
  const skill = DUEL_SKILLS.find((d) => d.key === s.skill)?.label ?? s.skill;
  const topicsOf = useSkillTopics();
  const topic = topicsOf(s.skill).find((x) => x.key === s.topic)?.label;
  const theme = s.theme ? ` · ${THEMES[s.theme].label}` : topic ? ` · ${topic}` : '';
  const summary = `${skill}${theme} · ${levelName(s.skill, s.level)} · ${s.rounds} questions`;
  const how = vm.coop
    ? 'Tout le monde répond à la même question. Si au moins la moitié de l’équipage trouve, le bateau prend de l’avance ; si personne ne trouve, le poursuivant se rapproche. Et même rattrapés, on arrive toujours à l’île !'
    : `${BATEAUX ? 'Chaque bonne réponse fait avancer ton bateau d’une bouée : le plus avancé gagne.' : 'Le plus de bonnes réponses gagne.'} À égalité, les points départagent (100 par bonne réponse, plus un bonus si tu réponds vite et +20 pour trois bonnes réponses de suite).`;
  return (
    <div className="rounded-2xl bg-pen-light/60 p-3">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-sm"><strong>Règles :</strong> {summary}</p>
        {vm.isHost && (
          <button type="button" className="btn btn-paper min-h-0 shrink-0 px-3 py-1 text-sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? 'Fermer' : 'Modifier'}
          </button>
        )}
      </div>
      {open && vm.isHost && (
        <div className="mt-3 flex flex-col gap-3">
          <SettingsForm value={s} metiers={metiers} onChange={(next) => void vm.updateSettings(next)} />
          <p className="text-sm text-ink-soft">{how}</p>
        </div>
      )}
    </div>
  );
}

function Countdown({ seconds, crew }: { seconds: number; crew?: string }) {
  return (
    <div className="page-card flex flex-col items-center justify-center gap-2 p-6" aria-live="assertive">
      {crew && <p className="text-center text-lg">{crew}</p>}
      <p className="text-xl font-bold">Prêts ?</p>
      <p key={seconds} className="pop-in font-display text-[8rem] font-extrabold leading-none">
        <span className="marker">{Math.max(1, seconds)}</span>
      </p>
    </div>
  );
}

// ------------------------------------------------------------------- manche
function roundParts(vm: DuelVM, roomy: boolean): [ReactNode, ReactNode] {
  const round = vm.round!;
  const room = vm.room!;
  const reveal = vm.reveal;
  const mine = vm.myResult;
  const shownValue = vm.myAnswer ?? vm.input.value;
  const state = reveal ? (mine?.correct ? 'correct' : 'wrong') : vm.myAnswer !== null ? 'sent' : 'idle';

  const panel = (
    <>
      <section key={round.index} className="page-card float-in flex flex-col gap-4 p-4 sm:p-6">
        <div className="flex items-center justify-between font-bold">
          <span>Question {round.index} / {round.total}</span>
          {!reveal && <span className="tabular-nums">{Math.ceil(vm.roundRemaining / 1000)} s</span>}
        </div>
        {!reveal && <TimeBar remaining={vm.roundRemaining} total={round.durationMs} />}
        <QuestionView question={round.question} size={reveal ? 'muted' : roomy ? 'normal' : 'compact'} />
        {!round.question.choices && !round.question.order && <AnswerDisplay value={shownValue} unit={round.question.unit} state={state} />}
        {!reveal && vm.myAnswer !== null && (
          <p className="text-center font-bold text-pen-dark">Réponse envoyée, on attend les autres…</p>
        )}
        {reveal && (
          <Correction
            correct={!!mine?.correct}
            expected={reveal.expected}
            unit={reveal.unit}
            explanation={reveal.explanation}
            title={vm.coop
              ? (mine?.correct ? 'Juste ! Un coup de rame pour l’équipage' : mine?.answer ? 'Raté, l’équipage est là !' : 'Pas de réponse à temps')
              : (mine?.correct ? `Juste ! +${mine.gained} points` : mine?.answer ? 'Raté !' : 'Pas de réponse à temps')}
          />
        )}
        {reveal?.crew && (
          <p className="rounded-xl bg-pen-light px-3 py-2 text-center font-bold text-pen-dark" role="status">
            {crewLine(reveal.crew.found, reveal.crew.of, reveal.crew.move, room.crew?.rival?.nom)}
          </p>
        )}
      </section>
      {round.question.choices && !vm.canAnswer && (
        <ChoicePad
          choices={round.question.choices}
          onPick={() => undefined}
          disabled
          picked={vm.myAnswer !== null ? Number(vm.myAnswer) : null}
          correct={reveal ? round.question.choices.indexOf(reveal.expected) : null}
        />
      )}
      {round.question.order && !vm.canAnswer && (
        <OrderPad items={round.question.order} onSubmit={() => undefined} disabled given={vm.myAnswer} expected={reveal?.expected ?? null} />
      )}
      <div className="page-card p-3">
        <h2 className="sr-only">{vm.coop ? 'L’équipage' : 'Scores'}</h2>
        {vm.onScreen
          ? <p className="text-center font-bold">📺 Les scores sont sur le grand écran</p>
          : <PlayerList players={room.players} showAnswered={!reveal} compact scores={!vm.coop} vm={vm} />}
        {(reveal || vm.myAnswer !== null) && <div className="mt-2"><Cheers vm={vm} /></div>}
      </div>
    </>
  );
  const deck = vm.canAnswer ? (
    round.question.choices ? (
      <ChoicePad choices={round.question.choices} onPick={(i) => void vm.answer(String(i))} disabled={false} picked={null} correct={null} />
    ) : round.question.order ? (
      <OrderPad items={round.question.order} onSubmit={(a) => void vm.answer(a)} />
    ) : (
      <Keypad onKey={vm.input.press} allowComma={round.question.decimals > 0} extra={extraKey(round.question)} compact />
    )
  ) : null;
  return [panel, deck];
}

// ------------------------------------------------------------------ podium
function Podium({ vm }: { vm: DuelVM }) {
  const ranking = vm.ranking ?? vm.room?.ranking ?? [];
  const winners = ranking.filter((r) => r.winner);
  return (
    <section className="sheet pop-in mx-auto flex w-full max-w-xl flex-col gap-5 p-6 sm:p-8">
      <h2 className="text-center text-3xl">
        {winners.length === 1 ? <><span className="marker">{winners[0].pseudo}</span> gagne la partie !</> : winners.length > 1 ? 'Égalité au sommet !' : 'Partie terminée'}
      </h2>
      <ol className="flex flex-col gap-2">
        {ranking.map((r) => (
          <li key={r.id} className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 ${r.winner ? 'border-marker bg-marker-soft' : 'border-ink/15 bg-white'}`}>
            <span className="w-12 shrink-0 font-display text-xl font-extrabold">{r.winner ? '🏆' : r.rank === 1 ? '1er' : `${r.rank}e`}</span>
            <span className="text-2xl" aria-hidden>{r.avatar}</span>
            <span className="min-w-0 flex-1 truncate font-bold">{r.pseudo}</span>
            <span className="flex shrink-0 flex-col items-end leading-tight">
              <span className="whitespace-nowrap font-display text-xl font-bold">{r.correctCount} juste{r.correctCount > 1 ? 's' : ''}</span>
              <span className="whitespace-nowrap text-sm tabular-nums text-ink-soft">{r.score} pts</span>
            </span>
          </li>
        ))}
      </ol>
      {MENUS.erreurs && <p className="text-center text-ink-soft">Les questions ratées ont été ajoutées à ton cahier d’erreurs.</p>}
      <div className="flex flex-col gap-3">
        {vm.isHost ? (
          <button className="btn btn-primary flex-1" onClick={() => void vm.rematch()}>Revanche</button>
        ) : (
          <p className="flex-1 self-center text-center font-bold text-pen-dark">{vm.onScreen ? 'Pour rejouer, ça se passe sur le grand écran.' : 'L’hôte peut proposer une revanche.'}</p>
        )}
        <button className="btn btn-paper flex-1" onClick={() => void vm.leave()}>Quitter la partie</button>
      </div>
    </section>
  );
}
