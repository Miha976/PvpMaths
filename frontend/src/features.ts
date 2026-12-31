/**
 * L'aventure (carte, îles, missions métiers, équipage, bouteilles et journal d'Odile, Île Oubliée)
 * est masquée le temps d'être retravaillée. Son code et les progrès enregistrés sont conservés :
 * passer à `true` la remet entièrement en place.
 */
export const AVENTURE: boolean = false;

/**
 * Les bateaux : la course animée derrière les questions (entraînement, duels, défis), le jeu à plusieurs
 * en équipage, « Mon bateau » et les pièces d'or qui servent à le décorer. Masqués eux aussi pour l'instant.
 */
export const BATEAUX: boolean = false;

/**
 * Menus retirés de l'interface, à retravailler plus tard. Leurs écrans et leurs données sont conservés :
 * repasser une ligne à `true` remet le menu et sa page.
 */
export const MENUS = {
  progression: false as boolean,
  voix: false as boolean,
  /** Adresse du serveur de jeu. L'appli Android la garde : elle en a besoin si le serveur change. */
  reglages: false as boolean,
  parents: false as boolean,
  /** Le cahier d'erreurs. L'entraînement continue de s'en servir pour reproposer les questions ratées. */
  erreurs: false as boolean,
};

/**
 * L'outil pédagogique, mis de côté tant que l'appli est un jeu tout public : test de placement, indices,
 * correction pas à pas, schéma en barres, « On le fait ensemble ? », diagnostic de l'erreur, messages de niveau
 * par notion. Le niveau adaptatif continue de régler la difficulté sans rien afficher, et le serveur enregistre
 * toujours chaque réponse : repasser à `true` remet tout en place.
 */
export const PEDAGOGIE: boolean = false;

/**
 * Les maths (calcul, logique, sciences, défi chrono, « Maths du jour ») : AnliQuiz est pour l'instant un quiz sur
 * Mayotte. Seuls restent les calculs sur Mayotte, mêlés au thème « Sciences et découvertes ». Le serveur suit
 * `PVPMATHS_MATHS` (voir `backend/app/features.py`) pour le défi du jour et les réglages par défaut.
 */
export const MATHS: boolean = false;

/**
 * Le casse-tête du jour. Sur Mayotte : le village mystère (trois énigmes de déduction). Les grilles (mini-sudoku,
 * futoshiki, sudoku 6 × 6) ne sont proposées par le serveur qu'avec les maths.
 */
export const CASSE_TETES: boolean = true;

/** Le nom du jeu à plusieurs (anciennement « Duel »), dans le menu et les consignes. */
export const JEU_A_PLUSIEURS = 'À plusieurs';
