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

export const DUEL_SKILLS: { key: DuelSkill; label: string }[] = [
  { key: 'mayotte', label: 'Mayotte : tout mélanger' },
  ...CULTURE.map((key) => ({ key, label: `Mayotte : ${SKILL_LABELS[key].label.toLowerCase()}` })),
  { key: 'mental', label: 'Maths : calcul mental' },
  { key: 'all', label: 'Maths : tout le programme' },
  { key: 'vraie-vie', label: 'Maths de la vraie vie' },
  ...(Object.keys(SKILL_LABELS) as SkillKey[]).filter((k) => !isCulture(k)).map((key) => ({ key, label: SKILL_LABELS[key].label })),
];

export const LEVEL_NAMES = ['', 'Échauffement', 'Facile', 'Moyen', 'Costaud', 'Champion'];

/** Échelle des maths, du CP à l'adulte (niveaux 0 à 9, comme `GRADES` côté serveur). */
export const GRADE_NAMES = ['CP', 'CE1', 'CE2', 'CM1', 'CM2', '6e', '5e', '4e', '3e', 'Expert'];
export const GRADE_COUNT = GRADE_NAMES.length;

/** Nom du niveau d'une notion : la classe pour les maths, les 5 paliers pour la culture. */
export function levelName(skill: string, level: number): string {
  return isCulture(skill) ? LEVEL_NAMES[level] ?? '' : GRADE_NAMES[level] ?? '';
}

/** Niveaux proposés pour un duel ou un défi : les 5 paliers de la culture, ou les classes du CP à l'expert. */
export function levelOptions(skill: string): [number, string][] {
  return isCulture(skill)
    ? [1, 2, 3, 4, 5].map((l) => [l, `${l} – ${LEVEL_NAMES[l]}`])
    : GRADE_NAMES.map((g, l) => [l, g]);
}

/** Étoiles possibles : une par niveau maîtrisé (5 pour la culture, du CE1 à l'expert pour les maths). */
export function starsMax(skill: string): number {
  return isCulture(skill) ? 5 : GRADE_COUNT - 1;
}

export function clampLevel(skill: string, level: number): number {
  return isCulture(skill) ? Math.max(1, Math.min(5, level)) : Math.max(0, Math.min(GRADE_COUNT - 1, level));
}

/** Part de l'échelle déjà parcourue, de 0 à 1 (barre de progression). */
export function levelRatio(skill: string, level: number): number {
  return isCulture(skill) ? level / 5 : (level + 1) / GRADE_COUNT;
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
