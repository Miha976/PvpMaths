import { createContext, useContext, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AVENTURE, BATEAUX, JEU_A_PLUSIEURS, MENUS, MATHS } from '../../features';
import { useApp } from '../../viewmodels/AppViewModel';

interface Tab {
  to: string;
  /** Tracé SVG, sur 24 × 24. */
  icon: string;
  label: string;
  /** Pages rangées sous cet onglet (l'onglet reste allumé). */
  under: string[];
}

const TABS: Tab[] = [
  { to: '/', icon: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', label: 'Accueil', under: [] },
  ...(AVENTURE ? [{ to: '/monde', icon: 'M3 19q4.5-3 9 0t9 0M5 15q5-2 7-10 2 8 7 10', label: 'Aventure', under: ['/monde', '/metiers', '/chantier', '/equipage'] }] : []),
  MATHS
    ? { to: '/entrainement', icon: 'M6 5v14M18 5v14M3 8v8M21 8v8M6 12h12', label: 'S’entraîner', under: ['/entrainement'] }
    : { to: '/themes', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', label: 'Thèmes', under: ['/themes'] },
  { to: '/duel', icon: 'M8.5 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20q.5-6 6.5-6t6.5 6M16 4.500a3.200 3.200 0 010 6.200M18 14.500q3.500 1 4 5.500', label: JEU_A_PLUSIEURS, under: ['/duel'] },
  { to: '/moi', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21q1-7 8-7t8 7', label: 'Moi', under: ['/moi', '/progress', '/parents', '/settings', '/voix', ...(BATEAUX && !AVENTURE ? ['/chantier'] : [])] },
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
  const badge = (t: Tab) => (MENUS.erreurs && t.to === '/entrainement' ? profile?.open_mistakes ?? 0 : 0);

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
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d={t.icon} /></svg>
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
