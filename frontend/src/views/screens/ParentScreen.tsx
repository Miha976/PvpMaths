import { useState, type FormEvent } from 'react';
import type { ParentReport, SkillStatus } from '../../models/types';
import { useParentVM } from '../../viewmodels/useParentVM';

type ParentVM = ReturnType<typeof useParentVM>;
import { ErrorNote, Screen } from '../components/Screen';
import { starsMax } from '../../models/catalog';
import { Stars } from '../components/Stars';
import { TopBar } from '../components/TopBar';

const day = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', opts);

const STATUS_STYLE: Record<SkillStatus, string> = {
  fragile: 'status-fragile',
  en_cours: 'status-progress',
  solide: 'status-solid',
  pas_vu: 'status-none',
};

/** Le suivi des parents : la semaine en un coup d'œil, les notions, les erreurs fréquentes et des conseils. */
export function ParentScreen() {
  const vm = useParentVM();
  const r = vm.report;
  return (
    <Screen wide>
      <TopBar
        title="Espace parents"
        back="/moi"
        fromHistory
        right={vm.step === 'open' && (
          <span className="flex gap-2 print:hidden">
            <button type="button" className="btn btn-paper h-12 min-h-0 px-3" onClick={vm.startChange} aria-label="Changer le code">🔑</button>
            <button type="button" className="btn btn-paper h-12 min-h-0 px-4" onClick={vm.print}>🖨️<span className="hidden sm:inline"> Imprimer</span></button>
          </span>
        )}
      />
      {vm.error && vm.step === 'loading' && <ErrorNote message={vm.error} />}
      {vm.step === 'loading' ? (
        !vm.error && <p className="text-ink-soft">Chargement…</p>
      ) : vm.step === 'create' || vm.step === 'unlock' || vm.step === 'change' || !r ? (
        <PinGate vm={vm} />
      ) : (
        <>
          {vm.notice && (
            <p className="mb-4 flex items-start gap-3 rounded-xl bg-marker-soft px-4 py-3" role="status">
              <span className="flex-1">{vm.notice}</span>
              <button type="button" className="font-bold underline print:hidden" onClick={vm.dismissNotice}>OK</button>
            </p>
          )}
          <h1 className="text-2xl sm:text-3xl">Suivi de {r.pseudo}</h1>
          <p className="text-ink-soft">
            Du {day(r.from, { weekday: 'long', day: 'numeric', month: 'long' })} au {day(r.to, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <WeekSummary r={r} delta={vm.delta} />

          <div className="mt-8 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
            <section aria-labelledby="skills-title">
              <h2 id="skills-title" className="mb-3 text-xl">Les notions</h2>
              <div className="flex flex-col gap-5">
                {vm.groups.map((g) => (
                  <div key={g.status}>
                    <h3 className={`status-chip ${STATUS_STYLE[g.status]}`}>{g.skills[0].status_label} ({g.skills.length})</h3>
                    <ul className="mt-2 flex flex-col divide-y-2 divide-ink/10 rounded-xl border-2 border-ink/15 bg-white">
                      {g.skills.map((s) => (
                        <li key={s.key} className="flex items-center gap-3 px-3 py-2">
                          <span className="text-xl" aria-hidden>{s.icon}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-bold leading-tight">{s.label}</span>
                            {(s.recent_answered > 0 || s.answered > 0) && (
                              <span className="block text-sm text-ink-soft">
                                {s.recent_answered
                                  ? `${s.recent_accuracy} % de réussite sur ${s.recent_answered} questions (14 jours)`
                                  : `${s.accuracy} % de réussite au total`}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0"><Stars count={s.mastered} max={starsMax(s.key)} size="text-xs" /></span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>

            <section className="flex flex-col gap-8">
              <div>
                <h2 className="mb-3 text-xl">Conseils pour la semaine</h2>
                <ul className="flex flex-col gap-2">
                  {r.advice.map((a) => (
                    <li key={a} className="flex gap-2 rounded-xl bg-marker-soft px-3 py-2">
                      <span aria-hidden>💡</span>
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="mb-3 text-xl">Erreurs fréquentes (30 jours)</h2>
                {r.mistakes.length === 0 ? (
                  <p className="text-ink-soft">Aucune erreur ce mois-ci.</p>
                ) : (
                  <ul className="flex flex-col gap-4">
                    {r.mistakes.map((m) => (
                      <li key={m.skill} className="rounded-xl border-2 border-ink/15 bg-white p-3">
                        <p className="font-bold">
                          {m.label} : {m.count} erreur{m.count > 1 ? 's' : ''}
                          <span className="font-normal text-ink-soft">
                            {m.open ? `, ${m.open} encore à revoir` : ', toutes corrigées depuis'}
                          </span>
                        </p>
                        <ul className="mt-2 flex flex-col gap-2">
                          {m.examples.map((ex, i) => (
                            <li key={i} className="border-l-4 border-ink/15 pl-3 text-sm">
                              <span className="block">{ex.prompt}</span>
                              <span className="text-redpen">Réponse donnée : {ex.given ?? '(aucune)'}</span>
                              {' · '}
                              <span className="font-bold text-ok">Attendu : {ex.expected}</span>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </Screen>
  );
}

function WeekSummary({ r, delta }: { r: ParentReport; delta: number | null }) {
  const w = r.week;
  const facts: [string, string, string?][] = [
    ['Jours joués', `${w.days_played} / 7`],
    ['Temps de jeu', w.minutes >= 60 ? `${Math.floor(w.minutes / 60)} h ${String(w.minutes % 60).padStart(2, '0')}` : `${w.minutes} min`],
    ['Questions', String(w.answered), r.previous.answered ? `${r.previous.answered} la semaine d’avant` : undefined],
    ['Réussite', w.accuracy === null ? '–' : `${w.accuracy} %`,
      delta === null ? undefined : delta === 0 ? 'stable' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} points`],
  ];
  const max = Math.max(10, ...r.days.map((d) => d.minutes));
  return (
    <>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-y-2 border-ink py-4 sm:grid-cols-4">
        {facts.map(([label, value, note]) => (
          <div key={label}>
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">{value}</dd>
            {note && <dd className="text-sm text-ink-soft">{note}</dd>}
          </div>
        ))}
      </dl>
      <div className="mt-4">
        <div className="flex h-24 items-end gap-2 border-b-2 border-ink" role="img"
          aria-label={`Minutes de jeu par jour : ${r.days.map((d) => `${day(d.day, { weekday: 'long' })} ${d.minutes}`).join(', ')}`}>
          {r.days.map((d) => (
            <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end" title={`${d.minutes} min, ${d.answered} questions`}>
              {d.minutes > 0 && <span className="text-xs font-bold tabular-nums text-ink-soft">{d.minutes}</span>}
              <div className="w-full rounded-t-md bg-pen" style={{ height: `${(d.minutes / max) * 80}%`, minHeight: d.answered ? 4 : 0 }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2 text-center text-sm text-ink-soft" aria-hidden>
          {r.days.map((d) => <span key={d.day} className="flex-1">{day(d.day, { weekday: 'short' })}</span>)}
        </div>
        <p className="mt-1 text-sm text-ink-soft">Minutes de jeu par jour.</p>
      </div>
    </>
  );
}

/** La porte de l'espace parents : choisir un code (première visite, ou changement), ou le taper. */
function PinGate({ vm }: { vm: ParentVM }) {
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [askForget, setAskForget] = useState(false);
  const choosing = vm.step === 'create' || vm.step === 'change';
  const valid = /^\d{4}$/.test(pin) && (!choosing || /^\d{4}$/.test(again));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid || vm.busy) return;
    if (choosing && pin !== again) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    void (choosing ? vm.choose(pin) : vm.open(pin)).then(() => {
      setPin('');
      setAgain('');
    });
  };
  const resetAt = vm.status?.resetAt
    ? new Date(vm.status.resetAt).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <form onSubmit={submit} className="sheet mx-auto mt-6 flex w-full max-w-sm flex-col gap-4 p-6">
      <span className="text-center text-5xl" aria-hidden>👪</span>
      <h1 className="text-center text-2xl">
        {vm.step === 'create' ? 'Un code pour les parents' : vm.step === 'change' ? 'Nouveau code' : 'Espace parents'}
      </h1>
      <p className="text-center text-ink-soft">
        {vm.step === 'create'
          ? 'Choisissez un code à 4 chiffres. Il sera demandé à chaque ouverture du suivi : gardez-le pour vous.'
          : vm.step === 'change' ? 'Choisissez le nouveau code à 4 chiffres.' : 'Tapez votre code à 4 chiffres.'}
      </p>
      <PinInput label={choosing ? 'Code' : 'Code parent'} value={pin} onChange={setPin} autoFocus />
      {choosing && <PinInput label="Le même code, encore une fois" value={again} onChange={setAgain} />}
      {mismatch && <p className="font-bold text-redpen" role="alert">Les deux codes ne sont pas les mêmes.</p>}
      {vm.error && <p className="font-bold text-redpen" role="alert">{vm.error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={!valid || vm.busy}>
        {choosing ? 'Enregistrer le code' : 'Ouvrir le suivi'}
      </button>
      {vm.step === 'change' && <button type="button" className="btn btn-paper w-full" onClick={vm.cancelChange}>Annuler</button>}
      {vm.step === 'unlock' && (
        resetAt ? (
          <p className="rounded-xl bg-marker-soft px-3 py-2 text-sm">
            Code oublié : il sera effacé le {resetAt}. Vous pourrez alors en choisir un nouveau. Si quelqu’un ouvre le suivi
            avec le code d’ici là, la demande est annulée.
          </p>
        ) : askForget ? (
          <div className="flex flex-col gap-2 rounded-xl bg-marker-soft p-3 text-sm">
            <p>Le code sera effacé dans 24 heures (ce délai évite qu’un enfant puisse le contourner). Continuer ?</p>
            <div className="flex gap-2">
              <button type="button" className="btn btn-primary h-10 min-h-0 flex-1" onClick={() => void vm.forget()}>Oui, l’effacer</button>
              <button type="button" className="btn btn-paper h-10 min-h-0 flex-1" onClick={() => setAskForget(false)}>Non</button>
            </div>
          </div>
        ) : (
          <button type="button" className="self-center text-sm font-bold text-pen-dark underline" onClick={() => setAskForget(true)}>
            Code oublié ?
          </button>
        )
      )}
    </form>
  );
}

function PinInput({ label, value, onChange, autoFocus }: {
  label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1 font-bold">
      {label}
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        pattern="[0-9]*"
        maxLength={4}
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))}
        className="pin-input"
      />
    </label>
  );
}
