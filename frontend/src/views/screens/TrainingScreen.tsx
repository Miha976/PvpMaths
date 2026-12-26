import { useNavigate } from 'react-router-dom';
import { MENUS } from '../../features';
import { LEVEL_NAMES } from '../../models/catalog';
import { useApp } from '../../viewmodels/AppViewModel';
import { ModeCard } from '../components/ModeCard';
import { Screen } from '../components/Screen';
import { Stars } from '../components/Stars';

/**
 * « Maths de la vraie vie » reste masqué le temps de voir s'il est utile.
 * Le mode existe toujours (route /practice/training/vraie-vie, duels à thème) : repasser à true pour le montrer.
 */
const SHOW_REAL_LIFE = false;

/** Onglet « S'entraîner » : les entraînements et toutes les notions. */
export function TrainingScreen() {
  const { profile } = useApp();
  const navigate = useNavigate();
  if (!profile) return <Screen><p className="pt-10 text-ink-soft">Chargement…</p></Screen>;

  const mistakes = profile.open_mistakes
    ? `${profile.open_mistakes} question${profile.open_mistakes > 1 ? 's' : ''} à revoir aujourd’hui.`
    : profile.waiting_mistakes
      ? `Rien aujourd’hui : ${profile.waiting_mistakes} reviendr${profile.waiting_mistakes > 1 ? 'ont' : 'a'} plus tard.`
      : 'Rien à revoir pour l’instant. Bravo !';

  return (
    <Screen wide>
      <h1 className="pt-5 text-2xl sm:pt-6 sm:text-3xl">S’entraîner</h1>
      <div className="mt-4 grid gap-3 md:grid-cols-2 md:gap-4">
        <ModeCard to="/practice/training/auto" icon="🎯" title="Entraînement du jour" text="10 questions là où tu en as le plus besoin." tone="bg-pen text-white" />
        <ModeCard to="/practice/chrono" icon="⏱️" title="Défi chrono" text={`60 secondes pour calculer. Ton record : ${profile.chrono_best}`} tone="bg-marker" />
        {MENUS.erreurs && <ModeCard
          to={profile.open_mistakes ? '/practice/review' : '/progress'}
          icon="📒"
          title="Mes erreurs"
          text={mistakes}
          badge={profile.open_mistakes ? String(profile.open_mistakes) : undefined}
        />}
        {SHOW_REAL_LIFE && (
          <ModeCard to="/practice/training/vraie-vie" icon="🌍" title="Maths de la vraie vie" text="Cuisine, sport, espace… des situations de tous les jours." tone="bg-marker" />
        )}
      </div>

      <section aria-labelledby="skills-title" className="mt-7">
        <h2 id="skills-title" className="text-xl">Choisir une notion</h2>
        <p className="mb-3 text-sm text-ink-soft">Les étoiles montrent ce que tu maîtrises déjà.</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {profile.skills.map((s) => (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => navigate(`/practice/training/${s.key}`)}
                className="flex h-full w-full flex-col items-start gap-1 rounded-note bg-white p-3 text-left transition-transform hover:bg-marker-soft active:translate-y-0.5"
              >
                <span className="text-3xl" aria-hidden>{s.icon}</span>
                <span className="font-bold leading-tight">{s.label}</span>
                <span className="text-xs text-ink-soft">
                  {LEVEL_NAMES[s.level]}
                  {s.accuracy !== null ? ` · ${s.accuracy} %` : ''}
                </span>
                <span className="mt-auto pt-1"><Stars count={s.mastered} size="text-xs" /></span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </Screen>
  );
}
