import { createContext, useContext, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AVENTURE } from '../../features';
import { useApp } from '../../viewmodels/AppViewModel';

interface Tab {
  to: string;
  icon: string;
  label: string;
  /** Pages rangées sous cet onglet (l'onglet reste allumé). */
  under: string[];
}

const TABS: Tab[] = [
  { to: '/', icon: '🏠', label: 'Accueil', under: [] },
  ...(AVENTURE ? [{ to: '/monde', icon: '🏝️', label: 'Aventure', under: ['/monde', '/metiers', '/chantier', '/equipage'] }] : []),
  { to: '/entrainement', icon: '🎯', label: 'S’entraîner', under: ['/entrainement'] },
  { to: '/duel', icon: '⚔️', label: 'Duel', under: ['/duel'] },
  { to: '/moi', icon: '🙂', label: 'Moi', under: ['/moi', '/progress', '/parents', '/settings', '/voix', ...(AVENTURE ? [] : ['/chantier'])] },
];

const HideContext = createContext<(hidden: boolean) => void>(() => {});

/** Une page cache la barre le temps d'une partie (duel lancé…). */
export function useHideTabBar(hidden: boolean) {
  const set = useContext(HideContext);
  useEffect(() => {
    set(hidden);
    return () => set(false);
  }, [hidden, set]);
}

/**
 * Gabarit des pages principales : la barre d'onglets en bas sur téléphone et tablette,
 * une colonne dans la marge du cahier sur grand écran. Les parties (questions, missions, île)
 * s'affichent sans elle, pour rester concentré.
 */
export function TabLayout() {
  const [hidden, setHidden] = useState(false);
  return (
    <HideContext.Provider value={setHidden}>
      <div className={hidden ? undefined : 'with-tabbar'}>
        <Outlet />
      </div>
      {!hidden && <TabBar />}
    </HideContext.Provider>
  );
}

function TabBar() {
  const { profile } = useApp();
  const { pathname } = useLocation();
  const isOn = (t: Tab) => (t.to === '/' ? pathname === '/' : t.under.some((p) => pathname === p || pathname.startsWith(p + '/')));
  const badge = (t: Tab) => (t.to === '/entrainement' ? profile?.open_mistakes ?? 0 : 0);

  return (
    <nav className="tabbar" aria-label="Menu principal">
      <ul>
        {TABS.map((t) => {
          const on = isOn(t);
          const n = badge(t);
          return (
            <li key={t.to}>
              <NavLink to={t.to} end={t.to === '/'} className={on ? 'is-on' : undefined} aria-current={on ? 'page' : undefined}>
                <span className="tab-icon" aria-hidden>
                  {t.to === '/moi' && profile ? profile.avatar : t.icon}
                  {n > 0 && <span className="tab-badge">{n > 9 ? '9+' : n}</span>}
                </span>
                <span className="tab-label">{t.label}</span>
                {n > 0 && <span className="sr-only">, {n} erreur{n > 1 ? 's' : ''} à revoir</span>}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
