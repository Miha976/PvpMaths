import { lazy, Suspense, type ComponentType } from 'react';
import { HashRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AVENTURE, BATEAUX, MENUS, MATHS, CASSE_TETES } from './features';
import { isNative } from './services/serverConfig';
import { AppProvider, useApp } from './viewmodels/AppViewModel';
import { DuelScreen } from './views/screens/DuelScreen';
import { HomeScreen } from './views/screens/HomeScreen';
import { ChaserGallery } from './views/screens/ChaserGallery';
import { PracticeScreen } from './views/screens/PracticeScreen';
import { ProfilesScreen } from './views/screens/ProfilesScreen';
import { ProgressScreen } from './views/screens/ProgressScreen';
import { ShipyardScreen } from './views/screens/ShipyardScreen';
import { ParentScreen } from './views/screens/ParentScreen';
import { SettingsScreen } from './views/screens/SettingsScreen';
import { JoinScreen } from './views/screens/JoinScreen';
import { ThemesScreen } from './views/screens/ThemesScreen';
import { TrainingScreen } from './views/screens/TrainingScreen';
import { PuzzleScreen } from './views/screens/PuzzleScreen';
import { MeScreen } from './views/screens/MeScreen';
import { VoiceScreen } from './views/screens/VoiceScreen';
import { ChallengeNewScreen, ChallengeScreen } from './views/screens/ChallengeScreen';
import { FriendScreen } from './views/screens/FriendScreen';
import { FriendsScreen } from './views/screens/FriendsScreen';
import { TabLayout } from './views/components/TabBar';

/** Le grand écran, chargé seulement par l'appareil qui diffuse. */
const BigScreen = lazy(() => import('./views/screens/BigScreen').then((m) => ({ default: m.BigScreen })));

type Aventure = typeof import('./views/aventure');
/** Un écran de l'aventure, téléchargé à la première visite (jamais si elle est masquée). */
const page = (name: keyof Aventure): ComponentType =>
  lazy(() => import('./views/aventure').then((m) => ({ default: m[name] })));
const Rien: ComponentType = () => null;
const WorldScreen = AVENTURE ? page('WorldScreen') : Rien;
const MetiersScreen = AVENTURE ? page('MetiersScreen') : Rien;
const CrewScreen = AVENTURE ? page('CrewScreen') : Rien;
const JournalScreen = AVENTURE ? page('JournalScreen') : Rien;
const EnigmaScreen = AVENTURE ? page('EnigmaScreen') : Rien;
const ExpeditionScreen = AVENTURE ? page('ExpeditionScreen') : Rien;
const FinaleFriendScreen = AVENTURE ? page('FinaleFriendScreen') : Rien;
const FinaleScreen = AVENTURE ? page('FinaleScreen') : Rien;
const IslandScreen = AVENTURE ? page('IslandScreen') : Rien;
const MissionScreen = AVENTURE ? page('MissionScreen') : Rien;

/** Bandeau discret : reconnexion automatique (Android) ou serveur en ligne qui se réveille. */
function ConnectionBanner() {
  const { connection, rediscover, serverWaking } = useApp();
  if (serverWaking) {
    return (
      <p className="bg-marker px-4 py-2 text-center font-bold" role="status">
        Le serveur se réveille, ça peut prendre jusqu’à une minute…
      </p>
    );
  }
  if (connection === 'searching') {
    return (
      <p className="bg-marker px-4 py-2 text-center font-bold" role="status">
        L’adresse du serveur a changé, je le recherche sur le réseau…
      </p>
    );
  }
  if (connection === 'lost') {
    return (
      <p className="flex flex-wrap items-center justify-center gap-3 bg-redpen-light px-4 py-2 text-center font-bold text-redpen" role="alert">
        Serveur introuvable.
        <button type="button" className="underline" onClick={() => void rediscover()}>Réessayer</button>
        {(MENUS.reglages || isNative) && <Link to="/settings" className="underline">Réglages</Link>}
      </p>
    );
  }
  return null;
}

function Router() {
  const { ready, needsServer, profileId } = useApp();
  if (!ready) return null;
  if (needsServer) return <SettingsScreen />;
  return (
    <>
    <ConnectionBanner />
    <Suspense fallback={null}>
    <Routes>
      <Route path="/rejoindre" element={<JoinScreen />} />
      {/* sans profil : l'écran diffuse la partie, il ne joue pas */}
      <Route path="/ecran" element={<BigScreen />} />
      {profileId === null ? (
        <>
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="*" element={<ProfilesScreen />} />
        </>
      ) : (
        <>
          {/* les onglets du menu et leurs pages */}
          <Route element={<TabLayout />}>
            <Route path="/" element={<HomeScreen />} />
            {AVENTURE && <Route path="/monde" element={<WorldScreen />} />}
            {AVENTURE && <Route path="/metiers" element={<MetiersScreen />} />}
            {BATEAUX && <Route path="/chantier" element={<ShipyardScreen />} />}
            {AVENTURE && <Route path="/equipage" element={<CrewScreen />} />}
            <Route path="/entrainement" element={MATHS ? <TrainingScreen /> : <Navigate to="/themes" replace />} />
            <Route path="/themes" element={<ThemesScreen />} />
            {CASSE_TETES && <Route path="/casse-tete" element={<PuzzleScreen />} />}
            <Route path="/duel/:code?" element={<DuelScreen />} />
            <Route path="/moi" element={<MeScreen />} />
            {MENUS.progression && <Route path="/progress" element={<ProgressScreen />} />}
            {MENUS.parents && <Route path="/parents" element={<ParentScreen />} />}
            <Route path="/settings" element={<SettingsScreen />} />
            {MENUS.voix && <Route path="/voix" element={<VoiceScreen />} />}
            {AVENTURE && <Route path="/journal" element={<JournalScreen />} />}
            <Route path="/amis" element={<FriendsScreen />} />
            <Route path="/amis/:id" element={<FriendScreen />} />
            <Route path="/defi/nouveau/:fid" element={<ChallengeNewScreen />} />
            <Route path="/defi/:id" element={<ChallengeScreen />} />
            {AVENTURE && <Route path="/enigme/:id" element={<EnigmaScreen />} />}
            {AVENTURE && <Route path="/ile-oubliee" element={<FinaleScreen />} />}
            {AVENTURE && <Route path="/ile-oubliee/ami" element={<FinaleFriendScreen />} />}
            {AVENTURE && <Route path="/expedition/:id" element={<ExpeditionScreen />} />}
          </Route>
          {/* en partie : plein écran, sans menu */}
          <Route path="/practice/:mode/:skill?" element={<PracticeScreen />} />
          {import.meta.env.DEV && <Route path="/__poursuivants/:n?" element={<ChaserGallery />} />}
          {AVENTURE && <Route path="/ile/:metier" element={<IslandScreen />} />}
          {AVENTURE && <Route path="/mission/:metier/:mission/:etape" element={<MissionScreen />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
    </Suspense>
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Router />
      </HashRouter>
    </AppProvider>
  );
}
