import { Link, useNavigate } from 'react-router-dom';
import { LEVEL_NAMES } from '../../models/catalog';
import { useApp } from '../../viewmodels/AppViewModel';
import { ErrorNote, Screen } from '../components/Screen';
import { Stars } from '../components/Stars';

export function HomeScreen() {
  const { profile, profileError, selectProfile, refreshProfile } = useApp();
  const navigate = useNavigate();

  if (!profile) {
    return (
      <Screen>
        <div className="pt-10">
          {profileError ? (
            <ErrorNote message={profileError} action={<button className="btn btn-paper self-start" onClick={() => void refreshProfile()}>Réessayer</button>} />
          ) : (
            <p className="text-ink-soft">Chargement…</p>
          )}
        </div>
      </Screen>
    );
  }

  const xpPct = Math.round((profile.xp_in_level / profile.xp_for_next) * 100);

  return (
    <Screen wide>
      <header className="flex items-center gap-4 pt-6">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-ink bg-marker text-4xl" aria-hidden>
          {profile.avatar}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl sm:text-3xl">Salut {profile.pseudo} !</h1>
          <div className="mt-1 flex items-center gap-3">
            <span className="font-bold text-pen-dark">Niveau {profile.level}</span>
            <div className="h-3 max-w-48 flex-1 overflow-hidden rounded-full border-2 border-ink bg-white" aria-label={`${profile.xp_in_level} XP sur ${profile.xp_for_next}`}>
              <span className="block h-full bg-marker" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </div>
        <button className="btn btn-ghost hidden text-base sm:inline-flex" onClick={() => void selectProfile(null)}>
          Changer de joueur
        </button>
      </header>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <section className="flex flex-col gap-4">
          <button
            type="button"
            onClick={() => navigate('/metiers')}
            className="sheet flex items-center gap-4 bg-ok-light p-5 text-left active:translate-y-1"
          >
            <span className="text-4xl" aria-hidden>🚤</span>
            <span className="flex flex-col">
              <span className="font-display text-2xl font-extrabold leading-tight">Missions métiers</span>
              <span className="text-base">Glisse-toi dans la peau d’un métier et traverse le lac sans te faire rattraper !</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/practice/training/auto')}
            className="sheet flex flex-col items-start gap-2 bg-pen p-6 text-left text-white active:translate-y-1"
          >
            <span className="font-display text-3xl font-extrabold leading-tight">Entraînement du jour</span>
            <span className="text-lg text-white/90">10 questions choisies là où tu as le plus besoin de t’entraîner.</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/practice/training/vraie-vie')}
            className="sheet flex items-center gap-4 bg-marker p-5 text-left active:translate-y-1"
          >
            <span className="text-4xl" aria-hidden>🌍</span>
            <span className="flex flex-col">
              <span className="font-display text-2xl font-extrabold leading-tight">Maths de la vraie vie</span>
              <span className="text-base">Cuisine, sport, espace, jeux vidéo… des situations de tous les jours.</span>
            </span>
          </button>

          <div className="grid grid-cols-3 gap-3">
            <Link to="/practice/chrono" className="btn btn-marker h-auto flex-col gap-1 py-4 text-center">
              <span className="text-3xl" aria-hidden>⏱️</span>
              <span>Défi chrono</span>
              <span className="text-sm font-normal">Record : {profile.chrono_best}</span>
            </Link>
            <Link to="/duel" className="btn btn-paper h-auto flex-col gap-1 py-4 text-center">
              <span className="text-3xl" aria-hidden>⚔️</span>
              <span>Duel</span>
              <span className="text-sm font-normal">{profile.duels_won} victoire{profile.duels_won > 1 ? 's' : ''}</span>
            </Link>
            <Link
              to={profile.open_mistakes ? '/practice/review' : '/progress'}
              className="btn btn-paper h-auto flex-col gap-1 py-4 text-center"
            >
              <span className="text-3xl" aria-hidden>📒</span>
              <span>Mes erreurs</span>
              <span className={`text-sm ${profile.open_mistakes ? 'font-bold text-redpen' : 'font-normal'}`}>
                {profile.open_mistakes ? `${profile.open_mistakes} à revoir` : 'Rien à revoir'}
              </span>
            </Link>
          </div>

          <Link to="/progress" className="btn btn-ghost self-start px-0 text-base underline decoration-2 underline-offset-4">
            Voir ma progression et mes badges ({profile.stars} ⭐)
          </Link>
        </section>

        <section aria-labelledby="skills-title">
          <h2 id="skills-title" className="mb-3 text-xl">Choisir une notion</h2>
          <ul className="flex flex-col divide-y-2 divide-dashed divide-paper-line overflow-hidden rounded-note border-2 border-ink bg-white">
            {profile.skills.map((s) => (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => navigate(`/practice/training/${s.key}`)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-marker-soft focus-visible:bg-marker-soft"
                >
                  <span className="text-2xl" aria-hidden>{s.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold leading-tight">{s.label}</span>
                    <span className="text-sm text-ink-soft">
                      {LEVEL_NAMES[s.level]}
                      {s.accuracy !== null ? `, ${s.accuracy} % de réussite` : ''}
                    </span>
                  </span>
                  <Stars count={s.mastered} size="text-sm" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <button className="btn btn-ghost mt-6 self-center text-base sm:hidden" onClick={() => void selectProfile(null)}>
        Changer de joueur
      </button>
    </Screen>
  );
}
