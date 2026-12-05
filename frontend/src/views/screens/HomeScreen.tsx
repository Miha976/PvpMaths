import { Link, useNavigate } from 'react-router-dom';
import { LEVEL_NAMES } from '../../models/catalog';
import type { Profile } from '../../models/types';
import { useApp } from '../../viewmodels/AppViewModel';
import { useMediaQuery, WIDE } from '../../viewmodels/useMediaQuery';
import { DailyCard } from '../components/DailyCard';
import { ErrorNote, Screen } from '../components/Screen';
import { Stars } from '../components/Stars';

/**
 * « Maths de la vraie vie » est masqué de l'accueil le temps de voir s'il reste utile.
 * Le mode existe toujours (route /practice/training/vraie-vie, duels à thème) : repasser à true pour le remontrer.
 */
const SHOW_REAL_LIFE = false;

/**
 * Accueil. Grand écran : les modes à gauche, la liste des notions à droite.
 * Téléphone : on limite le défilement vertical. Les modes et les notions défilent de côté,
 * chacun dans sa propre rangée, et « Changer de joueur » est dans l'en-tête.
 */
export function HomeScreen() {
  const { profile, profileError, refreshProfile } = useApp();
  const wide = useMediaQuery(WIDE);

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

  return (
    <Screen wide>
      <ProfileHeader profile={profile} />
      {wide ? <WideHome profile={profile} /> : <PhoneHome profile={profile} />}
    </Screen>
  );
}

/** En-tête : avatar, pseudo, niveau, et le bouton pour changer de joueur. */
function ProfileHeader({ profile }: { profile: Profile }) {
  const { selectProfile } = useApp();
  const xpPct = Math.round((profile.xp_in_level / profile.xp_for_next) * 100);
  return (
    <header className="flex items-center gap-3 pt-5 sm:gap-4 sm:pt-6">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-ink bg-marker text-3xl sm:h-16 sm:w-16 sm:text-4xl" aria-hidden>
        {profile.avatar}
      </span>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl sm:text-3xl">Salut {profile.pseudo} !</h1>
        <div className="mt-1 flex items-center gap-3">
          <span className="shrink-0 text-sm font-bold text-pen-dark sm:text-base">Niveau {profile.level}</span>
          <div className="h-3 max-w-48 flex-1 overflow-hidden rounded-full border-2 border-ink bg-white" aria-label={`${profile.xp_in_level} XP sur ${profile.xp_for_next}`}>
            <span className="block h-full bg-marker" style={{ width: `${xpPct}%` }} />
          </div>
        </div>
      </div>
      <button
        type="button"
        className="btn btn-paper h-auto shrink-0 flex-col gap-0 px-3 py-1.5 text-xs leading-tight sm:flex-row sm:gap-2 sm:px-4 sm:py-2 sm:text-base"
        onClick={() => void selectProfile(null)}
        aria-label="Changer de joueur"
      >
        <span className="text-lg sm:text-xl" aria-hidden>🔄</span>
        <span>Changer<span className="hidden sm:inline"> de joueur</span></span>
      </button>
    </header>
  );
}

// --------------------------------------------------------------------------- //
// Téléphone : deux rangées qui défilent de côté
// --------------------------------------------------------------------------- //
function crewText(profile: Profile) {
  const n = profile.crew.length;
  return n ? `${profile.crew.map((c) => c.icone).join(' ')} ${n} à bord` : 'Termine une île pour recruter ton premier matelot.';
}

