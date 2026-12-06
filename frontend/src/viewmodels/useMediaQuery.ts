import { useEffect, useState } from 'react';

/**
 * Grand écran : ordinateur, tablette en paysage, et téléphone tenu à l'horizontale (large mais bas :
 * la mer à gauche, la question à droite, plutôt qu'un pavé qui cache tout). Même requête que le `lg`
 * de Tailwind et `$wide` en SCSS.
 */
export const WIDE = '(min-width: 1024px), (orientation: landscape) and (min-width: 640px) and (max-height: 600px)';
/** Grand écran mais bas (téléphone à l'horizontale) : la colonne de droite est large, l'en-tête étroit. */
export const WIDE_SHORT = '(min-width: 1024px) and (max-height: 600px), (orientation: landscape) and (min-width: 640px) and (max-height: 600px)';
/** Souris (ou pavé tactile) : on parle de « cliquer » et des flèches du clavier, sinon de « toucher ». */
export const POINTER = '(hover: hover) and (pointer: fine)';
/** Grand écran assez haut pour afficher la question en grand sans faire défiler la colonne. */
export const ROOMY = '(min-width: 1024px) and (min-height: 880px)';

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
