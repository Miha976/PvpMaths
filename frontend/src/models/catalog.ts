import type { DuelSkill, SkillKey, ThemeKey } from './types';

/** Copie locale du catalogue, pour afficher l'interface même avant la réponse du serveur. */
export const SKILL_LABELS: Record<SkillKey, { label: string; icon: string }> = {
  addition: { label: 'Calcul mental + / −', icon: '➕' },
  tables: { label: 'Tables de multiplication', icon: '✖️' },
  mult10: { label: '× et ÷ par 10, 100, 1000', icon: '🔟' },
  posees: { label: 'Opérations posées', icon: '📝' },
  decimaux: { label: 'Nombres décimaux', icon: '🔢' },
  fractions: { label: 'Fractions', icon: '🍕' },
  problemes: { label: 'Résolution de problèmes', icon: '🧩' },
  mesures: { label: 'Mesures et durées', icon: '📏' },
  proportion: { label: 'Proportionnalité', icon: '⚖️' },
};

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
  iles: { label: "Les îles de l'archipel", icon: '🏝️' },
};

export const DUEL_SKILLS: { key: DuelSkill; label: string }[] = [
  { key: 'mental', label: 'Calcul mental (mélange)' },
  { key: 'all', label: 'Tout le programme' },
  { key: 'vraie-vie', label: 'Maths de la vraie vie' },
  ...Object.entries(SKILL_LABELS).map(([key, v]) => ({ key: key as SkillKey, label: v.label })),
];

export const LEVEL_NAMES = ['', 'Échauffement', 'Facile', 'Moyen', 'Costaud', 'Champion'];

/** Format "humain" à la française pour la saisie : 1250.5 → "1 250,5" */
export function formatInput(raw: string): string {
  if (raw.includes('/')) return raw.replace('/', ' / ').trim();
  if (raw.includes('h')) return raw.replace('h', ' h ').trim();
  const [int, dec] = raw.split(',');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec !== undefined ? `${grouped},${dec}` : grouped;
}
