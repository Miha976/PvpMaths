import { HashRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './viewmodels/AppViewModel';
import { DuelScreen } from './views/screens/DuelScreen';
import { HomeScreen } from './views/screens/HomeScreen';
import { MetiersScreen } from './views/screens/MetiersScreen';
import { MissionScreen } from './views/screens/MissionScreen';
import { WorldScreen } from './views/screens/WorldScreen';
import { IslandScreen } from './views/screens/IslandScreen';
import { ChaserGallery } from './views/screens/ChaserGallery';
import { PracticeScreen } from './views/screens/PracticeScreen';
import { ProfilesScreen } from './views/screens/ProfilesScreen';
import { ProgressScreen } from './views/screens/ProgressScreen';
import { ShipyardScreen } from './views/screens/ShipyardScreen';
import { CrewScreen } from './views/screens/CrewScreen';
import { ParentScreen } from './views/screens/ParentScreen';
import { SettingsScreen } from './views/screens/SettingsScreen';
import { JoinScreen } from './views/screens/JoinScreen';
import { TrainingScreen } from './views/screens/TrainingScreen';
import { MeScreen } from './views/screens/MeScreen';
import { VoiceScreen } from './views/screens/VoiceScreen';
import { EnigmaScreen } from './views/screens/EnigmaScreen';
import { ExpeditionScreen, FinaleFriendScreen, FinaleScreen } from './views/screens/FinaleScreen';
import { ChallengeNewScreen, ChallengeScreen } from './views/screens/ChallengeScreen';
import { FriendScreen } from './views/screens/FriendScreen';
import { FriendsScreen } from './views/screens/FriendsScreen';
import { JournalScreen } from './views/screens/JournalScreen';
import { TabLayout } from './views/components/TabBar';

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
        <Link to="/settings" className="underline">Réglages</Link>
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
    <Routes>
      <Route path="/rejoindre" element={<JoinScreen />} />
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
            <Route path="/monde" element={<WorldScreen />} />
            <Route path="/metiers" element={<MetiersScreen />} />
            <Route path="/chantier" element={<ShipyardScreen />} />
            <Route path="/equipage" element={<CrewScreen />} />
            <Route path="/entrainement" element={<TrainingScreen />} />
            <Route path="/duel/:code?" element={<DuelScreen />} />
            <Route path="/moi" element={<MeScreen />} />
            <Route path="/progress" element={<ProgressScreen />} />
            <Route path="/parents" element={<ParentScreen />} />
            <Route path="/settings" element={<SettingsScreen />} />
            <Route path="/voix" element={<VoiceScreen />} />
            <Route path="/journal" element={<JournalScreen />} />
            <Route path="/amis" element={<FriendsScreen />} />
            <Route path="/amis/:id" element={<FriendScreen />} />
            <Route path="/defi/nouveau/:fid" element={<ChallengeNewScreen />} />
            <Route path="/defi/:id" element={<ChallengeScreen />} />
            <Route path="/enigme/:id" element={<EnigmaScreen />} />
            <Route path="/ile-oubliee" element={<FinaleScreen />} />
            <Route path="/ile-oubliee/ami" element={<FinaleFriendScreen />} />
            <Route path="/expedition/:id" element={<ExpeditionScreen />} />
          </Route>
          {/* en partie : plein écran, sans menu */}
          <Route path="/practice/:mode/:skill?" element={<PracticeScreen />} />
          {import.meta.env.DEV && <Route path="/__poursuivants/:n?" element={<ChaserGallery />} />}
          <Route path="/ile/:metier" element={<IslandScreen />} />
          <Route path="/mission/:metier/:mission/:etape" element={<MissionScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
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
