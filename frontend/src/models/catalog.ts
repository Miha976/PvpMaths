import type { DuelSkill, SkillKey } from './types';

/** Copie locale du catalogue, pour afficher l'interface même avant la réponse du serveur. */
export const SKILL_LABELS: Record<SkillKey, { label: string; icon: string }> = {
  addition: { label: 'Calcul mental + / −', icon: '➕' },
  tables: { label: 'Tables de multiplication', icon: '✖️' },
  mult10: { label: '× et ÷ par 10, 100, 1000', icon: '🔟' },
  posees: { label: 'Opérations posées', icon: '📝' },
  decimaux: { label: 'Nombres décimaux', icon: '🔢' },
  fractions: { label: 'Fractions', icon: '🍕' },
  problemes: { label: 'Résolution de problèmes', icon: '🧩' },
};

export const DUEL_SKILLS: { key: DuelSkill; label: string }[] = [
  { key: 'mental', label: 'Calcul mental (mélange)' },
  { key: 'all', label: 'Tout le programme' },
  ...Object.entries(SKILL_LABELS).map(([key, v]) => ({ key: key as SkillKey, label: v.label })),
];

export const LEVEL_NAMES = ['', 'Échauffement', 'Facile', 'Moyen', 'Costaud', 'Champion'];

/** Format "humain" à la française pour la saisie : 1250.5 → "1 250,5" */
export function formatInput(raw: string): string {
  const [int, dec] = raw.split(',');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec !== undefined ? `${grouped},${dec}` : grouped;
}
