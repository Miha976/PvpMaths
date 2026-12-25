import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AVENTURE, BATEAUX } from '../../features';
import { formatProfileCode, profileLink } from '../../services/profileStore';
import { QrCode } from '../components/QrCode';
import { useApp } from '../../viewmodels/AppViewModel';
import { LEVEL_NAMES, SKILL_LABELS } from '../../models/catalog';
import { useProgressVM } from '../../viewmodels/useProgressVM';
import { Screen } from '../components/Screen';
import { Stars } from '../components/Stars';
import { TopBar } from '../components/TopBar';

const shortDay = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' });

export function ProgressScreen() {
  const vm = useProgressVM();
  const p = vm.profile;
  if (!p) return <Screen><TopBar title="Ma progression" back="/moi" /><p className="text-ink-soft">Chargement…</p></Screen>;

  const facts: [string, string | number][] = [
    ['Questions', p.total_answered],
    ['Réussite', vm.accuracy === null ? '–' : `${vm.accuracy} %`],
    ['Record chrono', p.chrono_best],
    ['Duels gagnés', `${p.duels_won} / ${p.duels_played}`],
  ];

  return (
    <Screen wide>
      <TopBar
        title={`Progression de ${p.pseudo}`}
        back="/moi"
        fromHistory
        right={<Link to="/parents" className="btn btn-paper h-12 min-h-0 px-4">👪<span className="hidden sm:inline"> Espace parents</span></Link>}
      />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-y-2 border-ink py-4 sm:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="font-display text-3xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <section>
          <h2 className="mb-3 text-xl">Notions</h2>
          <ul className="flex flex-col gap-3">
            {p.skills.map((s) => (
              <li key={s.key} className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span aria-hidden>{s.icon}</span>
                  <span className="flex-1 font-bold">{s.label}</span>
                  <Stars count={s.mastered} size="text-sm" />
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-3 flex-1 overflow-hidden rounded-full border-2 border-ink bg-white">
                    <span className="block h-full bg-pen" style={{ width: `${(s.level / 5) * 100}%` }} />
                  </div>
                  <span className="w-44 text-right text-sm text-ink-soft">
                    {LEVEL_NAMES[s.level]}{s.accuracy !== null ? `, ${s.accuracy} %` : ''}
                  </span>
                </div>
              </li>
            ))}
          </ul>

          <h2 className="mb-3 mt-8 text-xl">Ces 14 derniers jours</h2>
          <div className="flex h-36 items-end gap-1.5 border-b-2 border-ink" role="img" aria-label="Nombre de questions par jour">
            {vm.days.map((d) => (
              <div key={d.key} className="flex h-full flex-1 flex-col justify-end" title={`${d.full} : ${d.correct} justes sur ${d.answered}`}>
                <div className="relative w-full rounded-t-md bg-paper-line" style={{ height: `${(d.answered / vm.maxDay) * 100}%` }}>
                  <div className="absolute inset-x-0 bottom-0 rounded-t-md bg-ok" style={{ height: d.answered ? `${(d.correct / d.answered) * 100}%` : 0 }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-1.5 text-center text-sm text-ink-soft" aria-hidden>
            {vm.days.map((d) => <span key={d.key} className="flex-1">{d.label}</span>)}
          </div>
          <p className="mt-2 text-sm text-ink-soft">En vert : les bonnes réponses. En bleu clair : le reste.</p>
        </section>

        <section className="flex flex-col gap-8">
          <div>
            <h2 className="mb-3 text-xl">Badges</h2>
            <ul className="grid grid-cols-3 gap-3">
              {p.badges.filter((b) => AVENTURE || b.earned || b.key !== 'retrouvailles').map((b) => (
                <li key={b.key} className={`flex flex-col items-center gap-1 rounded-xl p-2 text-center ${b.earned ? 'bg-marker-soft' : 'opacity-40 grayscale'}`} title={b.description}>
                  <span className="text-3xl" aria-hidden>{b.icon}</span>
                  <span className="text-sm font-bold leading-tight">{b.label}</span>
                  <span className="sr-only">{b.earned ? 'obtenu' : 'à débloquer'} : {b.description}</span>
                </li>
              ))}
            </ul>
          </div>
          <ProfileCode />
          <div>
            <h2 className="mb-3 text-xl">Cahier d’erreurs ({vm.mistakes.length})</h2>
            {vm.mistakes.length === 0 ? (
              <p className="text-ink-soft">Aucune erreur à revoir. Les questions ratées apparaîtront ici.</p>
            ) : (
              <>
                <ul className="mb-4 flex max-h-64 flex-col gap-1 overflow-auto rounded-xl border-2 border-ink/15 bg-white p-3">
                  {vm.mistakes.slice(0, 30).map((m) => (
                    <li key={m.id} className="flex items-start gap-2 text-base">
                      <span aria-hidden>{SKILL_LABELS[m.skill]?.icon}</span>
                      <span className={`min-w-0 flex-1 ${m.due ? 'marker marker-red' : 'text-ink-soft'}`}>{m.prompt}</span>
                      <span className="flex shrink-0 items-center gap-1 pt-1" title={`${m.box} révision${m.box > 1 ? 's' : ''} réussie${m.box > 1 ? 's' : ''} sur 3`}>
                        {[0, 1, 2].map((i) => <span key={i} className={`review-dot ${i < m.box ? 'is-done' : ''}`} aria-hidden />)}
                      </span>
                      <span className="w-24 shrink-0 text-right text-sm text-ink-soft">{m.due ? 'à revoir' : `le ${shortDay(m.dueAt!)}`}</span>
                    </li>
                  ))}
                </ul>
                <p className="mb-3 text-sm text-ink-soft">
                  Une erreur quitte le cahier après 3 bonnes réponses espacées : aujourd’hui, 1 jour plus tard, puis 4 jours après.
                </p>
                {vm.mistakes.some((m) => m.due)
                  ? <Link to="/practice/review" className="btn btn-primary">Réviser mes erreurs</Link>
                  : <p className="font-bold">Rien à revoir aujourd’hui : reviens plus tard{'\u00a0'}!</p>}
              </>
            )}
          </div>
        </section>
      </div>
    </Screen>
  );
}

/**
 * Code de profil : permet de retrouver son profil sur un autre appareil (mode en ligne).
 * Trois façons : scanner le QR code, ouvrir le lien partagé, ou recopier le code.
 */
function ProfileCode() {
  const { profileId, profileToken, publicMode } = useApp();
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!publicMode || !profileToken || profileId === null) return null;
  const link = profileLink(profileId, profileToken);
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Mon profil PvpMaths', text: 'Ouvre ce lien sur ton autre appareil :', url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      /* partage annulé */
    }
  };
  return (
    <div className="rounded-note border-2 border-dashed border-ink/30 p-4">
      <h2 className="mb-2 text-xl">Jouer sur un autre appareil</h2>
      <p className="mb-3 text-ink-soft">
        Scanne ce QR code avec l’autre appareil, ou recopie le code : tu retrouveras ton profil{BATEAUX ? ', tes étoiles et ton bateau' : ' et tes étoiles'}.
        Garde-le secret : ne le montre qu’à tes parents.
      </p>
      {shown ? (
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <QrCode text={link} label="QR code du profil, à scanner avec l’autre appareil" />
          <div className="flex flex-col gap-3">
            <p className="font-display text-2xl font-bold tracking-wider">
              <span className="marker">{formatProfileCode(profileId, profileToken)}</span>
            </p>
            <button type="button" className="btn btn-paper self-start" onClick={() => void share()}>
              {copied ? '✅ Lien copié' : '🔗 Envoyer le lien'}
            </button>
            <button type="button" className="btn btn-paper self-start" onClick={() => setShown(false)}>Cacher</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-paper" onClick={() => setShown(true)}>Afficher mon code</button>
      )}
    </div>
  );
}
