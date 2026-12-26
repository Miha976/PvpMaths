import { Maki } from '@jeu/views/components/Lagon';
import { createContext, useContext, useEffect, useState } from 'react';
import { createHashRouter, Navigate, NavLink, Outlet, RouterProvider } from 'react-router-dom';
import { appel, connecte, ErreurApi, garderJeton, type Membre } from './api';
import { Alerte, Attente } from './commun';
import { Connexion } from './pages/Connexion';
import { Edition } from './pages/Edition';
import { Liste } from './pages/Liste';
import { Membres } from './pages/Membres';
import { Sources } from './pages/Sources';

const Moi = createContext<Membre | null>(null);
export const useMoi = () => useContext(Moi)!;

function Cadre() {
  const moi = useMoi();
  const style = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-4 py-2 font-display font-bold ${isActive ? 'bg-white text-ink' : 'text-white hover:bg-white/15'}`;
  return (
    <div className="min-h-dvh">
      <header className="bg-pen-dark text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="flex items-center gap-2 font-display text-lg font-bold"><Maki className="h-9 w-9" />AnliQuiz, édition</span>
          <nav className="flex gap-1">
            <NavLink to="/questions" className={style}>Questions</NavLink>
            <NavLink to="/sources" className={style}>Sources</NavLink>
            {moi.role === 'admin' && <NavLink to="/membres" className={style}>Membres</NavLink>}
          </nav>
          <span className="ml-auto text-sm">{moi.nom} ({moi.role})</span>
          <button type="button" className="text-sm underline" onClick={() => { garderJeton(''); location.reload(); }}>Se déconnecter</button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6"><Outlet /></main>
    </div>
  );
}

const router = createHashRouter([{
  element: <Cadre />,
  children: [
    { path: '/questions', element: <Liste /> },
    { path: '/nouvelle', element: <Edition key="nouvelle" /> },
    { path: '/questions/:id', element: <Edition /> },
    { path: '/sources', element: <Sources /> },
    { path: '/membres', element: <Membres /> },
    { path: '*', element: <Navigate to="/questions" replace /> },
  ],
}]);

export default function App() {
  const [moi, setMoi] = useState<Membre | null>(null);
  const [erreur, setErreur] = useState<ErreurApi | null>(null);
  const [pret, setPret] = useState(!connecte());
  const entrer = () => {
    setErreur(null);
    appel<Membre>('/moi').then(setMoi, (e: ErreurApi) => {
      if (e.code === 401 || e.code === 403) garderJeton('');
      setErreur(e);
    }).finally(() => setPret(true));
  };
  useEffect(() => { if (connecte()) entrer(); }, []);
  if (!pret) return <Attente />;
  if (!moi) return <Connexion onEntree={entrer} alerte={<Alerte erreur={erreur} />} />;
  return <Moi.Provider value={moi}><RouterProvider router={router} /></Moi.Provider>;
}
