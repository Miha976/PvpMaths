import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ExpeditionSummary } from '../../models/types';
import { profileService } from '../../services/profileService';
import { useApp } from '../../viewmodels/AppViewModel';

/**
 * Les expéditions vers l'Île Oubliée en cours : l'invitation d'un ami (« monte à bord ! ») ou la mienne.
 * Mise à jour toutes les 10 secondes, pour qu'une invitation arrive sans recharger.
 */
export function ExpeditionInvites() {
  const { profileId } = useApp();
  const [list, setList] = useState<ExpeditionSummary[]>([]);
  useEffect(() => {
    if (profileId === null) return;
    const load = () => profileService.expeditions(profileId).then(setList).catch(() => undefined);
    void load();
    const t = window.setInterval(() => document.visibilityState === 'visible' && void load(), 10_000);
    return () => window.clearInterval(t);
  }, [profileId]);
  if (list.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" aria-label="Expéditions vers l’Île Oubliée">
      {list.map((x) => (
        <li key={x.id}>
          <Link to={`/expedition/${x.id}`} className="sheet pop-in flex items-center gap-3 bg-marker-soft p-3 hover:bg-marker">
            <span className="text-3xl" aria-hidden>🏝️</span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">
                {x.role === 'matelot'
                  ? `${x.ami.avatar} ${x.ami.pseudo} t’invite à l’Île Oubliée !`
                  : `${x.ami.avatar} Expédition avec ${x.ami.pseudo}`}
              </span>
              <span className="text-sm text-ink-soft">
                {!x.aBord
                  ? x.role === 'matelot' ? 'Touche ici pour monter à bord : vous répondrez chacun votre tour.' : `On attend que ${x.ami.pseudo} monte à bord…`
                  : `Étape ${x.etape + 1} sur 6 · ${x.tour === x.role ? 'à toi de répondre' : `au tour de ${x.ami.pseudo}`}`}
              </span>
            </span>
            <span className="text-2xl font-bold text-pen-dark" aria-hidden>›</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
