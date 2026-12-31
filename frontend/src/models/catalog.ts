import { MATHS } from '../features';
import type { CultureKey, DuelSkill, SkillKey, ThemeKey } from './types';

/** Copie locale du catalogue, pour afficher l'interface même avant la réponse du serveur. */
export const SKILL_LABELS: Record<SkillKey, { label: string; icon: string }> = {
  addition: { label: 'Calcul mental + / −', icon: '➕' },
  tables: { label: 'Tables et produits', icon: '✖️' },
  mult10: { label: 'Numération et puissances de 10', icon: '🔟' },
  posees: { label: 'Opérations posées', icon: '📝' },
  decimaux: { label: 'Nombres décimaux', icon: '🔢' },
  fractions: { label: 'Fractions', icon: '🍕' },
  problemes: { label: 'Résolution de problèmes', icon: '🧩' },
  mesures: { label: 'Mesures et durées', icon: '📏' },
  proportion: { label: 'Proportionnalité', icon: '⚖️' },
  relatifs: { label: 'Nombres relatifs', icon: '🌡️' },
  litteral: { label: 'Calcul littéral', icon: '🔤' },
  puissances: { label: 'Puissances', icon: '⚡' },
  equations: { label: 'Équations', icon: '🔍' },
  logique: { label: 'Énigmes et logique', icon: '🧠' },
  sciences: { label: 'Sciences', icon: '🔬' },
  geographie: { label: 'Géographie', icon: '🏝️' },
  lieux: { label: 'Lieux', icon: '📍' },
  histoire: { label: 'Histoire', icon: '📜' },
  decouvertes: { label: 'Sciences et découvertes', icon: '🌋' },
};

/** Culture générale sur Mayotte. « mayotte » mélange les trois matières. */
export const CULTURE: CultureKey[] = ['geographie', 'lieux', 'histoire', 'decouvertes'];
export const MAYOTTE = 'mayotte';
export const MAYOTTE_LABEL = 'Découvrir Mayotte';
export const isCulture = (skill: string): boolean => skill === MAYOTTE || (CULTURE as string[]).includes(skill);

/** Pseudo-notion : uniquement des situations de la vie courante, toutes notions confondues. */
export const REAL_LIFE = 'vraie-vie';
export const REAL_LIFE_LABEL = 'Maths de la vraie vie';

export const THEMES: Record<ThemeKey, { label: string; icon: string }> = {
  cuisine: { label: 'Cuisine', icon: '🍳' },
  courses: { label: 'Courses et argent', icon: '🛒' },
  sport: { label: 'Sport', icon: '⚽' },
  voyage: { label: 'Voyages et transports', icon: '🚆' },
  nature: { label: 'Animaux et nature', icon: '🐢' },
  espace: { label: 'Espace et sciences', icon: '🚀' },
  jeux: { label: 'Jeux et écrans', icon: '🎮' },
  maison: { label: 'Maison et jardin', icon: '🏡' },
  temps: { label: 'Heures, dates et histoire', icon: '⏰' },
  loisirs: { label: 'Musique, cinéma et lecture', icon: '🎬' },
  corps: { label: 'Corps et santé', icon: '🫀' },
  planete: { label: 'Écologie', icon: '🌍' },
  histoire_sciences: { label: 'Histoire et sciences', icon: '🧭' },
  iles: { label: "Les îles de l'archipel", icon: '🏝️' },
  metiers: { label: 'Métiers (5e à expert)', icon: '🧑‍🔧' },
};

/** Sans les maths, on choisit directement un thème de Mayotte ; avec, une notion (Mayotte ou maths). */
export const SKILL_FIELD = MATHS ? 'Notion' : 'Thème';

export const DUEL_SKILLS: { key: DuelSkill; label: string }[] = !MATHS ? [
  { key: 'mayotte', label: 'Tout mélanger' },
  ...CULTURE.map((key) => ({ key, label: SKILL_LABELS[key].label })),
] : [
  { key: 'mayotte', label: 'Mayotte : tout mélanger' },
  ...CULTURE.map((key) => ({ key, label: `Mayotte : ${SKILL_LABELS[key].label.toLowerCase()}` })),
  { key: 'mental', label: 'Maths : calcul mental' },
  { key: 'all', label: 'Maths : tout le programme' },
  { key: 'vraie-vie', label: 'Maths de la vraie vie' },
  ...(Object.keys(SKILL_LABELS) as SkillKey[]).filter((k) => !isCulture(k)).map((key) => ({ key, label: SKILL_LABELS[key].label })),
];

