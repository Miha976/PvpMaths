import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AVENTURE, BATEAUX, MENUS, PEDAGOGIE } from '../../features';
import type { ChallengeList, FriendsState } from '../../models/types';
import { profileService } from '../../services/profileService';
import { useApp } from '../../viewmodels/AppViewModel';
import { ExpeditionInvites } from '../components/ExpeditionInvites';
import { InstallCard } from '../components/InstallCard';
import { ProfileCode } from '../components/ProfileCode';
import { Screen } from '../components/Screen';
import { isNative } from '../../services/serverConfig';

interface Tile { to: string; icon: string; title: string; text: string }

/** Onglet « Moi » : mes amis et le code pour retrouver mon profil (et les menus de `MENUS`, s'ils sont actifs). */
export function MeScreen() {
  const { profile, profileId, selectProfile } = useApp();
  const [friends, setFriends] = useState<FriendsState | null>(null);
  const [challenges, setChallenges] = useState<ChallengeList | null>(null);
  useEffect(() => {
    if (profileId === null) return;
    profileService.friends(profileId).then(setFriends).catch(() => undefined);
    profileService.challenges(profileId).then(setChallenges).catch(() => undefined);
  }, [profileId]);
  if (!profile) return <Screen><p className="pt-10 text-ink-soft">Chargement…</p></Screen>;

  const xpPct = Math.round((profile.xp_in_level / profile.xp_for_next) * 100);
  const crew = profile.crew.length;
  const mine: Tile[] = [
    ...(MENUS.progression ? [{ to: '/progress', icon: '📈', title: 'Ma progression', text: 'Mes notions, mes badges, mes records' }] : []),
    ...(BATEAUX ? [{ to: '/chantier', icon: '⛵', title: 'Mon bateau', text: `${profile.gold} 🪙 pour le décorer${AVENTURE ? ' au chantier naval' : ''}` }] : []),
    ...(AVENTURE ? [{ to: '/equipage', icon: '🧑‍✈️', title: 'Mon équipage', text: crew ? `${profile.crew.map((c) => c.icone).join(' ')} ${crew} à bord` : 'Termine une île pour recruter ton premier matelot' }] : []),
    { to: '/amis', icon: '🤝', title: 'Mes amis', text: friendsText(friends, challenges) },
    ...(PEDAGOGIE ? [{ to: '/practice/placement', icon: '🧭', title: profile.placed ? 'Refaire le test de niveau' : 'Trouver mon niveau en maths', text: '8 questions pour régler les maths à ton niveau' }] : []),
    ...(AVENTURE ? [{ to: '/journal', icon: '📖', title: 'Le journal d’Odile', text: 'Les pages trouvées dans les bouteilles à la mer' }] : []),
    ...(MENUS.voix ? [{ to: '/voix', icon: '🔈', title: 'Voix de lecture', text: 'Choisis la voix qui te lit les énoncés' }] : []),
  ];
  const grownUps: Tile[] = [
    ...(MENUS.parents ? [{ to: '/parents', icon: '🔐', title: 'Espace parents', text: 'Le suivi de la semaine, protégé par un code' }] : []),
    ...(MENUS.reglages || isNative ? [{ to: '/settings', icon: '⚙️', title: 'Réglages', text: 'L’adresse du serveur de jeu' }] : []),
  ];

  return (
    <Screen wide>
      <section className="sheet mt-5 flex flex-wrap items-center gap-4 p-4 sm:mt-6 sm:p-5">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-marker text-4xl" aria-hidden>
          {profile.avatar}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl sm:text-3xl">{profile.pseudo}</h1>
          <div className="mt-1 flex items-center gap-3">
            <span className="shrink-0 font-bold text-pen-dark">Niveau {profile.level}</span>
            <div className="h-3 max-w-48 flex-1 overflow-hidden rounded-full bg-pen-light" aria-label={`${profile.xp_in_level} XP sur ${profile.xp_for_next}`}>
              <span className="block h-full bg-marker" style={{ width: `${xpPct}%` }} />
            </div>
          </div>
        </div>
        <button type="button" className="btn btn-paper w-full sm:w-auto" onClick={() => void selectProfile(null)}>
          🔄 Changer de joueur
        </button>
      </section>

      {AVENTURE && <div className="mt-4"><ExpeditionInvites /></div>}
      <TileList title="À moi" tiles={mine} />
      {grownUps.length > 0 && <TileList title="Suivi et réglages" tiles={grownUps} />}
      {!MENUS.progression && <div className="mt-6"><ProfileCode /></div>}
      <InstallCard />
    </Screen>
  );
}

/** « 2 demandes à accepter », « 3 amis », ou comment commencer. */
function friendsText(f: FriendsState | null, c: ChallengeList | null): string {
  if (!f) return 'Ajoute tes amis avec leur code d’ami';
  const live = c && [...c.a_relever, ...c.a_terminer, ...c.en_attente].find((d) => d.enDirect);
  if (live) return `🟢 ${live.ami.pseudo} joue un défi avec toi en ce moment !`;
  if (c?.a_relever.length) return `⚔️ ${c.a_relever.length === 1 ? 'Un défi' : `${c.a_relever.length} défis`} à relever !`;
  if (c?.resultats.some((r) => r.nouveau)) return '🆕 Le résultat d’un défi est arrivé !';
  if (f.recues.length) return `📬 ${f.recues.length === 1 ? 'Une demande' : `${f.recues.length} demandes`} à accepter !`;
  if (f.amis.length) return `${f.amis.length} ami${f.amis.length > 1 ? 's' : ''} : ${f.amis.slice(0, 5).map((a) => a.avatar).join(' ')}`;
  return 'Ajoute tes amis avec leur code d’ami';
}

function TileList({ title, tiles }: { title: string; tiles: Tile[] }) {
  return (
    <section className="mt-6">
      <h2 className="mb-3 text-xl">{title}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.to}>
            <Link to={t.to} className="flex h-full items-center gap-3 rounded-note bg-white p-4 transition-transform hover:bg-marker-soft active:translate-y-0.5">
              <span className="text-3xl" aria-hidden>{t.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold leading-tight">{t.title}</span>
                <span className="text-sm text-ink-soft">{t.text}</span>
              </span>
              <span className="text-xl opacity-50" aria-hidden>›</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
