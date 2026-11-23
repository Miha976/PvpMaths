import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './viewmodels/AppViewModel';
import { DuelScreen } from './views/screens/DuelScreen';
import { HomeScreen } from './views/screens/HomeScreen';
import { PracticeScreen } from './views/screens/PracticeScreen';
import { ProfilesScreen } from './views/screens/ProfilesScreen';
import { ProgressScreen } from './views/screens/ProgressScreen';
import { SettingsScreen } from './views/screens/SettingsScreen';

function Router() {
  const { ready, needsServer, profileId } = useApp();
  if (!ready) return null;
  if (needsServer) return <SettingsScreen />;
  return (
    <Routes>
      <Route path="/settings" element={<SettingsScreen />} />
      {profileId === null ? (
        <Route path="*" element={<ProfilesScreen />} />
      ) : (
        <>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/practice/:mode/:skill?" element={<PracticeScreen />} />
          <Route path="/duel" element={<DuelScreen />} />
          <Route path="/progress" element={<ProgressScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </>
      )}
    </Routes>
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
