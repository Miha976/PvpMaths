import { useEffect, useState } from 'react';
import { sfx } from '../services/sfx';

/** Sons du jeu activés ou coupés (choix retenu sur l'appareil). */
export function useSound() {
  const [muted, setMuted] = useState(sfx.muted);
  useEffect(() => sfx.subscribe(setMuted), []);
  return { muted, toggle: () => sfx.setMuted(!muted) };
}