/** Les 5 crans de difficulté affichés partout, pour les maths comme pour la culture. */
export const DIFFICULTY_NAMES = ['Très facile', 'Facile', 'Moyen', 'Difficile', 'Très dur'];

/**
 * Étendue des niveaux de chaque notion (comme `Skill.min_level` / `max_level` côté serveur).
 * En interne, les maths gardent 10 niveaux (0 à 9) et la culture 5 (1 à 5) ; on n'affiche que la difficulté.
 */
const BOUNDS: Record<string, [number, number]> = {
  posees: [1, 9], decimaux: [1, 9], fractions: [1, 9], mesures: [1, 9], proportion: [1, 9],
  relatifs: [6, 9], litteral: [6, 9], puissances: [7, 9], equations: [7, 9], logique: [4, 9], sciences: [5, 9],
};

export function levelBounds(skill: string): [number, number] {
  return isCulture(skill) ? [1, 5] : BOUNDS[skill] ?? [0, 9];
}

const round = (x: number) => Math.floor(x + 0.5);

/** Cran de difficulté (0 à 4) d'un niveau, rapporté à l'étendue de la notion. */
export function difficultyOf(skill: string, level: number): number {
  const [lo, hi] = levelBounds(skill);
  if (hi === lo) return 2;
  return round(((Math.max(lo, Math.min(hi, level)) - lo) * 4) / (hi - lo));
}

/** Nom affiché du niveau d'une notion : sa difficulté, de « Très facile » à « Très dur ». */
export function levelName(skill: string, level: number): string {
  return DIFFICULTY_NAMES[difficultyOf(skill, level)];
}

/**
 * Niveaux proposés pour un duel ou un défi : un par cran de difficulté (moins si la notion a peu de niveaux).
 * Avec un sous-thème (`topicLevels`), seulement les niveaux où il existe, un par cran. Même règle que
 * `setting_levels` côté serveur.
 */
export function levelOptions(skill: string, topicLevels?: number[] | null): [number, string][] {
  const [lo, hi] = levelBounds(skill);
  let levels: number[];
  if (topicLevels?.length) {
    const seen = new Set<number>();
    levels = topicLevels.filter((l) => {
      const c = difficultyOf(skill, l);
      if (seen.has(c)) return false;
      seen.add(c);
      return true;
    });
  } else {
    levels = hi - lo + 1 >= 5
      ? [0, 1, 2, 3, 4].map((c) => lo + round((c * (hi - lo)) / 4))
      : Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  }
  return levels.map((l) => [l, levelName(skill, l)]);
}

/** Étoiles possibles : une par niveau maîtrisé (5 pour la culture, du CE1 à l'expert pour les maths). */
export function starsMax(skill: string): number {
  return isCulture(skill) ? 5 : 9;
}

/** Le niveau proposé le plus proche (même règle que `snap_level` côté serveur). */
export function clampLevel(skill: string, level: number, topicLevels?: number[] | null): number {
  const options = levelOptions(skill, topicLevels).map(([l]) => l);
  return options.reduce((best, l) => (Math.abs(l - level) < Math.abs(best - level) ? l : best), options[0]);
}

/** Part de l'échelle de la notion déjà parcourue, de 0 à 1 (barre de progression). */
export function levelRatio(skill: string, level: number): number {
  const [lo, hi] = levelBounds(skill);
  return (Math.max(lo, Math.min(hi, level)) - lo + 1) / (hi - lo + 1);
}

/** Format "humain" à la française pour la saisie : 1250.5 → "1 250,5" */
export function formatInput(raw: string): string {
  if (raw.startsWith('-')) return `−${formatInput(raw.slice(1))}`;
  if (raw.includes('/')) return raw.replace('/', ' / ').trim();
  if (raw.includes('h')) return raw.replace('h', ' h ').trim();
  const [int, dec] = raw.split(',');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec !== undefined ? `${grouped},${dec}` : grouped;
}
