import { Link } from 'react-router-dom';
import { AVENTURE, BATEAUX, MENUS, PEDAGOGIE, MATHS } from '../../features';
import type { Profile } from '../../models/types';
import { useApp } from '../../viewmodels/AppViewModel';
import { DailyCard } from '../components/DailyCard';
import { IllustrationEntrainement, IllustrationPlusieurs, Paysage } from '../components/Lagon';
import { MAYOTTE_LABEL } from '../../models/catalog';
import { ModeCard } from '../components/ModeCard';
import { ErrorNote, Screen } from '../components/Screen';

/**
 * Accueil : seulement ce qui compte aujourd'hui. Le défi du jour, l'entraînement du jour et le jeu
 * à plusieurs. Le reste a sa place dans le menu.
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
    <main className="lagon-accueil">
      <div className="lagon-scene">
        <Paysage personnages />
        <ProfileHeader profile={profile} />
      </div>
      <div className="lagon-feuille">
        {PEDAGOGIE && profile.placed === false && (
          <div className="mb-5">
            <ModeCard to="/practice/placement" icon="🧭" title="Trouver mon niveau en maths" text="8 questions, du très facile au très dur : les maths démarrent à ton niveau." tone="bg-marker" />
          </div>
        )}
        <div className="grid gap-5 lg:grid-cols-2 lg:items-center lg:gap-8">
          <DailyCard />
          <div className="grid grid-cols-2 gap-3">
            {profile.mayotte && <Link to="/practice/training/mayotte" className="carte-lagon carte-mayotte col-span-2"><Paysage /><span>{MAYOTTE_LABEL}</span></Link>}
            {MATHS && <Link to="/practice/training/auto" className="carte-lagon bg-[#BDEBEA]">Maths du jour<IllustrationEntrainement /></Link>}
            <Link to="/duel" className={`carte-lagon bg-marker ${MATHS ? '' : 'col-span-2'}`}>Jouer à plusieurs<IllustrationPlusieurs /></Link>
          </div>
        </div>
        {(AVENTURE || (MENUS.erreurs && profile.open_mistakes > 0)) && (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {AVENTURE && (
              <ModeCard
                to="/monde"
                icon="🏝️"
                title="Reprendre l’aventure"
                text={crew ? `Ton équipage t’attend à bord : ${crew}` : 'Navigue d’île en île et mets-toi dans la peau d’un métier !'}
                tone="bg-ok-light"
              />
            )}
            {MENUS.erreurs && profile.open_mistakes > 0 && (
              <ModeCard to="/practice/review" icon="📒" title="Mes erreurs à revoir" text="Corrige-les pour qu’elles ne reviennent plus." tone="bg-paper" badge={String(profile.open_mistakes)} />
            )}
          </div>
        )}
      </div>
    </main>
  );
}

/** En-tête posé sur le ciel : le prénom, le niveau et les étoiles (et les pièces d'or, avec les bateaux). */
function ProfileHeader({ profile }: { profile: Profile }) {
  const xpPct = Math.round((profile.xp_in_level / profile.xp_for_next) * 100);
  return (
    <header className="relative flex items-start justify-between gap-3 p-5 lg:p-7">
      <div className="min-w-0">
        <h1 className="truncate text-2xl sm:text-3xl">Salut {profile.pseudo} !</h1>
        <div className="mt-1 flex items-center gap-3">
          <span className="shrink-0 font-bold">Niveau {profile.level}</span>
          <div className="h-2.5 w-24 overflow-hidden rounded-full bg-white" aria-label={`${profile.xp_in_level} XP sur ${profile.xp_for_next}`}>
            <span className="block h-full rounded-full bg-corail" style={{ width: `${xpPct}%` }} />
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="tag bg-white text-base text-ink tabular-nums" aria-label={`${profile.stars} étoiles`}>⭐ {profile.stars}</span>
        {BATEAUX && <Link to="/chantier" className="tag bg-white text-base text-ink tabular-nums" aria-label={`${profile.gold} pièces d’or : chantier naval`}>🪙 {profile.gold}</Link>}
        <Link to="/moi" className="flex h-11 w-11 items-center justify-center rounded-full bg-marker text-2xl" aria-label="Moi : mon profil">{profile.avatar}</Link>
      </div>
    </header>
  );
}
