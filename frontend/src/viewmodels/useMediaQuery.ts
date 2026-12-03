import { useEffect, useState } from 'react';

/** Grand écran (ordinateur, tablette en paysage) : même seuil que le `lg` de Tailwind. */
export const WIDE = '(min-width: 1024px)';

/**
 * Suit une media query. Sert aux écrans qui ne montrent pas la même chose sur téléphone :
 * sur un petit écran, on affiche une chose à la fois plutôt que tout en même temps.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}
