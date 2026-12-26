/** Remplace `services/speech` du jeu : pas de lecture à voix haute dans l'aperçu. */
export const canSpeak = () => false;
export const warmUp = () => {};
export const speech = { speak: () => {}, stop: () => {} };
