import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AVENTURE } from '../../features';
import type { ChallengeList, ChallengeSummary, FriendCard } from '../../models/types';
import { challengeLabel } from './ChallengeScreen';
import { lastPlayed, useFriendsVM, type FriendsVM } from '../../viewmodels/useFriendsVM';
import { ExpeditionInvites } from '../components/ExpeditionInvites';
import { ErrorNote, Screen } from '../components/Screen';
import { TopBar } from '../components/TopBar';

/** Mes amis : mon code à donner, ajouter un ami avec le sien, les demandes reçues, la liste des amis. */
export function FriendsScreen() {
  const vm = useFriendsVM();
  const s = vm.state;
  return (
    <Screen>
      <TopBar title="Mes amis" back="/moi" fromHistory />
      {vm.error && <ErrorNote message={vm.error} />}
      {s && (
        <div className="flex flex-col gap-5">
          {AVENTURE && <ExpeditionInvites />}
          {vm.challenges && <Challenges list={vm.challenges} />}

          {s.recues.length > 0 && (
            <section aria-labelledby="recues-title">
              <h2 id="recues-title" className="mb-2 text-lg">📬 {s.recues.length === 1 ? 'Une demande' : `${s.recues.length} demandes`} d’ami</h2>
              <ul className="flex flex-col gap-2">
                {s.recues.map((f) => (
                  <li key={f.id} className="sheet flex flex-wrap items-center gap-3 p-3">
                    <Who f={f} />
                    <div className="flex w-full gap-2 sm:w-auto">
                      <button type="button" className="btn btn-primary flex-1" disabled={vm.busy} onClick={() => vm.accept(f.id, f.pseudo)}>Accepter</button>
                      <button type="button" className="btn btn-paper flex-1" disabled={vm.busy} onClick={() => vm.remove(f.id)}>Refuser</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <MyCode code={s.code} />
          <AddFriend vm={vm} />

          <section aria-labelledby="amis-title">
            <h2 id="amis-title" className="mb-2 text-lg">
              {s.amis.length === 0 ? 'Pas encore d’amis' : `${s.amis.length} ami${s.amis.length > 1 ? 's' : ''}`}
            </h2>
            {s.amis.length === 0 ? (
              <p className="text-ink-soft">Donne ton code à un copain ou une copine qui joue aussi, ou tape le sien juste au-dessus.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {s.amis.map((f) => (
                  <li key={f.id}>
                    <Link to={`/amis/${f.id}`} className="flex items-center gap-3 rounded-note border-2 border-ink bg-white p-3 transition-transform hover:bg-marker-soft active:translate-y-0.5">
                      <Who f={f} />
                      <span className="text-xl opacity-50" aria-hidden>›</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {s.envoyees.length > 0 && (
            <section aria-labelledby="envoyees-title">
              <h2 id="envoyees-title" className="mb-2 text-lg">⏳ En attente de réponse</h2>
              <ul className="flex flex-col gap-2">
                {s.envoyees.map((f) => (
                  <li key={f.id} className="flex items-center gap-3 rounded-note border-2 border-dashed border-ink/40 p-3">
                    <Who f={f} quiet />
                    <button type="button" className="btn btn-paper h-10 min-h-0 px-3 text-base" disabled={vm.busy} onClick={() => vm.remove(f.id)}>Annuler</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Screen>
  );
}

function Who({ f, quiet = false }: { f: FriendCard; quiet?: boolean }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-marker text-3xl" aria-hidden>{f.avatar}</span>
      <span className="min-w-0">
        <span className="block truncate font-bold">{f.pseudo}</span>
        <span className="block text-sm text-ink-soft">Niveau {f.level}{quiet ? '' : ` · ${lastPlayed(f.dernierJeu)}`}</span>
      </span>
    </span>
  );
}

function MyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const canCopy = typeof navigator !== 'undefined' && !!navigator.clipboard;
  return (
    <section className="sheet flex flex-col items-center gap-2 p-4 text-center" aria-labelledby="code-title">
      <h2 id="code-title" className="text-lg">Mon code d’ami</h2>
      <p className="select-all font-display text-4xl font-extrabold tracking-[0.15em] sm:text-5xl" aria-label={`Ton code : ${code.split('').join(' ')}`}>{code}</p>
      <p className="text-sm text-ink-soft">Donne-le à un copain qui joue aussi : il pourra t’envoyer une demande. Personne ne peut te trouver sans ce code.</p>
      {canCopy && (
        <button
          type="button"
          className="btn btn-paper h-10 min-h-0 px-3 text-base"
          onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true)).catch(() => undefined)}
        >
          {copied ? '✅ Copié' : '📋 Copier'}
        </button>
      )}
    </section>
  );
}

function AddFriend({ vm }: { vm: FriendsVM }) {
  return (
    <form
      className="sheet flex flex-col gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (vm.canAdd) void vm.add();
      }}
    >
      <label className="flex flex-col gap-2">
        <span className="text-lg font-bold">Ajouter un ami</span>
        <span className="text-sm text-ink-soft">Tape son code d’ami (il est dans son jeu, dans Moi → Mes amis).</span>
        <input
          className="field text-center font-display text-2xl font-bold uppercase tracking-[0.15em]"
          value={vm.code}
          onChange={(e) => vm.setCode(e.target.value)}
          placeholder="K7P-2QX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={7}
        />
      </label>
      <button type="submit" className="btn btn-primary" disabled={!vm.canAdd}>📨 Envoyer la demande</button>
      {vm.message && (
        <p role="status" className={`rounded-xl px-3 py-2 font-bold ${vm.message.ok ? 'bg-ok/15 text-ink' : 'bg-marker-soft text-redpen'}`}>{vm.message.text}</p>
      )}
    </form>
  );
}

/** Les défis : à relever d'abord, puis les résultats nouveaux, les courses à finir, et ceux qui attendent l'ami. */
function Challenges({ list }: { list: ChallengeList }) {
  const fresh = list.resultats.filter((c) => c.nouveau);
  const old = list.resultats.filter((c) => !c.nouveau).slice(0, 5);
  if (!list.a_relever.length && !list.a_terminer.length && !list.en_attente.length && !list.resultats.length) return null;
  // d'abord les défis où l'ami joue en ce moment (on peut le rejoindre), puis ceux à jouer, les résultats…
  const all = [...list.a_relever, ...fresh, ...list.a_terminer, ...list.en_attente, ...old];
  const rows = [...all.filter((c) => c.enDirect), ...all.filter((c) => !c.enDirect)];
  return (
    <section aria-labelledby="defis-title" className="flex flex-col gap-2">
      <h2 id="defis-title" className="text-lg">⚔️ Défis</h2>
      <ul className="flex flex-col gap-2">
        {rows.map((c) => (
          <li key={c.id}><ChallengeRow c={c} /></li>
        ))}
      </ul>
    </section>
  );
}

function ChallengeRow({ c }: { c: ChallengeSummary }) {
  const live = c.enDirect && (c.statut === 'a_relever' || c.statut === 'a_terminer' || c.statut === 'en_attente');
  const [text, cls] = live ? [`🟢 ${c.ami.pseudo} joue en ce moment ! Rejoins la course`, 'border-ok bg-ok-light'] : {
    a_relever: [`${c.ami.pseudo} te défie ! À toi de jouer`, 'border-ink bg-marker-soft'],
    a_terminer: ['Ta course n’est pas finie : à toi de jouer', 'border-ink bg-white'],
    en_attente: [`En attente : ${c.ami.pseudo} n’a pas encore fini`, 'border-dashed border-ink/40'],
    termine: [c.egalite ? 'Égalité !' : c.gagne ? 'Tu as gagné ! 🏆' : `${c.ami.pseudo} a gagné`, c.nouveau ? 'border-ink bg-marker-soft' : 'border-ink/30 bg-white'],
    expire: [`${c.ami.pseudo} n’a pas joué à temps`, 'border-ink/30 bg-white'],
  }[c.statut];
  return (
    <Link to={`/defi/${c.id}`} className={`flex items-center gap-3 rounded-note border-2 p-3 transition-transform active:translate-y-0.5 ${cls}`}>
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-ink bg-white text-3xl" aria-hidden>{c.ami.avatar}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{c.nouveau && '🆕 '}{text}</span>
        <span className="block truncate text-sm text-ink-soft">{challengeLabel(c.reglages)}</span>
      </span>
      <span className="text-xl opacity-50" aria-hidden>›</span>
    </Link>
  );
}
