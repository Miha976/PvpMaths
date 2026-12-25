import { Link } from 'react-router-dom';
import { AVENTURE, BATEAUX } from '../../features';
import type { Profile } from '../../models/types';
import { useApp } from '../../viewmodels/AppViewModel';
import { DailyCard } from '../components/DailyCard';
import { ModeCard } from '../components/ModeCard';
import { ErrorNote, Screen } from '../components/Screen';

/**
 * Accueil : seulement ce qui compte aujourd'hui. Le défi du jour, l'entraînement du jour, le duel
 * et les erreurs à revoir (et l'aventure, si elle est active). Le reste a sa place dans le menu.
 */
export function HomeScreen() {
  const { profile, profileError, refreshProfile } = useApp();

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

  const crew = profile.crew.map((c) => c.icone).join(' ');
  return (
    <Screen wide>
      <ProfileHeader profile={profile} />
      <div className="mt-5 grid gap-4 sm:mt-8 md:grid-cols-2 md:items-start md:gap-5">
        <div className="flex flex-col gap-4 md:gap-5">
          <DailyCard />
          {AVENTURE && (
            <ModeCard
              to="/monde"
              icon="🏝️"
              title="Reprendre l’aventure"
              text={crew ? `Ton équipage t’attend à bord : ${crew}` : 'Navigue d’île en île et mets-toi dans la peau d’un métier !'}
              tone="bg-ok-light"
            />
          )}
        </div>
        <div className="flex flex-col gap-4 md:gap-5">
          <ModeCard to="/practice/training/auto" icon="🎯" title="Entraînement du jour" text="10 questions là où tu en as le plus besoin." tone="bg-pen text-white" />
          {profile.open_mistakes > 0 && (
            <ModeCard
              to="/practice/review"
              icon="📒"
              title="Mes erreurs à revoir"
              text="Corrige-les pour qu’elles ne reviennent plus."
              badge={String(profile.open_mistakes)}
            />
          )}
          {(!AVENTURE || profile.open_mistakes === 0) && (
            <ModeCard
              to="/duel"
              icon="⚔️"
              title="Lancer un duel"
              text="Affronte ta famille ou tes amis, chacun sur son écran."
            />
          )}
        </div>
      </div>
    </Screen>
  );
}

/** En-tête : avatar, pseudo, niveau, et le trésor (étoiles, et pièces d'or avec les bateaux). */
function ProfileHeader({ profile }: { profile: Profile }) {
  const xpPct = Math.round((profile.xp_in_level / profile.xp_for_next) * 100);
  return (
    <header className="flex items-center gap-3 pt-5 sm:gap-4 sm:pt-6">
      <Link
        to="/moi"
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-ink bg-marker text-3xl sm:h-16 sm:w-16 sm:text-4xl"
        aria-label="Moi : mon profil"
      >
        {profile.avatar}
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl sm:text-3xl">Salut {profile.pseudo} !</h1>
        <div className="mt-1 flex items-center gap-3">
          <span className="shrink-0 text-sm font-bold text-pen-dark sm:text-base">Niveau {profile.level}</span>
          <div className="h-3 max-w-48 flex-1 overflow-hidden rounded-full border-2 border-ink bg-white" aria-label={`${profile.xp_in_level} XP sur ${profile.xp_for_next}`}>
            <span className="block h-full bg-marker" style={{ width: `${xpPct}%` }} />
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:gap-2">
        <span className="tag border-2 border-ink bg-marker text-sm text-ink tabular-nums sm:text-base" aria-label={`${profile.stars} étoiles`}>{profile.stars} ⭐</span>
        {BATEAUX && <Link to="/chantier" className="tag border-2 border-ink bg-white text-sm text-ink tabular-nums sm:text-base" aria-label={`${profile.gold} pièces d’or : chantier naval`}>{profile.gold} 🪙</Link>}
      </div>
    </header>
  );
}
