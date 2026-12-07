import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BoatLook, BoatPaint, BoatPart, BoatState, Shipyard, ShopItem } from '../models/types';
import { ApiError } from '../services/apiClient';
import { profileService } from '../services/profileService';
import { sfx } from '../services/sfx';
import { useApp } from './AppViewModel';

export const PARTS: BoatPart[] = ['bateau', 'coque', 'voile', 'pavillon'];

/**
 * Le chantier naval : on essaie une décoration (aperçu immédiat), on l'achète avec ses pièces d'or,
 * puis elle est posée sur le bateau. Les décorations gratuites ou déjà achetées se posent d'un toucher.
 */
export function useShipyardVM() {
  const { profileId, profile, refreshProfile } = useApp();
  const [shop, setShop] = useState<Shipyard | null>(null);
  const [boat, setBoat] = useState<BoatState | null>(null);
  const [part, setPart] = useState<BoatPart>('bateau');
  /** Décoration essayée (pas encore à soi) : l'aperçu la montre. */
  const [trying, setTrying] = useState<ShopItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    profileService.shipyard().then(setShop).catch(() => setError('Le chantier naval est fermé (pas de connexion).'));
  }, []);
  useEffect(() => {
    if (profile && !boat) setBoat({ gold: profile.gold, look: profile.boat, owned: profile.owned, paint: profile.boat_paint, iles: profile.crew.length });
  }, [profile, boat]);

  const owns = useCallback((item: ShopItem) => item.price === 0 || !!boat?.owned.includes(item.id), [boat]);

  const paint: BoatPaint | null = useMemo(() => {
    if (!boat) return null;
    return trying ? { ...boat.paint, [trying.category]: trying.paint } : boat.paint;
  }, [boat, trying]);

  const run = async (job: () => Promise<BoatState>) => {
    setBusy(true);
    setError(null);
    try {
      const next = await job();
      setBoat(next);
      setTrying(null);
      void refreshProfile();
      return next;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Impossible de joindre le chantier.');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const dress = (look: BoatLook) => (profileId === null ? null : run(() => profileService.dress(profileId, look)));

  /** Toucher une décoration : posée si on l'a, sinon essayée. */
  const pick = (item: ShopItem) => {
    if (!boat || busy) return;
    if (owns(item)) {
      setTrying(null);
      if (boat.look[item.category] !== item.key) void dress({ ...boat.look, [item.category]: item.key });
    } else {
      setTrying(item);
    }
  };

  const buy = async () => {
    if (!trying || !boat || profileId === null) return;
    const item = trying;
    const bought = await run(() => profileService.buy(profileId, item.id));
    if (bought) {
      sfx.play('treasure');
      await dress({ ...bought.look, [item.category]: item.key });
    }
  };

  return {
    shop, boat, paint, part, error, busy, trying,
    items: shop?.items.filter((i) => i.category === part) ?? [],
    choosePart: (p: BoatPart) => { setPart(p); setTrying(null); },
    owns, pick, buy,
    cancel: () => setTrying(null),
    isWorn: (item: ShopItem) => boat?.look[item.category] === item.key,
    canAfford: (item: ShopItem) => (boat?.gold ?? 0) >= item.price,
    /** Îles qu'il faut encore terminer pour que le chantier vende ce bateau (0 : à vendre). */
    islandsMissing: (item: ShopItem) => Math.max(0, (item.iles ?? 0) - (boat?.iles ?? 0)),
  };
}