function PhoneHome({ profile }: { profile: Profile }) {
  const navigate = useNavigate();
  const modes: ModeCard[] = [
    { to: '/monde', icon: '🏝️', title: 'L’archipel des métiers', text: 'Navigue d’île en île et mets-toi dans la peau d’un métier !', tone: 'bg-ok-light' },
    { to: '/practice/training/auto', icon: '🎯', title: 'Entraînement du jour', text: '10 questions là où tu en as le plus besoin.', tone: 'bg-pen text-white' },
    { to: '/practice/chrono', icon: '⏱️', title: 'Défi chrono', text: `60 secondes pour calculer. Record : ${profile.chrono_best}`, tone: 'bg-marker' },
    { to: '/duel', icon: '⚔️', title: 'Duel', text: `Affronte d’autres joueurs. ${profile.duels_won} victoire${profile.duels_won > 1 ? 's' : ''}`, tone: 'bg-paper' },
    {
      to: profile.open_mistakes ? '/practice/review' : '/progress', icon: '📒', title: 'Mes erreurs', tone: 'bg-paper',
      text: profile.open_mistakes ? `${profile.open_mistakes} question${profile.open_mistakes > 1 ? 's' : ''} à revoir`
        : profile.waiting_mistakes ? `Rien aujourd’hui. ${profile.waiting_mistakes} reviendr${profile.waiting_mistakes > 1 ? 'ont' : 'a'} plus tard.`
          : 'Rien à revoir pour l’instant.',
    },
    { to: '/chantier', icon: '⛵', title: 'Chantier naval', text: `${profile.gold} 🪙 pour décorer ton bateau.`, tone: 'bg-paper' },
    { to: '/equipage', icon: '🧑‍✈️', title: 'Mon équipage', text: crewText(profile), tone: 'bg-paper' },
  ];
  if (SHOW_REAL_LIFE) {
    modes.splice(2, 0, { to: '/practice/training/vraie-vie', icon: '🌍', title: 'Maths de la vraie vie', text: 'Des situations de tous les jours.', tone: 'bg-marker' });
  }

  return (
    <>
      <div className="mt-5">
        <DailyCard compact />
      </div>
      <section aria-labelledby="modes-title" className="mt-5">
        <RowTitle id="modes-title" title="Jouer" />
        <ul className="hscroll">
          {modes.map((m) => (
            <li key={m.title} className="w-[78%] max-w-xs">
              <button
                type="button"
                onClick={() => navigate(m.to)}
                className={`sheet flex h-full w-full flex-col items-start gap-2 p-4 text-left active:translate-y-1 ${m.tone}`}
              >
                <span className="text-4xl" aria-hidden>{m.icon}</span>
                <span className="font-display text-xl font-extrabold leading-tight">{m.title}</span>
                <span className="text-sm leading-snug opacity-90">{m.text}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="skills-title" className="mt-5">
        <RowTitle id="skills-title" title="Choisir une notion" />
        <ul className="hscroll">
          {profile.skills.map((s) => (
            <li key={s.key} className="w-36">
              <button
                type="button"
                onClick={() => navigate(`/practice/training/${s.key}`)}
                className="flex h-full w-full flex-col items-start gap-1 rounded-note border-2 border-ink bg-white p-3 text-left active:translate-y-0.5"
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

      <Link to="/progress" className="btn btn-ghost mt-4 self-start px-0 text-base underline decoration-2 underline-offset-4">
        Ma progression et mes badges ({profile.stars} ⭐)
      </Link>
    </>
  );
}

interface ModeCard { to: string; icon: string; title: string; text: string; tone: string }

function RowTitle({ id, title }: { id: string; title: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between">
      <h2 id={id} className="text-lg">{title}</h2>
      <span className="text-xs text-ink-soft" aria-hidden>fais glisser →</span>
    </div>
  );
}

// --------------------------------------------------------------------------- //
// Grand écran : tout est visible d'un coup
// --------------------------------------------------------------------------- //
function WideHome({ profile }: { profile: Profile }) {
  const navigate = useNavigate();
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
      <section className="flex flex-col gap-4">
        <DailyCard />
        <button
          type="button"
          onClick={() => navigate('/monde')}
          className="sheet flex items-center gap-4 bg-ok-light p-5 text-left active:translate-y-1"
        >
          <span className="text-4xl" aria-hidden>🏝️</span>
          <span className="flex flex-col">
            <span className="font-display text-2xl font-extrabold leading-tight">L’archipel des métiers</span>
            <span className="text-base">Navigue d’île en île : chaque île est un métier, avec son climat et ses missions.</span>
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

        {SHOW_REAL_LIFE && (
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
        )}

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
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
              {profile.open_mistakes ? `${profile.open_mistakes} à revoir`
                : profile.waiting_mistakes ? `Rien aujourd’hui (${profile.waiting_mistakes} plus tard)` : 'Rien à revoir'}
            </span>
          </Link>
          <Link to="/chantier" className="btn btn-paper h-auto flex-col gap-1 py-4 text-center">
            <span className="text-3xl" aria-hidden>⛵</span>
            <span>Chantier naval</span>
            <span className="text-sm font-normal">{profile.gold} 🪙</span>
          </Link>
          <Link to="/equipage" className="btn btn-paper h-auto flex-col gap-1 py-4 text-center">
            <span className="text-3xl" aria-hidden>🧑‍✈️</span>
            <span>Mon équipage</span>
            <span className="text-sm font-normal">{profile.crew.length ? profile.crew.map((c) => c.icone).join(' ') : 'À recruter'}</span>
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
  );
}
